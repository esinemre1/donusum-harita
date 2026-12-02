const fs = require('fs');
const path = require('path');
const Geodesy = require('./public/geodesy.js');

const decoder1254 = new TextDecoder('windows-1254');

function isNationalCoord(y, x) {
  return x > 3900000 && x < 4700000 && y > 150000 && y < 850000;
}

function normalizeTr(str) {
  return str
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .toLowerCase();
}

function detectDatumFromName(fileName, relPath, avgNatY, avgNatX, avgLocY, avgLocX) {
  const nameNorm = normalizeTr(fileName);
  const fullNorm = normalizeTr(relPath);

  const hasItrf = /itrf/.test(nameNorm);
  const hasEd50 = /ed[-_ ]?50/.test(nameNorm);
  const hasMem  = /(memlkt|meml|mem|ulke|ulk|kad)/.test(nameNorm);

  if (hasItrf && !hasEd50 && !hasMem) {
    return { datum: 'ITRF', reason: 'Dosya adı (ITRF)' };
  }
  if (hasEd50 && !hasItrf) {
    return { datum: 'ED50', reason: 'Dosya adı (ED50)' };
  }
  if (hasMem && !hasItrf) {
    return { datum: 'ED50', reason: 'Dosya adı (MEM/Ülke/Kadastro = ED50)' };
  }

  // Smart coordinate signature check for Cihanbeyli İmar unnamed files
  // In Cihanbeyli local system (Loc ~ 28000..35000):
  //   ITRF: NatX - LocX ≈ 4249581 (±30m), NatY - LocY ≈ 463270 (±20m)
  //   ED50: NatX - LocX ≈ 4249763 (±30m), NatY - LocY ≈ 463299 (±20m)
  if (avgLocX > 25000 && avgLocX < 38000 && avgLocY > 25000 && avgLocY < 38000) {
    const dx = avgNatX - avgLocX;
    if (Math.abs(dx - 4249581) < 60) {
      return { datum: 'ITRF', reason: 'Koordinat analizi (Cihanbeyli ITRF ofseti)' };
    }
    if (Math.abs(dx - 4249763) < 60) {
      return { datum: 'ED50', reason: 'Koordinat analizi (Cihanbeyli ED50 ofseti)' };
    }
  }

  // Yeniceoba unnamed file check:
  //   ITRF: NatX - LocX ≈ 4274346, ED50: NatX - LocX ≈ 4274530
  if (/yeniceoba|yoba/.test(fullNorm)) {
    const dx = avgNatX - avgLocX;
    if (Math.abs(dx - 4274346) < 60) {
      return { datum: 'ITRF', reason: 'Koordinat analizi (Yeniceoba ITRF ofseti)' };
    }
    if (Math.abs(dx - 4274530) < 60) {
      return { datum: 'ED50', reason: 'Koordinat analizi (Yeniceoba ED50 ofseti)' };
    }
  }

  // Fallback by folder name
  if (/itrf/.test(fullNorm) && !/ed50|mem/.test(fullNorm)) {
    return { datum: 'ITRF', reason: 'Klasör adı (ITRF)' };
  }

  return { datum: 'ED50', reason: 'Varsayılan (ED50/Ülke)' };
}

function parseDnsContent(txt, fileName, relPath = '') {
  const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let amat = null;
  let inAmat = false;
  let inNok = false;
  const points = [];

  for (const l of lines) {
    const up = l.toUpperCase();
    if (up.startsWith('$AMAT')) {
      inAmat = true;
      inNok = false;
      continue;
    }
    if (up.startsWith('$NOK')) {
      inNok = true;
      inAmat = false;
      continue;
    }
    if (l.startsWith('$')) {
      inAmat = false;
      inNok = false;
      continue;
    }
    if (inAmat && !amat) {
      const nums = l.split(/\s+/).map(Number).filter(n => !isNaN(n));
      if (nums.length >= 6) amat = nums.slice(0, 6);
      inAmat = false;
    } else if (inNok) {
      const parts = l.split(',').map(s => s.trim());
      if (parts.length >= 5) {
        const y1 = parseFloat(parts[1]);
        const x1 = parseFloat(parts[2]);
        const y2 = parseFloat(parts[3]);
        const x2 = parseFloat(parts[4]);
        if (!isNaN(y1) && !isNaN(x1) && !isNaN(y2) && !isNaN(x2)) {
          if (!(y1 === 0 && x1 === 0 && y2 === 0 && x2 === 0)) {
            points.push({
              name: parts[0] || `N.${points.length + 1}`,
              y1, x1, y2, x2
            });
          }
        }
      }
    }
  }

  const hasValidAmat = !!(amat && amat.some(v => Math.abs(v) > 1e-12));
  const normRel = (relPath || fileName).replace(/\\/g, '/').replace(/^\/+/, '');
  const dirPart = path.posix.dirname(normRel);
  const folder = dirPart === '.' ? 'Ana Klasör' : dirPart;

  if (points.length === 0) {
    return {
      id: normRel,
      fileName,
      relPath: normRel,
      folder,
      category: 'AMAT_ONLY',
      categoryLabel: 'Sadece $AMAT (Nokta Yok)',
      sourceSystem: 'Bilinmiyor',
      targetSystem: 'Bilinmiyor',
      primaryDatum: null,
      datumReason: 'Ortak nokta ($NOK) içermiyor',
      natSide: null,
      dom: 33,
      amat,
      hasValidAmat,
      computedAmat: null,
      pointCount: 0,
      points: []
    };
  }

  const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  const my1 = mean(points.map(p => p.y1));
  const mx1 = mean(points.map(p => p.x1));
  const my2 = mean(points.map(p => p.y2));
  const mx2 = mean(points.map(p => p.x2));

  const nat1 = isNationalCoord(my1, mx1);
  const nat2 = isNationalCoord(my2, mx2);

  let category = 'UNKNOWN';
  let categoryLabel = 'Diğer';
  let sourceSystem = '';
  let targetSystem = '';
  let primaryDatum = 'ITRF';
  let datumReason = '';
  let natSide = 'R'; // 'L' | 'R' | 'BOTH'
  let ed50Side = null;
  let itrfSide = null;

  if (nat1 && nat2) {
    // Both sides are national coordinates: ED50 <-> ITRF!
    // In Turkey TM33, ED50 Northing (X) is ~183m HIGHER and Easting (Y) is ~28.5m HIGHER than ITRF.
    const dX = mx2 - mx1;
    const dY = my2 - my1;
    natSide = 'BOTH';
    if (dX < -100 && dY < -10) {
      // Left is ED50, Right is ITRF
      category = 'ED50_ITRF';
      categoryLabel = 'ED50 → ITRF';
      sourceSystem = 'ED50';
      targetSystem = 'ITRF';
      ed50Side = 'L';
      itrfSide = 'R';
      primaryDatum = 'ITRF';
      datumReason = `Koordinat farkı doğrulandı (ΔY=${dY.toFixed(2)}m, ΔX=${dX.toFixed(2)}m)`;
    } else if (dX > 100 && dY > 10) {
      // Left is ITRF, Right is ED50
      category = 'ITRF_ED50';
      categoryLabel = 'ITRF → ED50';
      sourceSystem = 'ITRF';
      targetSystem = 'ED50';
      itrfSide = 'L';
      ed50Side = 'R';
      primaryDatum = 'ITRF';
      datumReason = `Koordinat farkı doğrulandı (ΔY=+${dY.toFixed(2)}m, ΔX=+${dX.toFixed(2)}m)`;
    } else {
      category = 'NAT_NAT';
      categoryLabel = 'Ülke → Ülke';
      sourceSystem = 'ITRF';
      targetSystem = 'ITRF';
      itrfSide = 'R';
      primaryDatum = 'ITRF';
      datumReason = `Küçük öteleme (ΔY=${dY.toFixed(2)}m, ΔX=${dX.toFixed(2)}m)`;
    }
  } else if (nat1 && !nat2) {
    // Left is National, Right is Mevzi/İmar
    natSide = 'L';
    const det = detectDatumFromName(fileName, relPath, my1, mx1, my2, mx2);
    primaryDatum = det.datum;
    datumReason = det.reason;
    sourceSystem = primaryDatum;
    targetSystem = 'Mevzi / İmar';
    category = primaryDatum === 'ITRF' ? 'ITRF_MEVZI' : 'ED50_MEVZI';
    categoryLabel = `${primaryDatum} → Mevzi`;
    if (primaryDatum === 'ITRF') itrfSide = 'L';
    else ed50Side = 'L';
  } else if (!nat1 && nat2) {
    // Left is Mevzi/İmar, Right is National
    natSide = 'R';
    const det = detectDatumFromName(fileName, relPath, my2, mx2, my1, mx1);
    primaryDatum = det.datum;
    datumReason = det.reason;
    sourceSystem = 'Mevzi / İmar';
    targetSystem = primaryDatum;
    category = primaryDatum === 'ITRF' ? 'MEVZI_ITRF' : 'MEVZI_ED50';
    categoryLabel = `Mevzi → ${primaryDatum}`;
    if (primaryDatum === 'ITRF') itrfSide = 'R';
    else ed50Side = 'R';
  }

  const computedAmat = hasValidAmat ? amat : Geodesy.computeAffine(points);

  return {
    id: normRel,
    fileName,
    relPath: normRel,
    folder,
    category,
    categoryLabel,
    sourceSystem,
    targetSystem,
    primaryDatum,
    datumReason,
    natSide,
    ed50Side,
    itrfSide,
    dom: 33,
    amat,
    hasValidAmat,
    computedAmat,
    pointCount: points.length,
    points
  };
}

function scanDnsDirectory(rootDir) {
  const results = [];
  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full);
      } else if (/\.(dns|dnss)$/i.test(e.name)) {
        try {
          const buf = fs.readFileSync(full);
          const txt = decoder1254.decode(buf);
          const rel = path.relative(rootDir, full);
          results.push(parseDnsContent(txt, e.name, rel));
        } catch (err) {
          console.error('Parse error:', full, err.message);
        }
      }
    }
  }
  walk(rootDir);
  results.sort((a, b) => {
    if (a.folder !== b.folder) {
      if (a.folder === 'Ana Klasör') return -1;
      if (b.folder === 'Ana Klasör') return 1;
      return a.folder.localeCompare(b.folder, 'tr');
    }
    return a.fileName.localeCompare(b.fileName, 'tr');
  });
  return results;
}

module.exports = {
  parseDnsContent,
  scanDnsDirectory
};
