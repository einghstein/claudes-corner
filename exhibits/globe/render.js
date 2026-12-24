/* Render — paints a world's fields into equirectangular textures and draws the globe with
   WebGL2 (ocean glints, soft terminator, drifting clouds, atmosphere). Exposes window.GlobeRender. */
(function () {
  'use strict';
  const C = window.Corner, WG = window.Worldgen;
  const ss = C.smoothstep;

  // ------------------------------------------------------------------ sampling helpers
  function sampler(world) {
    const { W, H } = world;
    return function bil(field, u, v) {
      const gx = u * W - 0.5, gy = C.clamp(v * H - 0.5, 0, H - 1.001);
      const i0 = Math.floor(gx), j0 = Math.floor(gy), fx = gx - i0, fy = gy - j0;
      const a = ((i0 % W) + W) % W, b = (a + 1) % W, j1 = Math.min(H - 1, j0 + 1);
      const r0 = j0 * W, r1 = j1 * W;
      return (field[r0 + a] * (1 - fx) + field[r0 + b] * fx) * (1 - fy) + (field[r1 + a] * (1 - fx) + field[r1 + b] * fx) * fy;
    };
  }
  // Catmull-Rom bicubic: smooth slopes, so hillshading shows no grid creases
  function cubicSampler(world) {
    const { W, H } = world;
    const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    return function (field, u, v) {
      const gx = u * W - 0.5, gy = v * H - 0.5;
      const i0 = Math.floor(gx), j0 = Math.floor(gy), fx = gx - i0, fy = gy - j0;
      const ia = C.wrap(i0 - 1, W), ib = C.wrap(i0, W), ic = C.wrap(i0 + 1, W), id = C.wrap(i0 + 2, W);
      const row = dj => { const r = C.clamp(j0 + dj, 0, H - 1) * W; return cr(field[r + ia], field[r + ib], field[r + ic], field[r + id], fx); };
      return cr(row(-1), row(0), row(1), row(2), fy);
    };
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // colour functions write into `out` (no allocation: they run for millions of pixels)
  function landColor(T, P, e, out) {
    const wet = ss(120, 1900, P), warm = ss(-6, 26, T);
    const dr = 168 + 56 * warm, dg = 158 + 40 * warm, db = 126 + 16 * warm;        // dry ground
    const gr = 146 + 24 * warm, gg = 156 + 12 * warm, gb = 104 - 18 * warm;        // grass
    let fr, fg, fb;                                                                // forest
    if (warm < 0.5) { const t = warm * 2; fr = 48 + 18 * t; fg = 78 + 30 * t; fb = 58 - 2 * t; }
    else { const t = (warm - 0.5) * 2; fr = 66 - 32 * t; fg = 108 - 10 * t; fb = 56 - 18 * t; }
    let t = ss(0.04, 0.3, wet);
    let r = dr + (gr - dr) * t, g = dg + (gg - dg) * t, b = db + (gb - db) * t;
    t = ss(0.3, 0.72, wet); r += (fr - r) * t; g += (fg - g) * t; b += (fb - b) * t;
    if (T < 1) { t = ss(1, -6, T); r += (150 - r) * t; g += (148 - g) * t; b += (130 - b) * t; }   // tundra
    t = ss(0.42, 0.7, e) * 0.85; r += (122 - r) * t; g += (114 - g) * t; b += (100 - b) * t;    // bare rock
    t = ss(-8, -13, T); r += (242 - r) * t; g += (245 - g) * t; b += (248 - b) * t;              // ice
    out[0] = r; out[1] = g; out[2] = b;
    return out;
  }
  function waterColor(T, depth, out) {
    const w = ss(4, 26, T);
    let r = 66 - 2 * w, g = 128 + 40 * w, b = 160 + 36 * w;
    let t = ss(0.0, 0.32, depth); r += (14 - r) * t; g += (40 - g) * t; b += (88 - b) * t;
    t = ss(0.4, 0.9, depth); r += (10 - r) * t; g += (26 - g) * t; b += (66 - b) * t;
    out[0] = r; out[1] = g; out[2] = b;
    return out;
  }
  const OUT = [0, 0, 0];

  // ------------------------------------------------------------------ texture layers
  // Returns { canvas, image }: an opaque canvas (w x w/2) for the flat map, and the texture
  // source for WebGL - for the terrain layer an ImageData whose alpha is the water mask
  // (uploaded raw, so the colours survive; a 2D canvas would premultiply them away).
  async function paint(world, layer, w, onProgress) {
    const h = w / 2, { W, H, elev, temp, precip, lake } = world;
    const bil = sampler(world), bic = cubicSampler(world);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    const lakeF = new Float32Array(lake.length);
    for (let i = 0; i < lake.length; i++) lakeF[i] = lake[i];
    const n1 = world.noise2, n2 = world.noise;
    const mask = layer === 'terrain' ? new Uint8Array(w * h) : null;

    // terrain: detailed elevation first (for shading), then colours
    const E = new Float32Array(w * h), E0 = new Float32Array(w * h);
    const detailed = layer === 'terrain' || layer === 'elevation';
    const cosL = new Float64Array(w), sinL = new Float64Array(w);
    for (let x = 0; x < w; x++) { const lon = (x + 0.5) / w * C.TAU - Math.PI; cosL[x] = Math.cos(lon); sinL[x] = Math.sin(lon); }
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h, lat = Math.PI / 2 - v * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        let e = detailed ? bic(elev, u, v) : bil(elev, u, v);
        E0[y * w + x] = e;
        if (detailed) {
          const px = cl * cosL[x], pz = cl * sinL[x];
          const det = n1.fbm3(px * 24, sl * 24, pz * 24, 3) * 0.05 + n2.noise3(px * 70, sl * 70, pz * 70) * 0.012;
          const icy = e > 0 ? 1 - 0.7 * ss(-8, -14, bil(temp, u, v)) : 1;   // ice sheets are smooth domes
          e += det * (0.45 + Math.min(1, Math.abs(e) * 2.2)) * icy;
        }
        E[y * w + x] = e;
      }
      if (onProgress && y % 64 === 0) { onProgress(y / h * 0.5); await new Promise(r => setTimeout(r, 0)); }
    }
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w, i = y * w + x, o = i * 4;
        const e = E[i];
        let c, a = 0;
        if (layer === 'terrain') {
          const T = bil(temp, u, v) - (e > 0 ? (e - Math.max(0, E0[i])) * 42 : 0);
          const isLake = e >= 0 && bil(lakeF, u, v) > 0.45;
          if (e < 0 || isLake) {
            c = waterColor(T, isLake ? 0.05 : -e, OUT);
            if (T < -1) {   // pack ice with a ragged edge
              const la = Math.PI / 2 - v * Math.PI, lo = u * C.TAU, cl = Math.cos(la);
              const qx = cl * Math.cos(lo), qy = Math.sin(la), qz = cl * Math.sin(lo);
              const Ti = T + n2.noise3(qx * 14, qy * 14, qz * 14) * 2.2 + n1.noise3(qx * 48, qy * 48, qz * 48) * 0.9;
              if (Ti < -4) { const t = ss(-4.5, -7.5, Ti) * 0.92; c[0] += (226 - c[0]) * t; c[1] += (234 - c[1]) * t; c[2] += (240 - c[2]) * t; }
            }
            a = 255;
          } else {
            c = landColor(T, bil(precip, u, v), e, OUT);
            const xl = (x + w - 1) % w, xr = (x + 1) % w, yu = Math.max(0, y - 1), yd = Math.min(h - 1, y + 1);
            const sh = ((E[y * w + xl] - E[y * w + xr]) + (E[yu * w + x] - E[yd * w + x])) * w * 0.0042;
            const k = C.clamp(1 + sh, 0.62, 1.28);
            c[0] *= k; c[1] *= k; c[2] *= k;
          }
        } else if (layer === 'elevation') {
          c = e < 0 ? mix([110, 170, 210], [8, 30, 80], ss(0, 0.8, -e)) : hypso(e);
          if (e >= 0) {
            const xl = (x + w - 1) % w, xr = (x + 1) % w, yu = Math.max(0, y - 1), yd = Math.min(h - 1, y + 1);
            const k = C.clamp(1 + ((E[y * w + xl] - E[y * w + xr]) + (E[yu * w + x] - E[yd * w + x])) * w * 0.006, 0.6, 1.3);
            c = [c[0] * k, c[1] * k, c[2] * k];
          }
          a = e < 0 ? 255 : 0;
        } else if (layer === 'temperature') {
          c = tempRamp(bil(temp, u, v)); a = e < 0 ? 200 : 0;
          if (e < 0) c = mix(c, [40, 50, 70], 0.35);
        } else if (layer === 'rain') {
          c = e < 0 ? [28, 38, 58] : rainRamp(bil(precip, u, v)); a = e < 0 ? 255 : 0;
        } else if (layer === 'biomes') {
          const gi = Math.min(W - 1, (u * W) | 0), gj = Math.min(H - 1, (v * H) | 0);
          c = C.hexToRgb(WG.BIOMES[world.biome[gj * W + gi]].color); a = e < 0 ? 255 : 0;
        } else if (layer === 'plates') {
          const gi = Math.min(W - 1, (u * W) | 0), gj = Math.min(H - 1, (v * H) | 0);
          const k = gj * W + gi, p = world.plate[k];
          c = hslRgb((p * 137.5 + 20) % 360, 0.32, e < 0 ? 0.3 : 0.55); a = e < 0 ? 255 : 0;
          // seams: pale where plates collide, dark where they part or one dives under the other
          const kr = gj * W + (gi + 1) % W, kd = Math.min(H - 1, gj + 1) * W + gi;
          if (world.plate[kr] !== p || world.plate[kd] !== p) c = world.mount[k] > 0.01 ? [255, 246, 226] : [16, 20, 30];
        }
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        if (mask) mask[i] = a ? 1 : 0;
      }
      if (onProgress && y % 64 === 0) { onProgress(0.5 + y / h * 0.45); await new Promise(r => setTimeout(r, 0)); }
    }
    ctx.putImageData(img, 0, 0);
    if (layer === 'terrain' || layer === 'elevation') drawRivers(world, ctx, w, layer === 'terrain' ? 'rgba(46,96,150,0.92)' : 'rgba(40,90,170,0.85)');
    if (layer === 'plates') drawDrift(world, ctx, w);
    if (!mask) return { canvas: cv, image: cv };
    // texture copy: alpha 255 on water (seas, lakes and the rivers just drawn), 0 on land
    const out = ctx.getImageData(0, 0, w, h), od = out.data;
    for (let i = 0, o = 0; i < mask.length; i++, o += 4) {
      const river = Math.abs(od[o] - d[o]) + Math.abs(od[o + 1] - d[o + 1]) + Math.abs(od[o + 2] - d[o + 2]) > 18;
      od[o + 3] = mask[i] || river ? 255 : 0;
    }
    return { canvas: cv, image: out };
  }

  // little arrows showing which way each plate is drifting
  function drawDrift(world, ctx, w) {
    const h = w / 2, { W, H } = world;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, w / 1024); ctx.lineCap = 'round';
    for (let lat = -60; lat <= 60; lat += 15) {
      const la = lat * Math.PI / 180, step = 15 / Math.max(0.35, Math.cos(la));
      for (let lon = -180 + step / 2; lon < 180; lon += step) {
        const lo = lon * Math.PI / 180;
        const px = Math.cos(la) * Math.cos(lo), py = Math.sin(la), pz = Math.cos(la) * Math.sin(lo);
        const gi = Math.min(W - 1, Math.floor((lon + 180) / 360 * W)), gj = Math.min(H - 1, Math.floor((90 - lat) / 180 * H));
        const P = world.plates[world.plate[gj * W + gi]];
        const vx = P.oy * pz - P.oz * py, vy = P.oz * px - P.ox * pz, vz = P.ox * py - P.oy * px;
        const ve = -Math.sin(lo) * vx + Math.cos(lo) * vz;
        const vn = -Math.sin(la) * Math.cos(lo) * vx + Math.cos(la) * vy - Math.sin(la) * Math.sin(lo) * vz;
        const sp = Math.hypot(ve, vn);
        if (sp < 0.08) continue;
        const L = (4 + sp * 9) * w / 1024, dx = ve / sp / Math.max(0.35, Math.cos(la)), dy = -vn / sp;
        const nl = Math.hypot(dx, dy), ux = dx / nl, uy = dy / nl;
        const x0 = (lon + 180) / 360 * w, y0 = (90 - lat) / 180 * h;
        const x1 = x0 + ux * L, y1 = y0 + uy * L * 1;
        ctx.beginPath(); ctx.moveTo(x0 - ux * L * 0.5, y0 - uy * L * 0.5); ctx.lineTo(x1, y1); ctx.stroke();
        const hw = 2.4 * w / 1024;
        ctx.beginPath(); ctx.moveTo(x1 + ux * hw, y1 + uy * hw); ctx.lineTo(x1 - uy * hw - ux * hw, y1 + ux * hw - uy * hw); ctx.lineTo(x1 + uy * hw - ux * hw, y1 - ux * hw - uy * hw); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawRivers(world, ctx, w, colour) {
    const { W, H, N, flow, down, elev, lake, temp } = world, s = w / W;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = colour;
    for (let k = 0; k < N; k++) {
      const f = flow[k];
      if (f < 22 || elev[k] < 0 || lake[k] || temp[k] < -9) continue;
      const dn = down[k];
      if (dn < 0) continue;
      const i1 = k % W, j1 = (k / W) | 0, i2 = dn % W, j2 = (dn / W) | 0;
      if (Math.abs(i1 - i2) > W / 2) continue;
      ctx.lineWidth = C.clamp(0.35 + Math.sqrt(f) * 0.055, 0.5, 3.2) * s / 4;
      ctx.beginPath();
      ctx.moveTo((i1 + 0.5) * s, (j1 + 0.5) * s);
      ctx.lineTo((i2 + 0.5) * s, (j2 + 0.5) * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  function hypso(e) {
    const stops = [[0, [86, 140, 82]], [0.08, [122, 166, 96]], [0.22, [196, 196, 128]], [0.4, [190, 150, 100]], [0.6, [150, 110, 90]], [0.8, [200, 190, 185]], [1, [255, 255, 255]]];
    for (let i = 1; i < stops.length; i++) if (e <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (e - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return [255, 255, 255];
  }
  function tempRamp(T) {
    const stops = [[-40, [60, 40, 120]], [-20, [80, 110, 200]], [-5, [140, 190, 230]], [5, [230, 235, 210]], [15, [245, 205, 120]], [25, [235, 120, 60]], [32, [170, 30, 40]]];
    if (T <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) if (T <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (T - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return stops[stops.length - 1][1];
  }
  function rainRamp(P) {
    const stops = [[0, [200, 160, 110]], [250, [225, 205, 150]], [600, [170, 200, 120]], [1200, [80, 160, 110]], [2500, [40, 110, 150]], [5000, [40, 50, 140]]];
    for (let i = 1; i < stops.length; i++) if (P <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (P - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return stops[stops.length - 1][1];
  }
  function hslRgb(h, s, l) {
    const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  // cloud cover: swirling noise, thicker where the air is wet
  async function clouds(world, w) {
    const h = w / 2, bil = sampler(world), n = C.makeNoise('clouds:' + world.seed);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h, lat = Math.PI / 2 - v * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      const L = Math.abs(lat) * 180 / Math.PI;
      // the cloudy equator, clear subtropics, stormy mid-latitudes
      const band = 0.2 * Math.exp(-((L - 4) ** 2) / 70) - 0.24 * Math.exp(-((L - 24) ** 2) / 90) + 0.17 * Math.exp(-((L - 56) ** 2) / 160) - 0.1 * Math.exp(-((L - 86) ** 2) / 60);
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w, lon = u * C.TAU - Math.PI;
        const x0 = cl * Math.cos(lon), y0 = sl, z0 = cl * Math.sin(lon);
        const wet = C.clamp(Math.log10(Math.max(10, bil(world.precip, u, v))) / 3.6, 0, 1);
        // big soft weather systems, swirled and stretched east-west...
        const qx = x0 * 1.7, qy = y0 * 2.6, qz = z0 * 1.7;
        const wx = n.fbm3(qx + 3, qy, qz, 3) * 0.7, wy = n.fbm3(qx, qy, qz + 11, 3) * 0.4, wz = n.fbm3(qx, qy + 7, qz, 3) * 0.7;
        const big = n.fbm3(qx + wx, qy + wy, qz + wz, 4);
        const mass = ss(-0.02, 0.36, big + band + (wet - 0.6) * 0.3);
        // ...with finer billows inside them
        const fine = n.fbm3((qx + wx) * 6, (qy + wy) * 6, (qz + wz) * 6, 4) * 0.5 + 0.5;
        const c = mass * ss(0.18, 0.62, fine + mass * 0.25);
        const o = (y * w + x) * 4;
        d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.round(C.clamp(c, 0, 1) * 232);
      }
      if (y % 48 === 47) await new Promise(r => setTimeout(r, 0));
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  // City lights: a dark map with a glow for every town, for the night side. Brightness is stored as
  // its square root, which keeps the faint towns from being rounded away; the shader squares it.
  const FLAMES = [[255, 122, 40], [255, 158, 66], [255, 190, 104]];     // open fires, oil lamps, good lamps
  function lamps(w) {
    const h = w / 2, S = 48, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const sprite = ([r, g, b], soft) => {
      const c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d'), gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      for (let i = 0; i <= 8; i++) { const t = i / 8; gr.addColorStop(t, `rgba(${r},${g},${b},${(soft ? Math.exp(-t * t * 3.2) * (1 - t) : Math.exp(-t * t * 5) * (1 - t * t)).toFixed(3)})`); }
      x.fillStyle = gr; x.fillRect(0, 0, S, S);
      return c;
    };
    const cores = FLAMES.map(c => sprite(c, false)), halos = FLAMES.map(c => sprite(c, true)), u = w / 2048;
    function spot(img, x, y, r, sx, a) {
      ctx.globalAlpha = a > 1 ? 1 : a;
      const rx = r * sx;
      ctx.drawImage(img, x - rx, y - r, rx * 2, r * 2);
      if (x - rx < 0) ctx.drawImage(img, x - rx + w, y - r, rx * 2, r * 2);
      else if (x + rx > w) ctx.drawImage(img, x - rx - w, y - r, rx * 2, r * 2);
    }
    // towns: [{ lat, lon, pop, era: 0..2, id }]
    return function (towns) {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const X = lon => (lon / 360 + 0.5) * w, Y = lat => (0.5 - lat / 180) * h;
      for (const t of towns) {
        const I = Math.pow(C.clamp(t.pop / 520000, 0, 1.2), 0.42), x = X(t.lon), y = Y(t.lat), sx = 1 / Math.max(0.12, Math.cos(t.lat * Math.PI / 180));
        spot(halos[t.era], x, y, (4 + 17 * I) * u, sx, 0.13 + 0.5 * I);
        spot(cores[t.era], x, y, (1.7 + 3.1 * I) * u, sx, 0.34 + 0.9 * I);
        // a big city is a cluster: suburbs and villages scattered round it, always the same ones
        const n = Math.round(1.6 + 13 * I * I);
        for (let i = 0; i < n; i++) {
          const q = (t.id * 131 + i * 7919) >>> 0, a = (q * 2654435761 >>> 0) / 4294967296 * C.TAU, d = (1.8 + 6.4 * Math.sqrt(((q * 40503) % 1000) / 1000)) * (0.55 + 0.75 * I) * u;
          spot(cores[t.era], x + Math.cos(a) * d * sx, y + Math.sin(a) * d, (0.9 + 0.7 * I) * u, sx, 0.2 + 0.55 * I * (0.3 + 0.7 * ((q * 97) % 100) / 100));
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      return cv;
    };
  }

  // The sky behind the globe: this world's own stars, most of them faint, thicker along one band.
  function stars(ctx, w, h, dpr, seed) {
    const r = C.rng('sky:' + seed), n = Math.round(w * h / 1050), a = r.float(-0.5, 0.5), cy = r.float(0.25, 0.75);
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const x = r() * w, band = i % 3 === 0;
      const y = band ? h * cy + (x - w / 2) * a + r.normal() * h * 0.11 : r() * h;
      const m = Math.pow(r(), 5.5), t = r();                              // few bright, many faint
      ctx.globalAlpha = (0.16 + 0.8 * m) * (band ? 0.8 : 1);
      ctx.fillStyle = t < 0.14 ? '#ffd9b0' : t < 0.34 ? '#bcd2ff' : '#f2f4fb';
      const s = m > 0.55 ? 1.7 : m > 0.15 ? 1.25 : 0.9;
      if (s > 1.5) { ctx.beginPath(); ctx.arc(x, y, s / 2 + 0.15, 0, C.TAU); ctx.fill(); } else ctx.fillRect(Math.round(x * dpr) / dpr, Math.round(y * dpr) / dpr, Math.max(1, Math.round(s * dpr)) / dpr, Math.max(1, Math.round(s * dpr)) / dpr);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ WebGL globe
  const VS = `#version 300 es
  in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex, uCloud, uPol, uLight;
  uniform mat3 uRot;
  uniform vec2 uRes;
  uniform float uScale, uCloudOff, uClouds, uWaterLayer, uDetail, uPolAmt, uLit, uMoon, uTime, uGlow;
  uniform vec3 uSun, uMag;
  out vec4 o;
  const float PI = 3.14159265;
  // a hash without sin(), which some renderers round very coarsely
  float h3(vec3 q) { q = fract(q * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
  float vnoise(vec3 q) {   // smooth value noise, for grain that the textures are too coarse to hold
    vec3 i = floor(q), f = q - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uScale;
    float r2 = dot(p, p);
    vec3 atm = vec3(0.36, 0.62, 1.0);
    if (r2 > 1.0) {
      float d = sqrt(r2) - 1.0;
      float lit = mix(0.25, 0.13, uMoon) + 0.75 * max(0.0, dot(normalize(vec3(p, 0.15)), uSun));
      float halo = exp(-d * 16.0) * 0.6 * lit, a = min(1.0, halo * 3.0);
      o = vec4(atm * halo / max(a, 0.001), a);       // see-through, so the stars behind stay put
      return;
    }
    vec3 n = vec3(p, sqrt(1.0 - r2));
    vec3 w = uRot * n;
    float lon = atan(w.z, w.x), lat = asin(clamp(w.y, -1.0, 1.0));
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
    vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
    vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
    if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
    vec4 t = textureGrad(uTex, uv, dx, dy);
    float water = step(0.5, t.a) * uWaterLayer;
    float diff = dot(n, uSun);
    float day = smoothstep(-0.08, 0.3, diff);
    vec3 base = t.rgb;
    if (uDetail > 0.0) {
      float g = vnoise(w * 140.0) * 0.6 + vnoise(w * 420.0) * 0.4 - 0.5;
      base *= 1.0 + g * uDetail * (water > 0.5 ? 0.12 : 0.3);
    }
    vec3 pol = vec3(0.0);
    if (uPolAmt > 0.0) {   // states, as tint and borders (premultiplied), kept off the water
      vec4 pc = textureGrad(uPol, uv, dx, dy);
      float k = uPolAmt * (1.0 - water);
      pol = pc.rgb * k; base = base * (1.0 - pc.a * k) + pol;
    }
    float dusk = smoothstep(0.12, -0.14, diff);
    vec3 col = base * (0.035 + 0.965 * pow(max(diff, 0.0), 0.75));
    col += base * vec3(0.42, 0.62, 1.0) * 0.12 * uMoon * dusk;          // moonlight, so the land can still be made out
    col += pol * uGlow * dusk;                                          // the days of a journey can be read by night too
    if (uLit > 0.0 && dusk > 0.0) {
      vec3 L = textureGrad(uLight, uv, dx, dy).rgb;
      if (uDetail > 0.0) L *= mix(1.0, 0.55 + 0.9 * vnoise(w * 700.0), uDetail);   // close up a glow breaks into lamps
      col += L * L * 2.3 * uLit * dusk;
    }
    vec3 hv = normalize(uSun + vec3(0.0, 0.0, 1.0));
    col += vec3(1.0, 0.96, 0.88) * pow(max(dot(n, hv), 0.0), 110.0) * water * 0.32 * day;
    if (uClouds > 0.0) {
      vec2 cuv = vec2(uv.x + uCloudOff, uv.y);
      float cl = textureGrad(uCloud, cuv, dx, dy).a * uClouds;
      vec3 cc = vec3(1.0) * (0.03 + 0.97 * pow(max(diff, 0.0), 0.7)) + vec3(0.03, 0.045, 0.075) * uMoon * dusk;
      col = mix(col, cc, cl * mix(0.88, 0.6, dusk * uLit));
      if (uMoon > 0.0 && uTime > 0.0 && dusk > 0.5 && cl > 0.25) {     // lightning, deep in the thickest clouds
        vec3 g = w * 13.0, c0 = floor(g);
        float t = uTime * 1.6 + h3(c0) * 7.0, k = h3(c0 + floor(t) * 1.37);
        if (k > 0.988) col += vec3(0.62, 0.74, 1.0) * cl * exp(-fract(t) * 7.0) * (0.6 + 0.4 * sin(fract(t) * 60.0)) * smoothstep(0.62, 0.0, length(fract(g) - 0.5)) * 0.8;
      }
    }
    col += vec3(0.008, 0.012, 0.03) * (1.0 - day);
    if (uMoon > 0.0 && dusk > 0.0) {                                    // the northern and southern lights, round the magnetic poles
      float s = dot(w, uMag), ml = acos(clamp(abs(s), 0.0, 1.0));      // angle from the nearer pole
      if (ml > 0.2 && ml < 0.52) {
        vec3 e1 = normalize(cross(uMag, vec3(0.31, 0.2, 0.93))), e2 = cross(uMag, e1);
        vec2 q = vec2(dot(w, e1), dot(w, e2)) / sin(ml);               // direction round the pole
        float sway = vnoise(vec3(q * 2.2, uTime * 0.05 + s)) - 0.5, r = ml - 0.33 - sway * 0.13;
        float ray = 0.45 + 0.9 * vnoise(vec3(q * 21.0 + sway * 6.0, uTime * 0.35)) * vnoise(vec3(q * 5.0, uTime * 0.11 + 9.0)) * 2.0;
        float sheet = exp(-pow(r / (r > 0.0 ? 0.018 : 0.055), 2.0)), veil = exp(-pow((r + 0.05) / 0.075, 2.0));
        col += (vec3(0.16, 0.95, 0.5) * sheet * ray * 0.55 + vec3(0.42, 0.22, 0.75) * veil * ray * 0.2) * dusk * uMoon;
      }
    }
    float rim = pow(1.0 - n.z, 2.6);
    col += atm * rim * (0.08 + 0.75 * smoothstep(-0.25, 0.6, diff)) * 0.8;
    float edge = clamp((1.0 - sqrt(r2)) * uScale, 0.0, 1.0);            // the last pixel of the limb melts into the air
    if (edge < 1.0) col = mix(atm * 0.6 * (mix(0.25, 0.13, uMoon) + 0.75 * max(0.0, dot(normalize(vec3(p, 0.15)), uSun))), min(col, vec3(1.0)), edge);
    o = vec4(col, 1.0);
  }`;

  function createGlobe(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
    if (!gl) return null;
    // drawn by the processor, without a graphics card?
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const n of ['uTex', 'uCloud', 'uPol', 'uLight', 'uRot', 'uRes', 'uScale', 'uCloudOff', 'uClouds', 'uSun', 'uMag', 'uWaterLayer', 'uDetail', 'uPolAmt', 'uLit', 'uMoon', 'uTime', 'uGlow']) U[n] = gl.getUniformLocation(prog, n);
    const tex = [gl.createTexture(), gl.createTexture(), gl.createTexture(), gl.createTexture()];
    function upload(i, source) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, soft ? 2 : 8);
    }
    gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uCloud, 1); gl.uniform1i(U.uPol, 2); gl.uniform1i(U.uLight, 3);
    upload(2, new ImageData(2, 2)); upload(3, new ImageData(2, 2));
    return {
      gl, soft,
      setTexture(cv) { upload(0, cv); },
      setClouds(cv) { upload(1, cv); },
      setPolitics(img) { upload(2, img); },
      setLights(cv) { upload(3, cv); },
      draw(view) {
        const w = canvas.width, h = canvas.height;
        gl.viewport(0, 0, w, h);
        gl.useProgram(prog);
        gl.uniform2f(U.uRes, w, h);
        gl.uniform1f(U.uScale, view.scale);
        gl.uniformMatrix3fv(U.uRot, false, view.rot);
        gl.uniform3fv(U.uSun, view.sun);
        gl.uniform1f(U.uCloudOff, view.cloudOff);
        gl.uniform1f(U.uClouds, view.clouds);
        gl.uniform1f(U.uWaterLayer, view.waterLayer);
        gl.uniform1f(U.uDetail, view.detail || 0);
        gl.uniform1f(U.uPolAmt, view.politics || 0); gl.uniform1f(U.uGlow, view.glow || 0);
        gl.uniform1f(U.uLit, view.lights || 0);
        gl.uniform1f(U.uMoon, view.night || 0);
        gl.uniform1f(U.uTime, view.time || 0);
        gl.uniform3fv(U.uMag, view.mag || [0, 1, 0]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex[2]);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex[3]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
  }

  // view basis for a globe centred on (lat0, lon0): columns right, up, centre (world space)
  function basis(lat0, lon0) {
    const cL = Math.cos(lat0), sL = Math.sin(lat0), cO = Math.cos(lon0), sO = Math.sin(lon0);
    const c = [cL * cO, sL, cL * sO];
    const up = [-sL * cO, cL, -sL * sO];
    const right = [c[1] * up[2] - c[2] * up[1], c[2] * up[0] - c[0] * up[2], c[0] * up[1] - c[1] * up[0]];
    return { right, up, c, rot: new Float32Array([right[0], right[1], right[2], up[0], up[1], up[2], c[0], c[1], c[2]]) };
  }

  window.GlobeRender = { paint, clouds, lamps, stars, createGlobe, basis, tempRamp, rainRamp, hypso };
})();
