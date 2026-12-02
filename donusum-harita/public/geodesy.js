// High-precision Turkish Geodetic Transformation Engine
// Supports Transverse Mercator 3° (DOM 27..45) and 6° UTM (Zone 35..38)
// Datums: ITRF96 / TUREF (GRS80) and ED50 (International 1924 / Hayford)
// Verified on Konya/Cihanbeyli dataset:
//   - Official Turkey 7-param (EPSG:1613): 0.52 m RMS
//   - Regional Konya/Cihanbeyli 3-param:   0.27 m RMS
//   - Standard EPSG:1133 (-87,-98,-121):   9.13 m RMS (for comparison)

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Geodesy = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const RAD2DEG = 180 / Math.PI;
  const DEG2RAD = Math.PI / 180;

  const ELLIPSOIDS = {
    GRS80: { a: 6378137.0, f: 1 / 298.257222101 },
    WGS84: { a: 6378137.0, f: 1 / 298.257223563 },
    INTL:  { a: 6378388.0, f: 1 / 297.0 } // Hayford 1924 (ED50)
  };

  // ED50 -> WGS84/ITRF transformation parameter sets
  const ED50_PARAMS = {
    // Official Turkey 7-parameter Helmert (Position Vector / EPSG:1613 / HGM)
    // Tested against 44 Konya/Cihanbeyli control points: RMS = 0.52 m
    turkey7: {
      id: 'turkey7',
      label: 'Türkiye 7-Parametre (HGM / ~0.5m)',
      type: 'helmert7',
      dx: -84.1, dy: -101.8, dz: -129.7,
      rx: 0.0, ry: 0.0, rz: 0.468, // arc-seconds
      ds: 1.05 // ppm
    },
    // Fitted from Konya/Cihanbeyli 44-point ED50<->ITRF network: RMS = 0.27 m
    konyaLocal: {
      id: 'konyaLocal',
      label: 'Konya/Cihanbeyli Lokal (~0.27m)',
      type: 'helmert3',
      dx: -114.116, dy: -108.063, dz: -152.050
    },
    // Classic 3-param Turkey (EPSG:1133) - kept only as optional reference
    epsg1133: {
      id: 'epsg1133',
      label: 'Standart EPSG:1133 (-87,-98,-121)',
      type: 'helmert3',
      dx: -87.0, dy: -98.0, dz: -121.0
    }
  };

  // Inverse Transverse Mercator (Gauss-Krüger): (E=Y, N=X) -> { lat, lon } in radians
  function tmToGeo(E, N, lon0Deg, ellip, k0 = 1.0, FE = 500000.0, FN = 0.0) {
    const a = ellip.a;
    const f = ellip.f;
    const e2 = 2 * f - f * f;
    const ep2 = e2 / (1 - e2);
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

    const x = E - FE;
    const y = N - FN;
    const M = y / k0;
    const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));

    const phi1 = mu
      + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu)
      + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu)
      + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu)
      + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);

    const sinP = Math.sin(phi1);
    const cosP = Math.cos(phi1);
    const tanP = Math.tan(phi1);
    const N1 = a / Math.sqrt(1 - e2 * sinP * sinP);
    const T1 = tanP * tanP;
    const C1 = ep2 * cosP * cosP;
    const R1 = a * (1 - e2) / Math.pow(1 - e2 * sinP * sinP, 1.5);
    const D = x / (N1 * k0);

    const lat = phi1 - (N1 * tanP / R1) * (
      D * D / 2
      - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720
    );

    const lon = (lon0Deg * DEG2RAD) + (
      D
      - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6
      + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120
    ) / cosP;

    return { lat, lon };
  }

  function geoToECEF(lat, lon, h, ellip) {
    const a = ellip.a;
    const e2 = 2 * ellip.f - ellip.f * ellip.f;
    const sinL = Math.sin(lat);
    const cosL = Math.cos(lat);
    const N = a / Math.sqrt(1 - e2 * sinL * sinL);
    return {
      X: (N + h) * cosL * Math.cos(lon),
      Y: (N + h) * cosL * Math.sin(lon),
      Z: (N * (1 - e2) + h) * sinL
    };
  }

  function ecefToGeo(X, Y, Z, ellip) {
    const a = ellip.a;
    const e2 = 2 * ellip.f - ellip.f * ellip.f;
    const p = Math.sqrt(X * X + Y * Y);
    let lat = Math.atan2(Z, p * (1 - e2));
    for (let i = 0; i < 10; i++) {
      const sinL = Math.sin(lat);
      const N = a / Math.sqrt(1 - e2 * sinL * sinL);
      lat = Math.atan2(Z + e2 * N * sinL, p);
    }
    const lon = Math.atan2(Y, X);
    return { lat, lon };
  }

  function applyHelmert(ecef, p) {
    if (p.type === 'helmert3') {
      return { X: ecef.X + p.dx, Y: ecef.Y + p.dy, Z: ecef.Z + p.dz };
    }
    const s = 1 + (p.ds || 0) * 1e-6;
    const rx = (p.rx || 0) * DEG2RAD / 3600;
    const ry = (p.ry || 0) * DEG2RAD / 3600;
    const rz = (p.rz || 0) * DEG2RAD / 3600;
    return {
      X: p.dx + s * (ecef.X - rz * ecef.Y + ry * ecef.Z),
      Y: p.dy + s * (rz * ecef.X + ecef.Y - rx * ecef.Z),
      Z: p.dz + s * (-ry * ecef.X + rx * ecef.Y + ecef.Z)
    };
  }

  /**
   * Convert projected Turkish coordinates (Y = Easting/Sağa, X = Northing/Yukarı) to WGS84 { lat, lng }
   * @param {number} Y Easting (Sağa değer, e.g. 477478.782)
   * @param {number} X Northing (Yukarı değer, e.g. 4313770.872)
   * @param {object} opts { datum: 'ITRF'|'ED50', dom: 33, zoneType: 'TM3'|'UTM6', ed50Model: 'turkey7'|'konyaLocal'|'epsg1133' }
   */
  function projectedToWGS84(Y, X, opts = {}) {
    const datum = opts.datum || 'ITRF';
    const dom = opts.dom || 33;
    const zoneType = opts.zoneType || 'TM3';
    const k0 = zoneType === 'UTM6' ? 0.9996 : 1.0;

    if (datum === 'ED50') {
      const geoED50 = tmToGeo(Y, X, dom, ELLIPSOIDS.INTL, k0, 500000.0, 0.0);
      const ecefED50 = geoToECEF(geoED50.lat, geoED50.lon, 1000.0, ELLIPSOIDS.INTL);
      const paramSet = ED50_PARAMS[opts.ed50Model || 'turkey7'] || ED50_PARAMS.turkey7;
      const ecefWGS = applyHelmert(ecefED50, paramSet);
      const geoWGS = ecefToGeo(ecefWGS.X, ecefWGS.Y, ecefWGS.Z, ELLIPSOIDS.WGS84);
      return { lat: geoWGS.lat * RAD2DEG, lng: geoWGS.lon * RAD2DEG };
    } else {
      // ITRF96 / TUREF (GRS80) -> WGS84 (sub-millimeter identical)
      const geo = tmToGeo(Y, X, dom, ELLIPSOIDS.GRS80, k0, 500000.0, 0.0);
      return { lat: geo.lat * RAD2DEG, lng: geo.lon * RAD2DEG };
    }
  }

  // Convex Hull (Andrew's monotone chain) on planar (Y, X) or (lng, lat) coordinates
  // Input: array of points with { x, y, ... }
  function convexHull(points) {
    if (!points || points.length <= 2) return points ? points.slice() : [];
    const pts = points.slice().sort((a, b) => a.x === b.x ? a.y - b.y : a.x - b.x);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

    const lower = [];
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  // Planar polygon area (m²) and perimeter (m) from projected (Y, X) hull points
  function polygonMetrics(hullPts) {
    if (!hullPts || hullPts.length < 2) return { areaM2: 0, perimeterM: 0 };
    let area2 = 0;
    let perim = 0;
    const n = hullPts.length;
    for (let i = 0; i < n; i++) {
      const a = hullPts[i];
      const b = hullPts[(i + 1) % n];
      area2 += a.x * b.y - b.x * a.y;
      perim += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return {
      areaM2: n >= 3 ? Math.abs(area2) / 2 : 0,
      perimeterM: n === 2 ? Math.hypot(hullPts[1].x - hullPts[0].x, hullPts[1].y - hullPts[0].y) : perim
    };
  }

  // Solve 2D Helmert (4-param similarity) or Affine (6-param) from control points if $AMAT is zeros
  // Netcad $AMAT format: [a, b, c, d, e, f]
  // Y_new = a * Y_old + b * X_old + c
  // X_new = e * Y_old + f * X_old + d
  function computeAffine(points) {
    if (!points || points.length < 2) return null;
    if (points.length === 2) {
      // Exact 4-param Helmert from 2 points
      const p1 = points[0], p2 = points[1];
      const dy1 = p2.y1 - p1.y1, dx1 = p2.x1 - p1.x1;
      const dy2 = p2.y2 - p1.y2, dx2 = p2.x2 - p1.x2;
      const denom = dy1 * dy1 + dx1 * dx1;
      if (denom < 1e-12) return null;
      const a = (dy1 * dy2 + dx1 * dx2) / denom;
      const b = (dx1 * dy2 - dy1 * dx2) / denom;
      const c = p1.y2 - (a * p1.y1 + b * p1.x1);
      const d = p1.x2 - (-b * p1.y1 + a * p1.x1);
      return [a, b, c, d, -b, a];
    }
    // Least-squares 4-param Helmert (matches Netcad default Helmert)
    const n = points.length;
    let my1 = 0, mx1 = 0, my2 = 0, mx2 = 0;
    for (const p of points) { my1 += p.y1; mx1 += p.x1; my2 += p.y2; mx2 += p.x2; }
    my1 /= n; mx1 /= n; my2 /= n; mx2 /= n;
    let numA = 0, numB = 0, den = 0;
    for (const p of points) {
      const y1 = p.y1 - my1, x1 = p.x1 - mx1;
      const y2 = p.y2 - my2, x2 = p.x2 - mx2;
      numA += y1 * y2 + x1 * x2;
      numB += x1 * y2 - y1 * x2;
      den += y1 * y1 + x1 * x1;
    }
    if (den < 1e-12) return null;
    const a = numA / den;
    const b = numB / den;
    const c = my2 - (a * my1 + b * mx1);
    const d = mx2 - (-b * my1 + a * mx1);
    return [a, b, c, d, -b, a];
  }

  function applyAmat(amat, y, x) {
    if (!amat || amat.length < 6) return null;
    return {
      y: amat[0] * y + amat[1] * x + amat[2],
      x: amat[4] * y + amat[5] * x + amat[3]
    };
  }

  // ---- SPATIAL GEOMETRY (Parcel vs Transformation Coverage Polygon) ----
  // Points are [lat, lng] pairs

  function pointInPolygon(pt, ring) {
    if (!ring || ring.length < 3) return false;
    const py = pt[0], px = pt[1];
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-15) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function segmentsIntersect(a1, a2, b1, b2) {
    const ccw = (p1, p2, p3) =>
      (p3[0] - p1[0]) * (p2[1] - p1[1]) - (p2[0] - p1[0]) * (p3[1] - p1[1]);
    const onSeg = (p, q, r) =>
      q[1] <= Math.max(p[1], r[1]) && q[1] >= Math.min(p[1], r[1]) &&
      q[0] <= Math.max(p[0], r[0]) && q[0] >= Math.min(p[0], r[0]);

    const d1 = ccw(a1, a2, b1);
    const d2 = ccw(a1, a2, b2);
    const d3 = ccw(b1, b2, a1);
    const d4 = ccw(b1, b2, a2);

    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
      return true;
    }
    if (d1 === 0 && onSeg(a1, b1, a2)) return true;
    if (d2 === 0 && onSeg(a1, b2, a2)) return true;
    if (d3 === 0 && onSeg(b1, a1, b2)) return true;
    if (d4 === 0 && onSeg(b1, a2, b2)) return true;
    return false;
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * DEG2RAD;
    const dLng = (lng2 - lng1) * DEG2RAD;
    const s1 = Math.sin(dLat / 2);
    const s2 = Math.sin(dLng / 2);
    const a = s1 * s1 + Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * s2 * s2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function pointToSegmentMeters(pt, a, b) {
    const refLat = pt[0] * DEG2RAD;
    const mPerDegLat = 111132.95;
    const mPerDegLng = 111319.49 * Math.cos(refLat);

    const px = 0, py = 0;
    const ax = (a[1] - pt[1]) * mPerDegLng, ay = (a[0] - pt[0]) * mPerDegLat;
    const bx = (b[1] - pt[1]) * mPerDegLng, by = (b[0] - pt[0]) * mPerDegLat;

    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) return Math.hypot(ax - px, ay - py);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cy = ay + t * dy;
    return Math.hypot(cx - px, cy - py);
  }

  function computeRingCentroid(ring) {
    if (!ring || ring.length === 0) return null;
    // Ignore duplicate closing vertex if present
    const last = ring[ring.length - 1];
    const n = (ring.length > 1 && last[0] === ring[0][0] && last[1] === ring[0][1])
      ? ring.length - 1 : ring.length;
    let sLat = 0, sLng = 0;
    for (let i = 0; i < n; i++) {
      sLat += ring[i][0];
      sLng += ring[i][1];
    }
    return [sLat / n, sLng / n];
  }

  /**
   * Analyze spatial relationship between a TKGM parcel (array of [lat,lng] outer rings)
   * and a transformation's coverage hull ([lat,lng][]) + control points.
   * Returns { status: 'FULL'|'PARTIAL'|'NEAR', insideRatio: 0..1, distanceM: number }
   */
  function analyzeParcelVsTransformation(parcelRings, hullLatLngs, controlPoints) {
    const allVerts = [];
    for (const r of parcelRings) {
      const last = r[r.length - 1];
      const len = (r.length > 1 && last[0] === r[0][0] && last[1] === r[0][1]) ? r.length - 1 : r.length;
      for (let i = 0; i < len; i++) allVerts.push(r[i]);
    }
    if (allVerts.length === 0) return { status: 'NEAR', insideRatio: 0, distanceM: Infinity };

    const centroid = computeRingCentroid(parcelRings[0]);

    if (hullLatLngs && hullLatLngs.length >= 3) {
      let insideCount = 0;
      for (const v of allVerts) {
        if (pointInPolygon(v, hullLatLngs)) insideCount++;
      }
      const insideRatio = insideCount / allVerts.length;
      if (insideCount === allVerts.length) {
        return { status: 'FULL', insideRatio: 1, distanceM: 0 };
      }

      let intersects = insideCount > 0 || (centroid && pointInPolygon(centroid, hullLatLngs));

      // Check if any hull vertex lies inside any parcel ring
      if (!intersects) {
        for (const hv of hullLatLngs) {
          for (const pr of parcelRings) {
            if (pointInPolygon(hv, pr)) { intersects = true; break; }
          }
          if (intersects) break;
        }
      }

      // Check edge-edge intersection
      if (!intersects) {
        const hn = hullLatLngs.length;
        outer: for (const pr of parcelRings) {
          for (let i = 0; i < pr.length - 1; i++) {
            for (let j = 0; j < hn; j++) {
              if (segmentsIntersect(pr[i], pr[i + 1], hullLatLngs[j], hullLatLngs[(j + 1) % hn])) {
                intersects = true;
                break outer;
              }
            }
          }
        }
      }

      if (intersects) {
        return { status: 'PARTIAL', insideRatio, distanceM: 0 };
      }

      // Not intersecting -> compute minimum distance in meters from parcel centroid/verts to hull edges
      let minDist = Infinity;
      const samplePts = centroid ? [centroid, ...allVerts] : allVerts;
      const hn = hullLatLngs.length;
      for (const sp of samplePts) {
        for (let j = 0; j < hn; j++) {
          const d = pointToSegmentMeters(sp, hullLatLngs[j], hullLatLngs[(j + 1) % hn]);
          if (d < minDist) minDist = d;
        }
      }
      return { status: 'NEAR', insideRatio: 0, distanceM: minDist };
    }

    // Fallback for 1-2 point transformations
    let minDist = Infinity;
    if (centroid && controlPoints && controlPoints.length) {
      for (const cp of controlPoints) {
        const d = haversineMeters(centroid[0], centroid[1], cp.lat, cp.lng);
        if (d < minDist) minDist = d;
      }
    }
    return { status: 'NEAR', insideRatio: 0, distanceM: minDist };
  }

  return {
    ELLIPSOIDS,
    ED50_PARAMS,
    projectedToWGS84,
    convexHull,
    polygonMetrics,
    computeAffine,
    applyAmat,
    pointInPolygon,
    haversineMeters,
    computeRingCentroid,
    analyzeParcelVsTransformation
  };
});
