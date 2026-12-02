const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { scanDnsDirectory, parseDnsContent } = require('./dns_parser');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3456;
const HOST = process.env.HOST || '0.0.0.0';
const DNS_ROOT = process.env.DNS_ROOT || path.resolve(__dirname, '..', 'DONUSUMLER');
const BUNDLED_DATA_FILE = path.join(__dirname, 'data', 'transformations.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const BASE_TKGM = 'https://cbsapi.tkgm.gov.tr/megsiswebapi.v3/api';
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB
const httpsAgent = new https.Agent({ rejectUnauthorized: process.env.TKGM_STRICT_TLS === '1' });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

let cachedData = null;

function loadAll(force = false) {
  if (!cachedData || force) {
    let items = scanDnsDirectory(DNS_ROOT);
    if (items.length === 0 && fs.existsSync(BUNDLED_DATA_FILE)) {
      try {
        const raw = fs.readFileSync(BUNDLED_DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed;
      } catch (err) {
        console.error('Paket veri okuma hatası:', err.message);
      }
    }
    cachedData = {
      scannedAt: new Date().toISOString(),
      total: items.length,
      withPoints: items.filter(i => i.pointCount > 0).length,
      amatOnly: items.filter(i => i.pointCount === 0).length,
      items
    };
  }
  return cachedData;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', chunk => {
      if (aborted) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        aborted = true;
        req.destroy();
        reject(Object.assign(new Error('İstek boyutu sınırı aşıldı (maks 10 MB)'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(Object.assign(new Error('Geçersiz JSON gövdesi: ' + err.message), { statusCode: 400 }));
      }
    });

    req.on('error', err => {
      if (!aborted) reject(err);
    });
  });
}

function proxyTkgmRequest(targetUrl, req, res) {
  const options = {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://parselsorgu.tkgm.gov.tr/',
      'Origin': 'https://parselsorgu.tkgm.gov.tr',
      'Accept': 'application/json, text/plain, */*'
    },
    agent: httpsAgent,
    timeout: 15000
  };

  const apiReq = https.get(targetUrl, options, (apiRes) => {
    res.writeHead(apiRes.statusCode || 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache'
    });
    apiRes.pipe(res);
  });

  apiReq.on('timeout', () => {
    apiReq.destroy();
    if (!res.headersSent) {
      res.writeHead(504, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'TKGM API zaman aşımına uğradı' }));
    }
  });

  apiReq.on('error', (err) => {
    console.error('TKGM Proxy Hatası:', err.message);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'TKGM API servisine ulaşılamadı', details: err.message }));
    }
  });

  req.on('close', () => {
    apiReq.destroy();
  });
}

function handleTkgmProxy(pathname, req, res) {
  const sub = pathname.replace('/api/tkgm/', '');
  let target = null;

  if (sub === 'iller') {
    target = `${BASE_TKGM}/idariYapi/ilListe`;
  } else if (sub.startsWith('ilceler/')) {
    const id = sub.split('/')[1];
    if (/^\d+$/.test(id)) target = `${BASE_TKGM}/idariYapi/ilceListe/${id}`;
  } else if (sub.startsWith('mahalleler/')) {
    const id = sub.split('/')[1];
    if (/^\d+$/.test(id)) target = `${BASE_TKGM}/idariYapi/mahalleListe/${id}`;
  } else if (sub.startsWith('parsel/')) {
    const parts = sub.split('/');
    if (parts.length >= 4) {
      const [, mahalleId, ada, parsel] = parts;
      if (/^\d+$/.test(mahalleId) && /^[0-9a-zA-Z_-]+$/.test(ada) && /^[0-9a-zA-Z_-]+$/.test(parsel)) {
        target = `${BASE_TKGM}/parsel/${mahalleId}/${ada}/${parsel}`;
      }
    }
  } else if (sub.startsWith('koordinat/')) {
    const parts = sub.split('/');
    if (parts.length >= 3) {
      const lat = parts[1];
      const lng = parts[2];
      if (/^-?\d+(\.\d+)?$/.test(lat) && /^-?\d+(\.\d+)?$/.test(lng)) {
        target = `${BASE_TKGM}/parsel/${lat}/${lng}/`;
      }
    }
  }

  if (!target) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Geçersiz TKGM sorgu parametresi' }));
    return;
  }
  proxyTkgmRequest(target, req, res);
}

const server = http.createServer(async (req, res) => {
  let urlObj;
  try {
    urlObj = new URL(req.url, `http://localhost:${PORT}`);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(urlObj.pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  // Healthcheck for Render
  if (pathname === '/healthz' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  // TKGM MEGSİS Proxy
  if (pathname.startsWith('/api/tkgm/')) {
    handleTkgmProxy(pathname, req, res);
    return;
  }

  // API: list all parsed DNS files on server disk (if any)
  if (pathname === '/api/transformations' && req.method === 'GET') {
    const force = urlObj.searchParams.get('refresh') === '1';
    const data = loadAll(force);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
    return;
  }

  // API: parse a single uploaded / dropped DNS file on the fly (stateless, not persisted on disk)
  if (pathname === '/api/parse' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const fileName = path.basename(body.fileName || 'yuklenen.dns');
      const relPath = body.relPath
        ? String(body.relPath).replace(/\\/g, '/').replace(/^\/+/, '')
        : path.posix.join('Yüklenenler', fileName);
      const item = parseDnsContent(body.content || '', fileName, relPath);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(item));
    } catch (e) {
      res.writeHead(e.statusCode || 400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // API: parse multiple uploaded / dropped DNS files in a single batch
  if (pathname === '/api/parse-batch' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const list = Array.isArray(body.files) ? body.files : [];
      const items = list.map(entry => {
        const fileName = path.basename(entry.fileName || 'yuklenen.dns');
        const relPath = entry.relPath
          ? String(entry.relPath).replace(/\\/g, '/').replace(/^\/+/, '')
          : path.posix.join('Yüklenenler', fileName);
        return parseDnsContent(entry.content || '', fileName, relPath);
      });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ items }));
    } catch (e) {
      res.writeHead(e.statusCode || 400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Static files
  const relFile = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relFile);
  const relCheck = path.relative(PUBLIC_DIR, filePath);
  if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, HOST, () => {
  const data = loadAll(true);
  console.log(`========================================================`);
  console.log(`  DÖNÜŞÜM HARİTA + TKGM PARSEL SİSTEMİ ÇALIŞIYOR`);
  console.log(`  Adres   : http://localhost:${PORT} (${HOST}:${PORT})`);
  console.log(`  Klasör  : ${DNS_ROOT}`);
  console.log(`  Dosyalar: ${data.total} toplam (${data.withPoints} noktalı, ${data.amatOnly} sadece $AMAT)`);
  console.log(`========================================================`);
});
