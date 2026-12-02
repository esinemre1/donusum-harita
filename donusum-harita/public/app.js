(() => {
  // ---- STATE ----
  const state = {
    allItems: [],
    filteredItems: [],
    activeItem: null,
    activeMode: null, // 'ITRF' | 'ED50' | 'COMPARE' (per-selection override)
    filter: 'ALL',
    search: '',
    showLabels: true,
    showPolygon: true,
    showAllPolygons: false,
    zoneType: 'TM3',
    dom: 33,
    ed50Model: 'turkey7',
    collapsedFolders: new Set(),
    // TKGM Parcel state
    sidebarMode: 'dns', // 'dns' | 'tkgm'
    provincesLoaded: false,
    mapPickMode: false,
    tkgmParcel: null, // { feature, props, rings, bounds }
    tkgmMatches: [], // [{ item, geom, status, insideRatio, distanceM }]
    tkgmMatchFilter: 'ALL',
    showMatchingPolys: false
  };

  // ---- MAP SETUP ----
  const map = L.map('map', {
    center: [38.75, 32.92], // Cihanbeyli / Konya center
    zoom: 10,
    zoomControl: false,
    maxZoom: 21
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);

  const basemaps = {
    googleHybrid: L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      maxZoom: 21,
      attribution: 'Google Uydu (Hibrit)'
    }),
    googleSat: L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
      maxZoom: 21,
      attribution: 'Google Uydu'
    }),
    esriSat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri World Imagery'
    }),
    osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    })
  };

  let currentBasemap = basemaps.googleHybrid.addTo(map);

  // Layer groups
  const overviewLayer = L.layerGroup().addTo(map);
  const matchingOverviewLayer = L.layerGroup().addTo(map);
  const activeLayer = L.layerGroup().addTo(map);
  const parcelLayer = L.layerGroup().addTo(map);
  const testLayer = L.layerGroup().addTo(map);

  // Keep references to point markers for row click panning
  let activePointMarkers = [];

  // ---- DOM ELEMENTS ----
  const el = {
    sidebar: document.getElementById('sidebar'),
    statsSubtitle: document.getElementById('statsSubtitle'),
    fileList: document.getElementById('fileList'),
    searchInput: document.getElementById('searchInput'),
    clearSearch: document.getElementById('clearSearch'),
    filterChips: document.getElementById('filterChips'),
    toggleAllPolygons: document.getElementById('toggleAllPolygons'),
    btnRefresh: document.getElementById('btnRefresh'),
    fileUpload: document.getElementById('fileUpload'),
    folderUpload: document.getElementById('folderUpload'),
    btnToggleSidebar: document.getElementById('btnToggleSidebar'),
    btnLabels: document.getElementById('btnLabels'),
    btnPolygon: document.getElementById('btnPolygon'),
    btnFitBounds: document.getElementById('btnFitBounds'),
    btnQuickMapPick: document.getElementById('btnQuickMapPick'),
    // Sidebar Mode & TKGM
    tabSidebarDns: document.getElementById('tabSidebarDns'),
    tabSidebarTkgm: document.getElementById('tabSidebarTkgm'),
    tkgmActiveBadge: document.getElementById('tkgmActiveBadge'),
    viewSidebarDns: document.getElementById('viewSidebarDns'),
    viewSidebarTkgm: document.getElementById('viewSidebarTkgm'),
    tkgmIl: document.getElementById('tkgmIl'),
    tkgmIlce: document.getElementById('tkgmIlce'),
    tkgmMahalle: document.getElementById('tkgmMahalle'),
    tkgmAda: document.getElementById('tkgmAda'),
    tkgmParsel: document.getElementById('tkgmParsel'),
    btnTkgmQuery: document.getElementById('btnTkgmQuery'),
    btnTkgmMapPick: document.getElementById('btnTkgmMapPick'),
    btnTkgmClear: document.getElementById('btnTkgmClear'),
    tkgmStatus: document.getElementById('tkgmStatus'),
    tkgmParcelCard: document.getElementById('tkgmParcelCard'),
    parcelAdaParsel: document.getElementById('parcelAdaParsel'),
    parcelLocation: document.getElementById('parcelLocation'),
    btnZoomParcel: document.getElementById('btnZoomParcel'),
    parcelArea: document.getElementById('parcelArea'),
    parcelNitelik: document.getElementById('parcelNitelik'),
    parcelMevkii: document.getElementById('parcelMevkii'),
    parcelMatchCount: document.getElementById('parcelMatchCount'),
    toggleShowMatchingPolys: document.getElementById('toggleShowMatchingPolys'),
    tkgmMatchesWrap: document.getElementById('tkgmMatchesWrap'),
    matchFilterChips: document.getElementById('matchFilterChips'),
    tkgmMatchesList: document.getElementById('tkgmMatchesList'),
    tkgmEmptyHint: document.getElementById('tkgmEmptyHint'),
    domSelect: document.getElementById('domSelect'),
    ed50ModelSelect: document.getElementById('ed50ModelSelect'),
    basemapSelect: document.getElementById('basemapSelect'),
    cursorCoords: document.getElementById('cursorCoords'),
    activeStatus: document.getElementById('activeStatus'),
    dropOverlay: document.getElementById('dropOverlay'),
    // Inspector
    inspector: document.getElementById('inspector'),
    btnCloseInspector: document.getElementById('btnCloseInspector'),
    inspCategoryBadge: document.getElementById('inspCategoryBadge'),
    inspDatumBadge: document.getElementById('inspDatumBadge'),
    inspTitle: document.getElementById('inspTitle'),
    inspFolder: document.getElementById('inspFolder'),
    datumControlBox: document.getElementById('datumControlBox'),
    datumReasonText: document.getElementById('datumReasonText'),
    datumToggleGroup: document.getElementById('datumToggleGroup'),
    compareSummary: document.getElementById('compareSummary'),
    statPoints: document.getElementById('statPoints'),
    statArea: document.getElementById('statArea'),
    statPerim: document.getElementById('statPerim'),
    btnExportKml: document.getElementById('btnExportKml'),
    btnExportGeoJson: document.getElementById('btnExportGeoJson'),
    thCol1: document.getElementById('thCol1'),
    thCol2: document.getElementById('thCol2'),
    pointsTableBody: document.getElementById('pointsTableBody'),
    amatSourceTag: document.getElementById('amatSourceTag'),
    amatGrid: document.getElementById('amatGrid'),
    liveTestCard: document.getElementById('liveTestCard'),
    liveTestDesc: document.getElementById('liveTestDesc'),
    testY: document.getElementById('testY'),
    testX: document.getElementById('testX'),
    btnRunTest: document.getElementById('btnRunTest'),
    btnClearTest: document.getElementById('btnClearTest'),
    testResult: document.getElementById('testResult')
  };

  // ---- GEODETIC HELPERS ----
  function getGeoOpts(datum) {
    return {
      datum,
      dom: state.dom,
      zoneType: state.zoneType,
      ed50Model: state.ed50Model
    };
  }

  // Extract national coordinates & WGS84 coordinates for an item under a given mode
  function computeItemGeometry(item, modeOverride = null) {
    if (!item || !item.points || item.points.length === 0) return null;

    const mode = modeOverride || item.primaryDatum || 'ITRF';

    // Determine which column (L or R) to read for the requested datum
    function getSideCoords(pt, side) {
      return side === 'L' ? { y: pt.y1, x: pt.x1 } : { y: pt.y2, x: pt.x2 };
    }

    let primarySide = item.natSide === 'BOTH'
      ? (mode === 'ED50' ? (item.ed50Side || 'L') : (item.itrfSide || 'R'))
      : item.natSide;

    const effectiveDatum = mode === 'COMPARE' ? 'ITRF' : mode;
    if (mode === 'COMPARE' && item.natSide === 'BOTH') {
      primarySide = item.itrfSide || 'R';
    }

    const mapped = item.points.map((pt, idx) => {
      const nat = getSideCoords(pt, primarySide);
      const wgs = Geodesy.projectedToWGS84(nat.y, nat.x, getGeoOpts(effectiveDatum));

      let ed50Wgs = null;
      let compareDiffM = null;
      if (mode === 'COMPARE' && item.natSide === 'BOTH' && item.ed50Side) {
        const ed = getSideCoords(pt, item.ed50Side);
        ed50Wgs = Geodesy.projectedToWGS84(ed.y, ed.x, getGeoOpts('ED50'));
        const dLat = (ed50Wgs.lat - wgs.lat) * Math.PI / 180 * 6371000;
        const dLng = (ed50Wgs.lng - wgs.lng) * Math.PI / 180 * 6371000 * Math.cos(wgs.lat * Math.PI / 180);
        compareDiffM = Math.hypot(dLat, dLng);
      }

      return {
        idx,
        name: pt.name,
        y1: pt.y1, x1: pt.x1,
        y2: pt.y2, x2: pt.x2,
        natY: nat.y, natX: nat.x,
        lat: wgs.lat, lng: wgs.lng,
        ed50Wgs,
        compareDiffM
      };
    });

    // Convex hull in projected meters (accurate planar geometry)
    const hullInput = mapped.map(m => ({ x: m.natY, y: m.natX, ref: m }));
    const hull = Geodesy.convexHull(hullInput);
    const metrics = Geodesy.polygonMetrics(hull);
    const hullLatLngs = hull.map(h => [h.ref.lat, h.ref.lng]);

    return {
      datum: effectiveDatum,
      mode,
      points: mapped,
      hull,
      hullLatLngs,
      areaM2: metrics.areaM2,
      perimeterM: metrics.perimeterM
    };
  }

  function formatArea(m2) {
    if (!m2 || m2 <= 0) return '—';
    if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`;
    if (m2 >= 10_000) return `${(m2 / 10_000).toFixed(2)} ha`;
    return `${Math.round(m2).toLocaleString('tr-TR')} m²`;
  }

  function formatLength(m) {
    if (!m || m <= 0) return '—';
    if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
    return `${Math.round(m).toLocaleString('tr-TR')} m`;
  }

  function itemColor(item, modeOverride = null) {
    if (!item || item.pointCount === 0) return '#64748b';
    const m = modeOverride || item.primaryDatum;
    if (modeOverride === 'COMPARE') return '#10b981';
    if (modeOverride === 'ED50') return '#f59e0b';
    if (modeOverride === 'ITRF') return '#10b981';
    if (item.natSide === 'BOTH') return '#a855f7';
    return m === 'ED50' ? '#f59e0b' : '#10b981';
  }

  function badgeClass(item) {
    if (item.pointCount === 0) return 'badge-amat';
    if (item.natSide === 'BOTH') return 'badge-both';
    return item.primaryDatum === 'ED50' ? 'badge-ed50' : 'badge-itrf';
  }

  function updateStatsSubtitle() {
    if (state.allItems.length === 0) {
      el.statsSubtitle.textContent = 'Sürükle-bırak ile .DNS yükleyin';
      return;
    }
    const withPoints = state.allItems.filter(i => i.pointCount > 0).length;
    el.statsSubtitle.textContent = `${state.allItems.length} dosya • ${withPoints} haritalı`;
  }

  // ---- DATA LOADING ----
  async function loadData(refresh = false) {
    el.statsSubtitle.textContent = 'Dosyalar taranıyor...';
    try {
      const res = await fetch('/api/transformations' + (refresh ? '?refresh=1' : ''));
      const data = await res.json();
      state.allItems = data.items || [];
      updateStatsSubtitle();
      applyFilters();
      renderOverviewPolygons();

      // Auto-select Bulduk-mevzi-ıtrf.dns on initial load if present
      if (!state.activeItem && state.allItems.length > 0) {
        const bulduk = state.allItems.find(i => /bulduk-mevzi/i.test(i.fileName))
          || state.allItems.find(i => i.pointCount > 0)
          || state.allItems[0];
        if (bulduk) {
          selectItem(bulduk.id, true);
        }
      } else if (state.activeItem) {
        const updated = state.allItems.find(i => i.id === state.activeItem.id);
        if (updated) selectItem(updated.id, false);
      } else {
        el.activeStatus.textContent = '.DNS dosyalarınızı veya klasörünüzü sürükleyip bırakın';
      }
    } catch (err) {
      el.statsSubtitle.textContent = 'Bağlantı hatası';
      console.error(err);
    }
  }

  // ---- FILTERING & LIST RENDERING ----
  function normalizeTr(s) {
    return (s || '')
      .replace(/İ/g, 'i').replace(/I/g, 'i').replace(/ı/g, 'i')
      .replace(/Ş/g, 's').replace(/ş/g, 's')
      .replace(/Ğ/g, 'g').replace(/ğ/g, 'g')
      .replace(/Ü/g, 'u').replace(/ü/g, 'u')
      .replace(/Ö/g, 'o').replace(/ö/g, 'o')
      .replace(/Ç/g, 'c').replace(/ç/g, 'c')
      .toLowerCase();
  }

  function applyFilters() {
    const q = normalizeTr(state.search.trim());
    state.filteredItems = state.allItems.filter(item => {
      if (state.filter === 'ITRF' && !(item.pointCount > 0 && item.primaryDatum === 'ITRF' && item.natSide !== 'BOTH')) return false;
      if (state.filter === 'ED50' && !(item.pointCount > 0 && item.primaryDatum === 'ED50' && item.natSide !== 'BOTH')) return false;
      if (state.filter === 'BOTH' && item.natSide !== 'BOTH') return false;
      if (state.filter === 'MEVZI' && !(item.natSide === 'L' || item.natSide === 'R')) return false;
      if (state.filter === 'AMAT' && item.pointCount > 0) return false;

      if (q) {
        const hay = normalizeTr(`${item.fileName} ${item.folder} ${item.categoryLabel}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    renderFileList();
  }

  function renderFileList() {
    const container = el.fileList;
    container.innerHTML = '';

    if (state.allItems.length === 0) {
      const box = document.createElement('div');
      box.className = 'upload-welcome-box';
      box.innerHTML = `
        <h3>.DNS Dönüşüm Dosyası Yükleyin</h3>
        <p>Bilgisayarınızdaki <b>.dns / .dnss</b> dosyalarını veya tüm dönüşüm klasörünü sürükleyip haritaya bırakın ya da aşağıdan seçin.</p>
        <div class="upload-welcome-actions">
          <button type="button" class="btn-primary" id="btnWelcomeFiles">📄 Dosya Seç</button>
          <button type="button" class="btn-secondary" id="btnWelcomeFolder">📂 Klasör Seç</button>
        </div>
      `;
      container.appendChild(box);
      box.querySelector('#btnWelcomeFiles').addEventListener('click', () => el.fileUpload.click());
      box.querySelector('#btnWelcomeFolder').addEventListener('click', () => el.folderUpload.click());
      return;
    }

    if (state.filteredItems.length === 0) {
      container.innerHTML = '<div class="empty-state">Aramanızla eşleşen dönüşüm dosyası bulunamadı.</div>';
      return;
    }

    // Group by folder
    const groups = new Map();
    for (const item of state.filteredItems) {
      if (!groups.has(item.folder)) groups.set(item.folder, []);
      groups.get(item.folder).push(item);
    }

    const frag = document.createDocumentFragment();
    for (const [folder, items] of groups.entries()) {
      const grp = document.createElement('div');
      grp.className = 'folder-group';

      const isCollapsed = state.collapsedFolders.has(folder) && !state.search.trim();

      const header = document.createElement('div');
      header.className = 'folder-header';
      header.innerHTML = `
        <span class="folder-name">
          <span>${isCollapsed ? '▸' : '▾'}</span>
          <span title="${escapeHtml(folder)}">${escapeHtml(folder)}</span>
        </span>
        <span class="folder-count">${items.length}</span>
      `;
      header.addEventListener('click', () => {
        if (state.collapsedFolders.has(folder)) state.collapsedFolders.delete(folder);
        else state.collapsedFolders.add(folder);
        renderFileList();
      });

      const listDiv = document.createElement('div');
      listDiv.className = 'folder-items' + (isCollapsed ? ' collapsed' : '');

      for (const item of items) {
        const card = document.createElement('div');
        const isActive = state.activeItem && state.activeItem.id === item.id;
        const datumCls = item.natSide === 'BOTH' ? 'datum-both' : (item.primaryDatum === 'ED50' ? 'datum-ed50' : 'datum-itrf');
        card.className = `dns-item ${datumCls}${isActive ? ' active' : ''}`;
        card.dataset.id = item.id;

        const ptsBadge = item.pointCount > 0
          ? `<span class="badge badge-pts">${item.pointCount} nokta</span>`
          : `<span class="badge badge-amat">Nokta yok</span>`;

        card.innerHTML = `
          <div class="dns-item-top">
            <span class="dns-item-name">${escapeHtml(item.fileName)}</span>
          </div>
          <div class="dns-item-meta">
            <span class="badge ${badgeClass(item)}">${escapeHtml(item.categoryLabel)}</span>
            ${ptsBadge}
          </div>
        `;
        card.addEventListener('click', () => selectItem(item.id, true));
        listDiv.appendChild(card);
      }

      grp.appendChild(header);
      grp.appendChild(listDiv);
      frag.appendChild(grp);
    }

    container.appendChild(frag);
  }

  // ---- OVERVIEW POLYGONS (ALL FILES) ----
  function renderOverviewPolygons() {
    overviewLayer.clearLayers();
    if (!state.showAllPolygons) return;

    for (const item of state.allItems) {
      if (item.pointCount < 2) continue;
      const geom = computeItemGeometry(item, item.primaryDatum);
      if (!geom || geom.hullLatLngs.length < 2) continue;

      const color = itemColor(item);
      const isSelected = state.activeItem && state.activeItem.id === item.id;

      let layer;
      if (geom.hullLatLngs.length >= 3) {
        layer = L.polygon(geom.hullLatLngs, {
          color,
          weight: isSelected ? 3 : 1.5,
          opacity: isSelected ? 0.95 : 0.7,
          fillColor: color,
          fillOpacity: isSelected ? 0.2 : 0.08
        });
      } else {
        layer = L.polyline(geom.hullLatLngs, {
          color,
          weight: 2.5,
          opacity: 0.8
        });
      }

      layer.bindTooltip(
        `<strong>${escapeHtml(item.fileName)}</strong><br>${escapeHtml(item.categoryLabel)} • ${item.pointCount} nokta • ${formatArea(geom.areaM2)}`,
        { sticky: true, className: 'pt-tooltip' }
      );
      layer.on('click', () => selectItem(item.id, true));
      layer.addTo(overviewLayer);
    }
  }

  // ---- SELECT & RENDER ACTIVE TRANSFORMATION ----
  function selectItem(id, flyTo = true) {
    const item = state.allItems.find(i => i.id === id);
    if (!item) return;

    state.activeItem = item;
    // Default mode: for ED50<->ITRF files default to ITRF (exact WGS84), for others their primaryDatum
    state.activeMode = item.primaryDatum || 'ITRF';
    testLayer.clearLayers();
    el.testResult.classList.add('hidden');

    renderFileList();
    renderOverviewPolygons();
    renderInspector();
    renderActiveOnMap(flyTo);
    if (state.tkgmParcel) {
      renderTkgmMatchesList();
      renderMatchingPolygonsLayer();
    }

    // Scroll active item into view if needed
    const domItem = el.fileList.querySelector(`.dns-item[data-id="${CSS.escape(id)}"]`);
    if (domItem) {
      domItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function renderActiveOnMap(flyTo = false) {
    activeLayer.clearLayers();
    activePointMarkers = [];

    const item = state.activeItem;
    if (!item) return;

    if (item.pointCount === 0) {
      el.activeStatus.textContent = `${item.fileName} — Sadece $AMAT matrisi (nokta yok)`;
      return;
    }

    const geom = computeItemGeometry(item, state.activeMode);
    if (!geom) return;

    const color = itemColor(item, state.activeMode);

    // 1. Coverage Polygon / Line
    if (state.showPolygon && geom.hullLatLngs.length >= 3) {
      L.polygon(geom.hullLatLngs, {
        color,
        weight: 2.8,
        opacity: 0.95,
        fillColor: color,
        fillOpacity: 0.22,
        dashArray: state.activeMode === 'ED50' ? '8, 5' : null
      }).addTo(activeLayer);
    } else if (state.showPolygon && geom.hullLatLngs.length === 2) {
      L.polyline(geom.hullLatLngs, {
        color,
        weight: 3,
        opacity: 0.9,
        dashArray: '6, 6'
      }).addTo(activeLayer);
    }

    // 2. Compare mode: also draw ED50 hull & markers in amber
    if (state.activeMode === 'COMPARE' && item.natSide === 'BOTH') {
      const edPoints = geom.points.filter(p => p.ed50Wgs);
      const edHullInput = edPoints.map(p => {
        const edY = item.ed50Side === 'L' ? p.y1 : p.y2;
        const edX = item.ed50Side === 'L' ? p.x1 : p.x2;
        return { x: edY, y: edX, ref: p.ed50Wgs };
      });
      const edHull = Geodesy.convexHull(edHullInput);
      if (state.showPolygon && edHull.length >= 3) {
        L.polygon(edHull.map(h => [h.ref.lat, h.ref.lng]), {
          color: '#f59e0b',
          weight: 2,
          opacity: 0.85,
          fillColor: '#f59e0b',
          fillOpacity: 0.08,
          dashArray: '6, 5'
        }).addTo(activeLayer);
      }

      for (const p of edPoints) {
        L.polyline([[p.lat, p.lng], [p.ed50Wgs.lat, p.ed50Wgs.lng]], {
          color: '#f43f5e',
          weight: 2,
          opacity: 0.9
        }).addTo(activeLayer);

        L.circleMarker([p.ed50Wgs.lat, p.ed50Wgs.lng], {
          radius: 5,
          color: '#451a03',
          weight: 1.5,
          fillColor: '#f59e0b',
          fillOpacity: 0.95
        }).bindPopup(`
          <div class="popup-box">
            <div class="popup-title ed50">${escapeHtml(p.name)} (ED50 → WGS84)</div>
            <div class="popup-row"><span>ITRF ile Fark</span><span>${p.compareDiffM.toFixed(2)} m</span></div>
            <div class="popup-row"><span>Enlem / Boylam</span><span>${p.ed50Wgs.lat.toFixed(6)}, ${p.ed50Wgs.lng.toFixed(6)}</span></div>
          </div>
        `).addTo(activeLayer);
      }
    }

    // 3. Control Point Markers
    const boundsPts = [];
    for (const p of geom.points) {
      boundsPts.push([p.lat, p.lng]);

      // Outer halo ring for satellite contrast
      L.circleMarker([p.lat, p.lng], {
        radius: 10,
        color,
        weight: 1.5,
        opacity: 0.55,
        fillColor: color,
        fillOpacity: 0.14,
        interactive: false
      }).addTo(activeLayer);

      const marker = L.circleMarker([p.lat, p.lng], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 1
      });

      const titleCls = geom.datum === 'ED50' ? 'ed50' : '';
      const gmapsUrl = `https://www.google.com/maps?q=${p.lat.toFixed(7)},${p.lng.toFixed(7)}`;

      let extraCompare = '';
      if (p.compareDiffM != null) {
        extraCompare = `<div class="popup-row"><span>ED50↔ITRF Fark</span><span>${p.compareDiffM.toFixed(2)} m</span></div>`;
      }

      marker.bindPopup(`
        <div class="popup-box">
          <div class="popup-title ${titleCls}">${escapeHtml(p.name)}</div>
          <div class="popup-row"><span>${escapeHtml(item.sourceSystem)}</span><span>${p.y1.toFixed(3)}, ${p.x1.toFixed(3)}</span></div>
          <div class="popup-row"><span>${escapeHtml(item.targetSystem)}</span><span>${p.y2.toFixed(3)}, ${p.x2.toFixed(3)}</span></div>
          <div class="popup-row"><span>Datum / Dilim</span><span>${geom.datum} (${state.zoneType} ${state.dom}°)</span></div>
          <div class="popup-row"><span>WGS84</span><span>${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</span></div>
          ${extraCompare}
          <a class="popup-link" href="${gmapsUrl}" target="_blank" rel="noopener">Google Haritalar'da Aç ↗</a>
        </div>
      `);

      if (state.showLabels) {
        marker.bindTooltip(p.name, {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'pt-tooltip'
        });
      }

      marker.addTo(activeLayer);
      activePointMarkers.push({ pt: p, marker });
    }

    if (flyTo && boundsPts.length > 0) {
      fitActiveBounds(boundsPts);
    }

    el.activeStatus.textContent = `${item.fileName} • ${geom.datum} (${state.zoneType} ${state.dom}°) • ${geom.points.length} nokta • Alan: ${formatArea(geom.areaM2)}`;
  }

  function fitActiveBounds(pts) {
    if (!pts || pts.length === 0) return;
    if (pts.length === 1) {
      map.flyTo(pts[0], 17, { duration: 0.7 });
    } else {
      const bounds = L.latLngBounds(pts);
      map.flyToBounds(bounds, { padding: [70, 70], maxZoom: 18, duration: 0.75 });
    }
  }

  // ---- INSPECTOR RENDERING ----
  function renderInspector() {
    const item = state.activeItem;
    if (!item) {
      el.inspector.classList.add('hidden');
      return;
    }
    el.inspector.classList.remove('hidden');

    el.inspTitle.textContent = item.fileName;
    el.inspFolder.textContent = `Klasör: ${item.folder}`;

    el.inspCategoryBadge.className = `badge ${badgeClass(item)}`;
    el.inspCategoryBadge.textContent = item.categoryLabel;

    if (item.pointCount === 0) {
      el.inspDatumBadge.className = 'badge badge-amat';
      el.inspDatumBadge.textContent = '$AMAT';
      el.datumControlBox.classList.add('hidden');
      el.statPoints.textContent = '0';
      el.statArea.textContent = '—';
      el.statPerim.textContent = '—';
      el.btnExportKml.disabled = true;
      el.btnExportGeoJson.disabled = true;
      el.pointsTableBody.innerHTML = '<tr><td colspan="4" class="empty-state">Bu dosya sadece $AMAT dönüşüm matrisi içeriyor, ortak nokta ($NOK) bulunmuyor.</td></tr>';
      renderAmatPanel(item);
      return;
    }

    el.btnExportKml.disabled = false;
    el.btnExportGeoJson.disabled = false;
    el.datumControlBox.classList.remove('hidden');

    const geom = computeItemGeometry(item, state.activeMode);
    const activeDatumLabel = state.activeMode === 'COMPARE'
      ? 'ITRF + ED50 Karşılaştırma'
      : `${geom.datum} • ${state.zoneType} ${state.dom}°`;
    el.inspDatumBadge.className = `badge ${state.activeMode === 'ED50' ? 'badge-ed50' : (state.activeMode === 'COMPARE' ? 'badge-both' : 'badge-itrf')}`;
    el.inspDatumBadge.textContent = activeDatumLabel;

    el.datumReasonText.textContent = `Tespit: ${item.datumReason}`;

    // Datum segmented buttons
    el.datumToggleGroup.innerHTML = '';
    const options = item.natSide === 'BOTH'
      ? [
          { key: 'ITRF', label: 'ITRF (Tam)', cls: 'active-itrf' },
          { key: 'ED50', label: 'ED50', cls: 'active-ed50' },
          { key: 'COMPARE', label: 'Karşılaştır', cls: 'active-compare' }
        ]
      : [
          { key: 'ITRF', label: 'ITRF (GRS80)', cls: 'active-itrf' },
          { key: 'ED50', label: 'ED50 (Hayford)', cls: 'active-ed50' }
        ];

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.className = 'seg-btn' + (state.activeMode === opt.key ? ` ${opt.cls}` : '');
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        state.activeMode = opt.key;
        renderInspector();
        renderActiveOnMap(false);
      });
      el.datumToggleGroup.appendChild(btn);
    }

    // Compare summary RMS
    if (state.activeMode === 'COMPARE' && item.natSide === 'BOTH') {
      const diffs = geom.points.map(p => p.compareDiffM).filter(v => v != null);
      const rms = Math.sqrt(diffs.reduce((s, v) => s + v * v, 0) / Math.max(diffs.length, 1));
      const max = Math.max(...diffs);
      const modelName = Geodesy.ED50_PARAMS[state.ed50Model]?.label || state.ed50Model;
      el.compareSummary.classList.remove('hidden');
      el.compareSummary.innerHTML = `
        <strong>ED50 → WGS84 Doğruluk Kontrolü</strong> (${escapeHtml(modelName)})<br>
        Yeşil: <b>ITRF</b> • Turuncu: <b>ED50</b> • Ortalama Fark (RMS): <b>${rms.toFixed(2)} m</b> (Maks: ${max.toFixed(2)} m)
      `;
    } else {
      el.compareSummary.classList.add('hidden');
    }

    // Stats
    el.statPoints.textContent = String(geom.points.length);
    el.statArea.textContent = formatArea(geom.areaM2);
    el.statPerim.textContent = formatLength(geom.perimeterM);

    // Table headers & rows
    el.thCol1.textContent = `${item.sourceSystem} (Y, X)`;
    el.thCol2.textContent = `${item.targetSystem} (Y, X)`;
    el.pointsTableBody.innerHTML = '';

    geom.points.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'pt-row';
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td class="pt-name-cell">${escapeHtml(p.name)}</td>
        <td class="coord-cell">${p.y1.toFixed(3)}<br>${p.x1.toFixed(3)}</td>
        <td class="coord-cell">${p.y2.toFixed(3)}<br>${p.x2.toFixed(3)}</td>
      `;
      tr.addEventListener('click', () => {
        map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 17), { duration: 0.5 });
        const found = activePointMarkers[idx];
        if (found) found.marker.openPopup();
      });
      el.pointsTableBody.appendChild(tr);
    });

    renderAmatPanel(item);
  }

  function renderAmatPanel(item) {
    const mat = item.hasValidAmat ? item.amat : item.computedAmat;
    el.amatSourceTag.textContent = item.hasValidAmat
      ? 'Dosyadan ($AMAT)'
      : (mat ? 'Noktalardan Helmert ile hesaplandı' : 'Mevcut değil');

    el.amatGrid.innerHTML = '';
    const labels = ['a (Y→Y)', 'b (X→Y)', 'c (ΔY Öteleme)', 'd (ΔX Öteleme)', 'e (Y→X)', 'f (X→X)'];
    if (mat && mat.length >= 6) {
      mat.forEach((v, i) => {
        const div = document.createElement('div');
        div.className = 'amat-cell';
        div.innerHTML = `<span>${labels[i]}</span><code>${v.toExponential(8)}</code>`;
        el.amatGrid.appendChild(div);
      });
    } else {
      el.amatGrid.innerHTML = '<div class="empty-state" style="grid-column:span 2">Matris verisi yok.</div>';
    }

    // Live test card description
    if (mat && item.pointCount > 0) {
      el.liveTestCard.classList.remove('hidden');
      el.liveTestDesc.textContent = `Kaynak (${item.sourceSystem}) Y, X koordinatı girin → ${item.targetSystem} olarak dönüştürülüp uyduda işaretlensin.`;
      if (item.points[0]) {
        el.testY.placeholder = item.points[0].y1.toFixed(3);
        el.testX.placeholder = item.points[0].x1.toFixed(3);
      }
    } else {
      el.liveTestCard.classList.add('hidden');
    }
  }

  // ---- LIVE COORDINATE TRANSFORM TEST ----
  el.btnRunTest.addEventListener('click', () => {
    const item = state.activeItem;
    if (!item) return;
    const mat = item.hasValidAmat ? item.amat : item.computedAmat;
    const yIn = parseFloat(el.testY.value);
    const xIn = parseFloat(el.testX.value);
    if (!mat || isNaN(yIn) || isNaN(xIn)) {
      el.testResult.classList.remove('hidden');
      el.testResult.textContent = 'Lütfen geçerli Y ve X değerleri girin.';
      return;
    }

    const out = Geodesy.applyAmat(mat, yIn, xIn);
    // Determine which coordinate pair is national to plot on map
    let natY, natX, datum;
    if (item.natSide === 'R' || item.natSide === 'BOTH') {
      natY = out.y;
      natX = out.x;
      datum = item.natSide === 'BOTH' ? item.targetSystem : (state.activeMode === 'ED50' ? 'ED50' : 'ITRF');
    } else {
      natY = yIn;
      natX = xIn;
      datum = state.activeMode === 'ED50' ? 'ED50' : 'ITRF';
    }

    const wgs = Geodesy.projectedToWGS84(natY, natX, getGeoOpts(datum === 'ED50' ? 'ED50' : 'ITRF'));
    testLayer.clearLayers();
    const m = L.circleMarker([wgs.lat, wgs.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#f43f5e',
      fillOpacity: 1
    }).bindPopup(`
      <div class="popup-box">
        <div class="popup-title" style="color:#fb7185">Test Noktası</div>
        <div class="popup-row"><span>Giriş (${escapeHtml(item.sourceSystem)})</span><span>${yIn.toFixed(3)}, ${xIn.toFixed(3)}</span></div>
        <div class="popup-row"><span>Çıkış (${escapeHtml(item.targetSystem)})</span><span>${out.y.toFixed(3)}, ${out.x.toFixed(3)}</span></div>
        <div class="popup-row"><span>WGS84</span><span>${wgs.lat.toFixed(6)}, ${wgs.lng.toFixed(6)}</span></div>
      </div>
    `).addTo(testLayer);

    map.flyTo([wgs.lat, wgs.lng], 17, { duration: 0.6 });
    m.openPopup();

    el.testResult.classList.remove('hidden');
    el.testResult.innerHTML = `
      <div><b>Çıkış (${escapeHtml(item.targetSystem)}):</b></div>
      <div>Y = ${out.y.toFixed(3)} | X = ${out.x.toFixed(3)}</div>
      <div>WGS84: ${wgs.lat.toFixed(6)}, ${wgs.lng.toFixed(6)}</div>
    `;
  });

  el.btnClearTest.addEventListener('click', () => {
    testLayer.clearLayers();
    el.testY.value = '';
    el.testX.value = '';
    el.testResult.classList.add('hidden');
  });

  // ---- EXPORTS (KML & GeoJSON) ----
  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  el.btnExportKml.addEventListener('click', () => {
    const item = state.activeItem;
    if (!item || item.pointCount === 0) return;
    const geom = computeItemGeometry(item, state.activeMode === 'COMPARE' ? 'ITRF' : state.activeMode);
    const baseName = item.fileName.replace(/\.(dns|dnss)$/i, '');

    let polyXml = '';
    if (geom.hullLatLngs.length >= 3) {
      const ring = [...geom.hullLatLngs, geom.hullLatLngs[0]]
        .map(([lat, lng]) => `${lng.toFixed(7)},${lat.toFixed(7)},0`)
        .join(' ');
      polyXml = `
      <Placemark>
        <name>${escapeXml(baseName)} - Kapsama Poligonu</name>
        <description>${escapeXml(item.categoryLabel)} | ${geom.datum} TM${state.dom} | Alan: ${formatArea(geom.areaM2)}</description>
        <Style>
          <LineStyle><color>ff81b910</color><width>3</width></LineStyle>
          <PolyStyle><color>4481b910</color></PolyStyle>
        </Style>
        <Polygon><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>
      </Placemark>`;
    }

    const ptsXml = geom.points.map(p => `
      <Placemark>
        <name>${escapeXml(p.name)}</name>
        <description>${escapeXml(item.sourceSystem)}: Y=${p.y1.toFixed(3)}, X=${p.x1.toFixed(3)}&#10;${escapeXml(item.targetSystem)}: Y=${p.y2.toFixed(3)}, X=${p.x2.toFixed(3)}</description>
        <Point><coordinates>${p.lng.toFixed(7)},${p.lat.toFixed(7)},0</coordinates></Point>
      </Placemark>`).join('');

    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(baseName)} (${geom.datum})</name>
    ${polyXml}
    ${ptsXml}
  </Document>
</kml>`;

    downloadBlob(kml, `${baseName}_${geom.datum}.kml`, 'application/vnd.google-earth.kml+xml');
  });

  el.btnExportGeoJson.addEventListener('click', () => {
    const item = state.activeItem;
    if (!item || item.pointCount === 0) return;
    const geom = computeItemGeometry(item, state.activeMode === 'COMPARE' ? 'ITRF' : state.activeMode);
    const baseName = item.fileName.replace(/\.(dns|dnss)$/i, '');

    const features = [];
    if (geom.hullLatLngs.length >= 3) {
      const coords = [...geom.hullLatLngs, geom.hullLatLngs[0]].map(([lat, lng]) => [lng, lat]);
      features.push({
        type: 'Feature',
        properties: {
          type: 'coverage_polygon',
          fileName: item.fileName,
          datum: geom.datum,
          area_m2: Math.round(geom.areaM2),
          perimeter_m: Math.round(geom.perimeterM)
        },
        geometry: { type: 'Polygon', coordinates: [coords] }
      });
    }
    for (const p of geom.points) {
      features.push({
        type: 'Feature',
        properties: {
          type: 'control_point',
          name: p.name,
          source_y: p.y1, source_x: p.x1,
          target_y: p.y2, target_x: p.x2,
          datum: geom.datum
        },
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] }
      });
    }

    const fc = { type: 'FeatureCollection', features };
    downloadBlob(JSON.stringify(fc, null, 2), `${baseName}_${geom.datum}.geojson`, 'application/geo+json');
  });

  // ---- UPLOAD / DRAG & DROP .DNS (FILES & FOLDERS) ----
  function sortItemsInPlace(items) {
    items.sort((a, b) => {
      if (a.folder !== b.folder) {
        if (a.folder === 'Ana Klasör') return -1;
        if (b.folder === 'Ana Klasör') return 1;
        return a.folder.localeCompare(b.folder, 'tr');
      }
      return a.fileName.localeCompare(b.fileName, 'tr');
    });
  }

  async function readEntryFilesRecursive(entry, prefix = '') {
    if (!entry) return [];
    if (entry.isFile) {
      if (!/\.(dns|dnss)$/i.test(entry.name)) return [];
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      const relPath = prefix ? `${prefix}/${file.name}` : `Yüklenenler/${file.name}`;
      return [{ file, relPath }];
    }
    if (entry.isDirectory) {
      const reader = entry.createReader();
      const allEntries = [];
      while (true) {
        const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch || batch.length === 0) break;
        allEntries.push(...batch);
      }
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      const nested = await Promise.all(allEntries.map(child => readEntryFilesRecursive(child, nextPrefix)));
      return nested.flat();
    }
    return [];
  }

  async function handleFileRecords(records) {
    const dnsRecords = records.filter(r => r && r.file && /\.(dns|dnss)$/i.test(r.file.name));
    if (dnsRecords.length === 0) return;

    el.statsSubtitle.textContent = `${dnsRecords.length} dosya okunuyor...`;
    const decoder = new TextDecoder('windows-1254');
    const payloads = [];
    for (const rec of dnsRecords) {
      const buf = await rec.file.arrayBuffer();
      payloads.push({
        fileName: rec.file.name,
        relPath: rec.relPath || `Yüklenenler/${rec.file.name}`,
        content: decoder.decode(buf)
      });
    }

    const parsedItems = [];
    const CHUNK_SIZE = 50;
    for (let i = 0; i < payloads.length; i += CHUNK_SIZE) {
      const slice = payloads.slice(i, i + CHUNK_SIZE);
      const res = await fetch('/api/parse-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: slice })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) parsedItems.push(...data.items);
      }
    }

    if (parsedItems.length === 0) {
      updateStatsSubtitle();
      return;
    }

    const existingMap = new Map(state.allItems.map(it => [it.id, it]));
    for (const p of parsedItems) {
      existingMap.set(p.id, p);
    }
    state.allItems = Array.from(existingMap.values());
    sortItemsInPlace(state.allItems);

    updateStatsSubtitle();
    applyFilters();
    renderOverviewPolygons();
    if (state.tkgmParcel) recomputeParcelMatches();

    const target = parsedItems.find(i => i.pointCount > 0) || parsedItems[0];
    if (target) {
      selectItem(target.id, true);
    }
  }

  async function handleDroppedFiles(fileList) {
    const records = Array.from(fileList).map(file => ({
      file,
      relPath: file.webkitRelativePath ? file.webkitRelativePath : `Yüklenenler/${file.name}`
    }));
    await handleFileRecords(records);
  }

  // ---- EVENT BINDINGS ----
  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value;
    el.clearSearch.classList.toggle('hidden', !state.search);
    applyFilters();
  });

  el.clearSearch.addEventListener('click', () => {
    state.search = '';
    el.searchInput.value = '';
    el.clearSearch.classList.add('hidden');
    applyFilters();
  });

  el.filterChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    el.filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    state.filter = btn.dataset.filter;
    applyFilters();
  });

  el.toggleAllPolygons.addEventListener('change', () => {
    state.showAllPolygons = el.toggleAllPolygons.checked;
    renderOverviewPolygons();
  });

  el.btnRefresh.addEventListener('click', () => loadData(true));

  el.fileUpload.addEventListener('change', e => {
    if (e.target.files.length) handleDroppedFiles(e.target.files);
    e.target.value = '';
  });

  el.folderUpload.addEventListener('change', e => {
    if (e.target.files.length) handleDroppedFiles(e.target.files);
    e.target.value = '';
  });

  el.btnToggleSidebar.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
    setTimeout(() => map.invalidateSize(), 220);
  });

  el.btnCloseInspector.addEventListener('click', () => {
    el.inspector.classList.add('hidden');
    setTimeout(() => map.invalidateSize(), 50);
  });

  el.btnLabels.addEventListener('click', () => {
    state.showLabels = !state.showLabels;
    el.btnLabels.classList.toggle('active', state.showLabels);
    renderActiveOnMap(false);
  });

  el.btnPolygon.addEventListener('click', () => {
    state.showPolygon = !state.showPolygon;
    el.btnPolygon.classList.toggle('active', state.showPolygon);
    renderActiveOnMap(false);
  });

  el.btnFitBounds.addEventListener('click', () => {
    if (!state.activeItem || state.activeItem.pointCount === 0) return;
    const geom = computeItemGeometry(state.activeItem, state.activeMode);
    if (geom) fitActiveBounds(geom.points.map(p => [p.lat, p.lng]));
  });

  el.domSelect.addEventListener('change', () => {
    const [zt, domStr] = el.domSelect.value.split(':');
    state.zoneType = zt;
    state.dom = Number(domStr);
    renderOverviewPolygons();
    renderInspector();
    renderActiveOnMap(true);
    if (state.tkgmParcel) recomputeParcelMatches();
  });

  el.ed50ModelSelect.addEventListener('change', () => {
    state.ed50Model = el.ed50ModelSelect.value;
    renderOverviewPolygons();
    renderInspector();
    renderActiveOnMap(false);
    if (state.tkgmParcel) recomputeParcelMatches();
  });

  el.basemapSelect.addEventListener('change', () => {
    const key = el.basemapSelect.value;
    if (basemaps[key]) {
      map.removeLayer(currentBasemap);
      currentBasemap = basemaps[key].addTo(map);
    }
  });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab === 'points' ? 'tabPoints' : 'tabAmat';
      document.getElementById(target).classList.add('active');
    });
  });

  map.on('mousemove', e => {
    el.cursorCoords.textContent = `Enlem: ${e.latlng.lat.toFixed(6)} , Boylam: ${e.latlng.lng.toFixed(6)}`;
  });

  // Keep Leaflet crisp on any viewport / panel resize
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(document.getElementById('map'));
  }

  // Drag & drop on window
  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    e.preventDefault();
    dragDepth++;
    el.dropOverlay.classList.remove('hidden');
  });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) el.dropOverlay.classList.add('hidden');
  });
  window.addEventListener('drop', async e => {
    e.preventDefault();
    dragDepth = 0;
    el.dropOverlay.classList.add('hidden');

    if (e.dataTransfer.items && e.dataTransfer.items.length > 0 && typeof e.dataTransfer.items[0].webkitGetAsEntry === 'function') {
      const entries = [];
      for (const item of e.dataTransfer.items) {
        const entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      }
      if (entries.length > 0) {
        const nested = await Promise.all(entries.map(en => readEntryFilesRecursive(en, '')));
        const records = nested.flat();
        if (records.length > 0) {
          await handleFileRecords(records);
          return;
        }
      }
    }
    if (e.dataTransfer.files.length) {
      await handleDroppedFiles(e.dataTransfer.files);
    }
  });

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function escapeXml(s) {
    return escapeHtml(s);
  }

  // ---- TKGM MEGSİS PARSEL SORGU & DÖNÜŞÜM EŞLEŞTİRME ----
  function switchSidebarMode(mode) {
    state.sidebarMode = mode;
    const isTkgm = mode === 'tkgm';
    el.tabSidebarDns.classList.toggle('active', !isTkgm);
    el.tabSidebarTkgm.classList.toggle('active', isTkgm);
    el.viewSidebarDns.classList.toggle('hidden', isTkgm);
    el.viewSidebarTkgm.classList.toggle('hidden', !isTkgm);
    if (isTkgm) {
      el.sidebar.classList.remove('collapsed');
      if (!state.provincesLoaded) loadProvinces();
    }
  }

  function setTkgmStatus(msg, type = 'info') {
    el.tkgmStatus.textContent = msg;
    el.tkgmStatus.className = `tkgm-status ${type}`;
    el.tkgmStatus.classList.remove('hidden');
  }

  function clearTkgmStatus() {
    el.tkgmStatus.classList.add('hidden');
    el.tkgmStatus.textContent = '';
  }

  function setMapPickMode(enabled) {
    state.mapPickMode = enabled;
    el.btnTkgmMapPick.classList.toggle('active', enabled);
    el.btnQuickMapPick.classList.toggle('active', enabled);
    document.getElementById('map').classList.toggle('pick-cursor', enabled);
    if (enabled) {
      el.activeStatus.textContent = '🎯 HARİTADAN PARSEL SEÇİMİ AKTİF — Uydu görüntüsünde bir parsele tıklayın';
      if (state.sidebarMode === 'tkgm') {
        setTkgmStatus('Haritada sorgulamak istediğiniz parsele tıklayın.', 'info');
      }
    } else if (state.activeItem) {
      renderActiveOnMap(false);
    } else {
      el.activeStatus.textContent = 'Soldan bir dönüşüm dosyası veya TKGM parseli seçin';
    }
  }

  const BASE_TKGM_DIRECT = 'https://cbsapi.tkgm.gov.tr/megsiswebapi.v3/api';

  async function fetchTkgmJson(proxyPath, directPath) {
    try {
      const resp = await fetch(`/api/tkgm/${proxyPath}`);
      if (resp.ok) return await resp.json();
      if (resp.status < 500) throw new Error(`HTTP ${resp.status}`);
    } catch (proxyErr) {
      if (/^HTTP 4/.test(proxyErr.message)) throw proxyErr;
    }
    // Fallback: direct browser request to TKGM API (useful when cloud host IP is rate-limited)
    const directResp = await fetch(`${BASE_TKGM_DIRECT}/${directPath}`);
    if (!directResp.ok) throw new Error(`HTTP ${directResp.status}`);
    return await directResp.json();
  }

  async function loadProvinces() {
    el.tkgmIl.innerHTML = '<option value="">İller yükleniyor...</option>';
    setTkgmStatus('TKGM il listesi yükleniyor...', 'info');
    try {
      const data = await fetchTkgmJson('iller', 'idariYapi/ilListe');
      el.tkgmIl.innerHTML = '<option value="">İl Seçiniz</option>';
      const feats = (data && data.features) ? data.features : [];
      feats.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr'));
      let konyaId = null;
      for (const f of feats) {
        const opt = document.createElement('option');
        opt.value = f.properties.id;
        opt.textContent = f.properties.text;
        el.tkgmIl.appendChild(opt);
        if (normalizeTr(f.properties.text) === 'konya') konyaId = String(f.properties.id);
      }
      state.provincesLoaded = true;
      clearTkgmStatus();

      // Convenience: pre-select Konya and load its districts automatically
      if (konyaId) {
        el.tkgmIl.value = konyaId;
        await loadDistricts(konyaId, 'cihanbeyli');
      }
    } catch (err) {
      el.tkgmIl.innerHTML = '<option value="">İller yüklenemedi</option>';
      setTkgmStatus('TKGM il listesi alınamadı: ' + err.message, 'error');
    }
  }

  async function loadDistricts(ilId, autoSelectName = null) {
    el.tkgmIlce.disabled = true;
    el.tkgmMahalle.disabled = true;
    el.tkgmIlce.innerHTML = '<option value="">Yükleniyor...</option>';
    el.tkgmMahalle.innerHTML = '<option value="">Önce ilçe seçin</option>';
    if (!ilId) {
      el.tkgmIlce.innerHTML = '<option value="">Önce il seçin</option>';
      return;
    }
    setTkgmStatus('İlçeler getiriliyor...', 'info');
    try {
      const data = await fetchTkgmJson(`ilceler/${ilId}`, `idariYapi/ilceListe/${ilId}`);
      el.tkgmIlce.innerHTML = '<option value="">İlçe Seçiniz</option>';
      const feats = (data && data.features) ? data.features : [];
      feats.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr'));
      let autoId = null;
      for (const f of feats) {
        const opt = document.createElement('option');
        opt.value = f.properties.id;
        opt.textContent = f.properties.text;
        el.tkgmIlce.appendChild(opt);
        if (autoSelectName && normalizeTr(f.properties.text) === autoSelectName) {
          autoId = String(f.properties.id);
        }
      }
      el.tkgmIlce.disabled = false;
      clearTkgmStatus();
      if (autoId) {
        el.tkgmIlce.value = autoId;
        await loadNeighborhoods(autoId);
      }
    } catch (err) {
      el.tkgmIlce.innerHTML = '<option value="">Hata</option>';
      setTkgmStatus('İlçe listesi alınamadı: ' + err.message, 'error');
    }
  }

  async function loadNeighborhoods(ilceId) {
    el.tkgmMahalle.disabled = true;
    el.tkgmMahalle.innerHTML = '<option value="">Yükleniyor...</option>';
    if (!ilceId) {
      el.tkgmMahalle.innerHTML = '<option value="">Önce ilçe seçin</option>';
      return;
    }
    setTkgmStatus('Mahalle / köyler getiriliyor...', 'info');
    try {
      const data = await fetchTkgmJson(`mahalleler/${ilceId}`, `idariYapi/mahalleListe/${ilceId}`);
      el.tkgmMahalle.innerHTML = '<option value="">Mahalle / Köy Seçiniz</option>';
      const feats = (data && data.features) ? data.features : [];
      feats.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr'));
      for (const f of feats) {
        const opt = document.createElement('option');
        opt.value = f.properties.id;
        opt.textContent = f.properties.text;
        el.tkgmMahalle.appendChild(opt);
      }
      el.tkgmMahalle.disabled = false;
      clearTkgmStatus();
    } catch (err) {
      el.tkgmMahalle.innerHTML = '<option value="">Hata</option>';
      setTkgmStatus('Mahalle listesi alınamadı: ' + err.message, 'error');
    }
  }

  function extractParcelRings(feature) {
    const geom = feature && feature.geometry;
    if (!geom || !geom.coordinates) return [];
    const rings = [];
    if (geom.type === 'Polygon') {
      if (geom.coordinates[0]) {
        rings.push(geom.coordinates[0].map(([lng, lat]) => [lat, lng]));
      }
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (poly && poly[0]) {
          rings.push(poly[0].map(([lng, lat]) => [lat, lng]));
        }
      }
    }
    return rings;
  }

  async function executeTkgmFormQuery() {
    const mahalleId = el.tkgmMahalle.value;
    const ada = (el.tkgmAda.value.trim()) || '0';
    const parsel = el.tkgmParsel.value.trim();

    if (!mahalleId || !parsel) {
      setTkgmStatus('Lütfen Mahalle/Köy seçip Parsel No girin.', 'error');
      return;
    }

    el.btnTkgmQuery.disabled = true;
    setTkgmStatus('TKGM MEGSİS parsel geometrisi sorgulanıyor...', 'info');
    try {
      const pSub = `${encodeURIComponent(mahalleId)}/${encodeURIComponent(ada)}/${encodeURIComponent(parsel)}`;
      const data = await fetchTkgmJson(`parsel/${pSub}`, `parsel/${pSub}`);
      const feature = data && data.type === 'Feature'
        ? data
        : (data && data.features && data.features.length ? data.features[0] : null);
      if (!feature || !feature.geometry) {
        setTkgmStatus('Bu kriterlere uygun parsel bulunamadı.', 'error');
        return;
      }
      applyQueriedParcel(feature, {
        ilAd: el.tkgmIl.options[el.tkgmIl.selectedIndex]?.text || '',
        ilceAd: el.tkgmIlce.options[el.tkgmIlce.selectedIndex]?.text || '',
        mahalleAd: el.tkgmMahalle.options[el.tkgmMahalle.selectedIndex]?.text || '',
        adaNo: ada,
        parselNo: parsel
      });
    } catch (err) {
      setTkgmStatus('TKGM sorgu hatası: ' + err.message, 'error');
    } finally {
      el.btnTkgmQuery.disabled = false;
    }
  }

  async function queryTkgmByCoord(lat, lng) {
    switchSidebarMode('tkgm');
    setTkgmStatus(`Konum sorgulanıyor (${lat.toFixed(6)}, ${lng.toFixed(6)})...`, 'info');
    try {
      const cSub = `${lat.toFixed(7)}/${lng.toFixed(7)}`;
      const data = await fetchTkgmJson(`koordinat/${cSub}`, `parsel/${cSub}/`);
      const feature = data && data.type === 'Feature'
        ? data
        : (data && data.features && data.features.length ? data.features[0] : null);
      if (!feature || !feature.geometry) {
        setTkgmStatus('Tıklanan noktada kayıtlı TKGM parseli bulunamadı.', 'error');
        return;
      }
      setMapPickMode(false);
      applyQueriedParcel(feature, {});
    } catch (err) {
      setTkgmStatus('Konumdan parsel sorgulanamadı: ' + err.message, 'error');
    }
  }

  function applyQueriedParcel(feature, fallbackProps = {}) {
    const rings = extractParcelRings(feature);
    if (rings.length === 0) {
      setTkgmStatus('Parsel geometrisi okunamadı.', 'error');
      return;
    }
    const p = feature.properties || {};
    const props = {
      ilAd: p.ilAd || fallbackProps.ilAd || '',
      ilceAd: p.ilceAd || fallbackProps.ilceAd || '',
      mahalleAd: p.mahalleAd || fallbackProps.mahalleAd || '',
      adaNo: p.adaNo != null ? String(p.adaNo) : (fallbackProps.adaNo || '0'),
      parselNo: p.parselNo != null ? String(p.parselNo) : (fallbackProps.parselNo || ''),
      alan: p.alan || '',
      nitelik: p.nitelik || '—',
      mevkii: p.mevkii || '—'
    };

    const allPts = rings.flat();
    const bounds = L.latLngBounds(allPts);

    state.tkgmParcel = { feature, props, rings, bounds };

    // Update badge & card
    el.tkgmActiveBadge.textContent = `${props.adaNo}/${props.parselNo}`;
    el.tkgmActiveBadge.classList.remove('hidden');
    el.parcelAdaParsel.textContent = `Ada ${props.adaNo} / Parsel ${props.parselNo}`;
    el.parcelLocation.textContent = [props.ilAd, props.ilceAd, props.mahalleAd].filter(Boolean).join(' › ');
    el.parcelArea.textContent = props.alan ? `${props.alan} m²` : '—';
    el.parcelNitelik.textContent = props.nitelik || '—';
    el.parcelMevkii.textContent = props.mevkii || '—';
    el.tkgmParcelCard.classList.remove('hidden');
    el.tkgmMatchesWrap.classList.remove('hidden');
    el.tkgmEmptyHint.classList.add('hidden');

    renderParcelOnMap();
    recomputeParcelMatches();

    // Zoom smoothly to parcel
    map.flyToBounds(bounds, { padding: [90, 90], maxZoom: 18, duration: 0.75 });

    const coveringCount = state.tkgmMatches.filter(m => m.status === 'FULL' || m.status === 'PARTIAL').length;
    setTkgmStatus(
      coveringCount > 0
        ? `Parsel bulundu! ${coveringCount} dönüşüm bu parseli kapsıyor.`
        : 'Parsel bulundu! Doğrudan kapsayan dönüşüm yok; en yakın dönüşümler listelendi.',
      coveringCount > 0 ? 'ok' : 'info'
    );
  }

  function renderParcelOnMap() {
    parcelLayer.clearLayers();
    if (!state.tkgmParcel) return;
    const { rings, props } = state.tkgmParcel;
    const apText = `${props.adaNo}/${props.parselNo}`;
    const locText = [props.ilAd, props.ilceAd, props.mahalleAd].filter(Boolean).join(' / ');

    for (const ring of rings) {
      // High-contrast outer glow
      L.polygon(ring, {
        color: '#0284c7',
        weight: 6,
        opacity: 0.45,
        fill: false,
        interactive: false
      }).addTo(parcelLayer);

      const poly = L.polygon(ring, {
        color: '#38bdf8',
        weight: 2.8,
        opacity: 1,
        fillColor: '#38bdf8',
        fillOpacity: 0.25
      });

      poly.bindTooltip(`Parsel ${apText}`, {
        permanent: true,
        direction: 'center',
        className: 'parcel-tooltip'
      });

      poly.bindPopup(`
        <div class="popup-box">
          <div class="popup-title" style="color:#38bdf8">TKGM Parsel ${escapeHtml(apText)}</div>
          <div class="popup-row"><span>Konum</span><span>${escapeHtml(locText)}</span></div>
          <div class="popup-row"><span>Tapu Alanı</span><span>${escapeHtml(props.alan || '—')} m²</span></div>
          <div class="popup-row"><span>Nitelik</span><span>${escapeHtml(props.nitelik)}</span></div>
          <div class="popup-row"><span>Mevkii</span><span>${escapeHtml(props.mevkii)}</span></div>
        </div>
      `);
      poly.addTo(parcelLayer);
    }
  }

  function recomputeParcelMatches() {
    if (!state.tkgmParcel) {
      state.tkgmMatches = [];
      matchingOverviewLayer.clearLayers();
      return;
    }

    const matches = [];
    for (const item of state.allItems) {
      if (item.pointCount === 0) continue;
      const geom = computeItemGeometry(item, item.primaryDatum);
      if (!geom) continue;
      const res = Geodesy.analyzeParcelVsTransformation(
        state.tkgmParcel.rings,
        geom.hullLatLngs,
        geom.points
      );
      matches.push({
        item,
        geom,
        status: res.status,
        insideRatio: res.insideRatio,
        distanceM: res.distanceM
      });
    }

    // Sort: FULL (smallest local coverage first) -> PARTIAL (highest overlap then smallest area) -> NEAR (closest distance)
    const rank = { FULL: 0, PARTIAL: 1, NEAR: 2 };
    matches.sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      if (a.status === 'FULL') return (a.geom.areaM2 || Infinity) - (b.geom.areaM2 || Infinity);
      if (a.status === 'PARTIAL') {
        if (Math.abs(b.insideRatio - a.insideRatio) > 0.01) return b.insideRatio - a.insideRatio;
        return (a.geom.areaM2 || Infinity) - (b.geom.areaM2 || Infinity);
      }
      return a.distanceM - b.distanceM;
    });

    state.tkgmMatches = matches;

    const covering = matches.filter(m => m.status === 'FULL' || m.status === 'PARTIAL');
    el.parcelMatchCount.textContent = `${covering.length} dönüşüm`;

    renderTkgmMatchesList();
    renderMatchingPolygonsLayer();
  }

  function renderMatchingPolygonsLayer() {
    matchingOverviewLayer.clearLayers();
    if (!state.tkgmParcel || !state.showMatchingPolys) return;

    const covering = state.tkgmMatches.filter(m => m.status === 'FULL' || m.status === 'PARTIAL');
    for (const m of covering) {
      if (!m.geom || m.geom.hullLatLngs.length < 3) continue;
      if (state.activeItem && state.activeItem.id === m.item.id) continue; // activeLayer draws it

      const color = itemColor(m.item);
      const poly = L.polygon(m.geom.hullLatLngs, {
        color,
        weight: 1.8,
        opacity: 0.8,
        fillColor: color,
        fillOpacity: 0.025,
        dashArray: m.status === 'PARTIAL' ? '6, 5' : null
      });
      poly.bindTooltip(
        `<strong>${escapeHtml(m.item.fileName)}</strong><br>${m.status === 'FULL' ? '✅ Tam Kapsıyor' : '⚡ Kısmen Kesişiyor'} • ${escapeHtml(m.item.categoryLabel)} • ${formatArea(m.geom.areaM2)}`,
        { sticky: true, className: 'pt-tooltip' }
      );
      poly.on('click', () => selectItem(m.item.id, false));
      poly.addTo(matchingOverviewLayer);
    }
  }

  function renderTkgmMatchesList() {
    const container = el.tkgmMatchesList;
    container.innerHTML = '';
    if (!state.tkgmParcel) return;

    const f = state.tkgmMatchFilter;
    const filtered = state.tkgmMatches.filter(m => {
      const it = m.item;
      if (f === 'ITRF' && !(it.primaryDatum === 'ITRF' && it.natSide !== 'BOTH')) return false;
      if (f === 'ED50' && !(it.primaryDatum === 'ED50' && it.natSide !== 'BOTH')) return false;
      if (f === 'BOTH' && it.natSide !== 'BOTH') return false;
      if (f === 'MEVZI' && !(it.natSide === 'L' || it.natSide === 'R')) return false;
      return true;
    });

    const fullList = filtered.filter(m => m.status === 'FULL');
    const partialList = filtered.filter(m => m.status === 'PARTIAL');
    const nearList = filtered.filter(m => m.status === 'NEAR').slice(0, 8);

    const frag = document.createDocumentFragment();

    function appendGroup(title, cls, list) {
      if (list.length === 0) return;
      const h = document.createElement('div');
      h.className = `match-group-title ${cls}`;
      h.innerHTML = `<span>${title}</span><span>${list.length}</span>`;
      frag.appendChild(h);

      for (const m of list) {
        const it = m.item;
        const isActive = state.activeItem && state.activeItem.id === it.id;
        const card = document.createElement('div');
        card.className = 'match-card' + (isActive ? ' active' : '');

        let statusBadge = '';
        if (m.status === 'FULL') {
          statusBadge = '<span class="badge badge-full">Tam İçinde</span>';
        } else if (m.status === 'PARTIAL') {
          const pct = Math.round(m.insideRatio * 100);
          statusBadge = `<span class="badge badge-partial">Kısmen (${pct > 0 ? '%' + pct : 'Sınırda'})</span>`;
        } else {
          statusBadge = `<span class="badge badge-near">${formatLength(m.distanceM)} yakında</span>`;
        }

        card.innerHTML = `
          <div class="match-card-name">${escapeHtml(it.fileName)}</div>
          <div class="match-card-sub">${escapeHtml(it.folder)} • Alan: ${formatArea(m.geom.areaM2)}</div>
          <div class="match-card-badges">
            ${statusBadge}
            <span class="badge ${badgeClass(it)}">${escapeHtml(it.categoryLabel)}</span>
            <span class="badge badge-pts">${it.pointCount} nokta</span>
          </div>
        `;
        card.addEventListener('click', () => {
          selectItem(it.id, true);
        });
        frag.appendChild(card);
      }
    }

    appendGroup('✅ Tam Kapsayan Dönüşümler (Lokal → Genel)', 'full', fullList);
    appendGroup('⚡ Kısmen Kesişen Dönüşümler', 'partial', partialList);
    appendGroup('📍 En Yakın Diğer Dönüşümler', 'near', nearList);

    if (fullList.length === 0 && partialList.length === 0 && nearList.length === 0) {
      container.innerHTML = '<div class="empty-state">Seçili filtreye uygun dönüşüm bulunamadı.</div>';
      return;
    }
    container.appendChild(frag);
  }

  function clearTkgmParcel() {
    state.tkgmParcel = null;
    state.tkgmMatches = [];
    parcelLayer.clearLayers();
    matchingOverviewLayer.clearLayers();
    el.tkgmActiveBadge.classList.add('hidden');
    el.tkgmParcelCard.classList.add('hidden');
    el.tkgmMatchesWrap.classList.add('hidden');
    el.tkgmEmptyHint.classList.remove('hidden');
    el.tkgmAda.value = '';
    el.tkgmParsel.value = '';
    clearTkgmStatus();
  }

  // TKGM Event Listeners
  el.tabSidebarDns.addEventListener('click', () => switchSidebarMode('dns'));
  el.tabSidebarTkgm.addEventListener('click', () => switchSidebarMode('tkgm'));

  el.tkgmIl.addEventListener('change', () => loadDistricts(el.tkgmIl.value));
  el.tkgmIlce.addEventListener('change', () => loadNeighborhoods(el.tkgmIlce.value));
  el.btnTkgmQuery.addEventListener('click', executeTkgmFormQuery);
  el.btnTkgmClear.addEventListener('click', clearTkgmParcel);

  [el.tkgmAda, el.tkgmParsel].forEach(inp => {
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') executeTkgmFormQuery();
    });
  });

  el.btnTkgmMapPick.addEventListener('click', () => setMapPickMode(!state.mapPickMode));
  el.btnQuickMapPick.addEventListener('click', () => {
    const next = !state.mapPickMode;
    setMapPickMode(next);
    if (next) switchSidebarMode('tkgm');
  });

  el.btnZoomParcel.addEventListener('click', () => {
    if (state.tkgmParcel && state.tkgmParcel.bounds) {
      map.flyToBounds(state.tkgmParcel.bounds, { padding: [90, 90], maxZoom: 18, duration: 0.65 });
    }
  });

  el.toggleShowMatchingPolys.addEventListener('change', () => {
    state.showMatchingPolys = el.toggleShowMatchingPolys.checked;
    renderMatchingPolygonsLayer();
  });

  el.matchFilterChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    el.matchFilterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    state.tkgmMatchFilter = btn.dataset.mfilter;
    renderTkgmMatchesList();
  });

  map.on('click', e => {
    if (!state.mapPickMode) return;
    queryTkgmByCoord(e.latlng.lat, e.latlng.lng);
  });

  // ---- BOOT ----
  loadData();
})();
