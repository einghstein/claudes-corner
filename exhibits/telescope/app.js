/* Telescope — the page: the sky (a galaxy you can zoom into, star by star) and, when you
   visit a star, its planets going round on their real orbits. */
(function () {
  'use strict';
  const C = window.Corner, $ = C.$, G = window.Galaxy;
  const reduced = C.reducedMotion();
  const words = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const esc = C.esc;

  // ---------------------------------------------------------------- state
  let gal = null, light = null, building = 0;
  let mode = 'sky';
  const view = { x: 0, y: 0, s: 1 };            // sky: centre (kpc), px per kpc
  const sv = { x: 0, y: 0, s: 1, z: 1 };        // system: centre (squeezed AU), px per unit, zoom over the fit
  let star = null, sys = null, sel = null, picked = null, hover = null, skyBefore = null;
  let years = 0, moonClock = 0, paused = false;
  let squeeze = C.store.get('telescope:squeeze', true) !== false, pw = squeeze ? 0.5 : 1;
  const RATES = [1 / 365.25, 3 / 365.25, 10 / 365.25, 30 / 365.25, 0.25, 1, 4, 16, 64];
  let ri = 3;
  let flight = null, flash = null;
  let drawn = [], placed = [], sunR = 0;
  let W = 1, H = 1, backdrop = null;

  const cv = $('#sky');
  const fit = C.fitCanvas(cv, { onResize(w, h) { W = w; H = h; backdrop = null; } });
  const ctx = fit.ctx;

  const fitScale = () => Math.min(W, H) / (2 * 16 * 1.1);
  const maxS = () => 150 / (G.T0 / (1 << (G.LEVELS - 1)));
  const levelF = () => Math.log2(view.s * G.T0 / 30);       // the faintest level on screen, fractional
  const sysFit = () => {
    let far = Math.max(sys.snow * 1.12, sys.hzOut * 1.3);
    for (const p of sys.planets) far = Math.max(far, p.a * (1 + p.e) * 1.06);
    if (sys.belt) far = Math.max(far, sys.belt.a * 1.12);
    return sysCentre()[2] / Math.pow(far, pw);
  };
  // on a phone the card covers the lower half, so the system sits in the upper part
  const sysCentre = () => (W < 700 ? [W / 2, H * 0.31, Math.min(W * 0.46, H * 0.26)] : [W / 2, H / 2, Math.min(W, H) * 0.45]);
  const cur = () => (mode === 'sky' ? view : sv);
  const limits = () => (mode === 'sky' ? [fitScale() * 0.6, maxS()] : [sysFit() * 0.35, sysFit() * 400]);

  function veil(on, msg, frac) {
    $('#veil').classList.toggle('hidden', !on);
    if (msg) $('#veil-msg').textContent = msg;
    if (frac != null) $('#veil-bar').style.width = Math.round(frac * 100) + '%';
  }
  function savePlace() {
    C.store.set('telescope:place', mode === 'system' && star ? { key: star.key, s: view.s, p: sel ? sel.letter : null } : { view: { x: view.x, y: view.y, s: view.s } });
  }

  // ---------------------------------------------------------------- building a galaxy
  async function build(seed, place) {
    const my = ++building;
    seed = String(seed || '').trim().slice(0, 40) || C.seedWord();
    $('#seed').value = seed;
    C.store.set('telescope:seed', seed);
    veil(true, 'Gathering starlight…', 0);
    await new Promise(r => setTimeout(r, 20));
    gal = G.make(seed);
    light = null; mode = 'sky'; star = sys = sel = picked = hover = null; flight = null;
    $('#timectl').hidden = true;
    $('#stage').classList.remove('sys');
    view.x = 0; view.y = 0; view.s = fitScale();
    backdrop = null;
    crumbs(); card();
    const l = await G.paint(gal, W < 700 ? 768 : 1024, f => { if (my === building) veil(true, null, f); });
    if (my !== building) return;
    light = l;
    veil(false);
    if (place && place.key) {
      const s = G.starByKey(gal, place.key);
      if (s) {
        view.x = s.x; view.y = s.y; view.s = C.clamp(place.s || view.s, fitScale() * 0.6, maxS());
        enter(s, true);
        const p = place.p && sys.planets.find(q => q.letter === place.p);
        if (p) select(p);
        return;
      }
    }
    if (place && place.view) { view.x = place.view.x; view.y = place.view.y; view.s = C.clamp(place.view.s, fitScale() * 0.6, maxS()); }
    savePlace(); crumbs(); card();
  }

  function makeBackdrop() {
    backdrop = document.createElement('canvas');
    backdrop.width = Math.max(1, Math.round(W * fit.dpr)); backdrop.height = Math.max(1, Math.round(H * fit.dpr));
    const b = backdrop.getContext('2d');
    b.scale(fit.dpr, fit.dpr);
    b.fillStyle = '#03050a'; b.fillRect(0, 0, W, H);
    const r = C.rng('backdrop:' + (gal ? gal.seed : ''));
    for (let i = 0; i < W * H / 1800; i++) {
      b.fillStyle = `rgba(200, 212, 236, ${r.float(0.04, 0.22)})`;
      b.fillRect(r.float(0, W), r.float(0, H), 1, 1);
    }
    // other galaxies, far away
    for (let i = 0; i < 16; i++) {
      const x = r.float(0, W), y = r.float(0, H), rr = r.float(2, 7);
      b.save(); b.translate(x, y); b.rotate(r.float(0, Math.PI)); b.scale(1, r.float(0.25, 1));
      const g = b.createRadialGradient(0, 0, 0, 0, 0, rr * 2);
      g.addColorStop(0, r() < 0.5 ? 'rgba(255, 228, 192, 0.42)' : 'rgba(198, 214, 255, 0.4)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      b.fillStyle = g; b.beginPath(); b.arc(0, 0, rr * 2, 0, C.TAU); b.fill();
      b.restore();
    }
  }
  const sprites = new Map();
  function sprite(col) {
    const k = col.join(',');
    let s = sprites.get(k);
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.1, `rgba(${k},0.95)`);
    gr.addColorStop(0.32, `rgba(${k},0.26)`);
    gr.addColorStop(1, `rgba(${k},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    sprites.set(k, s);
    return s;
  }
  const CSS = {};
  for (const k in G.CLASS) CSS[k] = rgb(G.CLASS[k].col);

  // ---------------------------------------------------------------- the sky
  function drawSky() {
    ctx.globalCompositeOperation = 'source-over';
    if (!backdrop) makeBackdrop();
    ctx.drawImage(backdrop, 0, 0, W, H);
    drawn = [];
    if (!gal) return;
    const S = view.s, ox = W / 2 - view.x * S, oy = H / 2 - view.y * S, lv = levelF();
    ctx.globalCompositeOperation = 'lighter';
    if (light) {
      const E = light.E;
      ctx.globalAlpha = 1 - 0.55 * C.smoothstep(3, 8, lv);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(light.canvas, ox - E * S, oy - E * S, 2 * E * S, 2 * E * S);
      ctx.globalAlpha = 1;
    }
    const gx0 = view.x - W / 2 / S, gx1 = view.x + W / 2 / S, gy0 = view.y - H / 2 / S, gy1 = view.y + H / 2 / S;
    const Lmax = Math.min(G.LEVELS - 1, Math.floor(lv) + 1);
    for (let L = 0; L <= Lmax; L++) {
      const a = C.clamp(lv - L + 1, 0, 1);
      if (a <= 0) continue;
      const T = G.T0 / (1 << L), rel = lv - L;
      const tx0 = Math.floor(gx0 / T), tx1 = Math.floor(gx1 / T), ty0 = Math.floor(gy0 / T), ty1 = Math.floor(gy1 / T);
      if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 4000) continue;
      const rad = C.clamp(0.55 + 0.4 * rel, 0.5, 3.1), alpha = C.clamp(0.3 + 0.2 * rel, 0.25, 1) * a;
      for (let tx = tx0; tx <= tx1; tx++) {
        for (let ty = ty0; ty <= ty1; ty++) {
          for (const s of G.tile(gal, L, tx, ty)) {
            const x = ox + s.x * S, y = oy + s.y * S;
            if (x < -24 || y < -24 || x > W + 24 || y > H + 24) continue;
            const k = 0.75 + 0.5 * s.j, r = rad * k;
            if (rel > 2.3) {
              const sz = r * 7.5;
              ctx.globalAlpha = Math.min(1, alpha * 0.85);
              ctx.drawImage(sprite(G.CLASS[s.kind].col), x - sz / 2, y - sz / 2, sz, sz);
            }
            ctx.globalAlpha = alpha;
            ctx.fillStyle = CSS[s.kind];
            if (r < 1.15) ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
            else { ctx.beginPath(); ctx.arc(x, y, r, 0, C.TAU); ctx.fill(); }
            drawn.push({ s, x, y, r, rel });
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // names for the brightest stars once you're close enough to tell them apart
    if (lv > 3.3) {
      const cand = drawn.filter(d => d.rel > 3.3).sort((a, b) => b.rel - a.rel || b.s.j - a.s.j).slice(0, 36);
      const boxes = [];
      ctx.font = '600 12px Recursive, ui-sans-serif, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      let n = 0;
      for (const d of cand) {
        if (n >= 9) break;
        const name = G.details(gal, d.s).name.name, w = ctx.measureText(name).width;
        const bx = d.x + d.r + 7, by = d.y - 8;
        if (bx + w > W - 4 || by < 2 || by > H - 18) continue;
        if (boxes.some(b => bx < b[2] && bx + w > b[0] && by < b[3] && by + 16 > b[1])) continue;
        boxes.push([bx - 2, by, bx + w + 2, by + 16]);
        ctx.fillStyle = 'rgba(214, 224, 238, 0.72)';
        ctx.fillText(name, bx, d.y);
        n++;
      }
    }
    for (const s of [picked, hover && hover.kind === 'star' ? hover.obj : null]) {
      if (!s) continue;
      const x = ox + s.x * S, y = oy + s.y * S;
      ctx.strokeStyle = 'rgba(143, 214, 196, 0.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, C.TAU); ctx.stroke();
    }
  }
  function pickStar(px, py) {
    let best = null, bd = 1e9;
    for (const d of drawn) {
      const dd = Math.hypot(d.x - px, d.y - py) - d.r * 2 - d.rel * 1.2;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best && bd < 14 ? best.s : null;
  }

  // ---------------------------------------------------------------- a star's planets
  const LOOK = {
    ocean: [48, 108, 190], ice: [214, 228, 242], desert: [212, 168, 108], barren: [148, 140, 132],
    lava: [72, 34, 26], icegiant: [118, 198, 224], hot: [150, 72, 48],
  };
  function planetColor(p) {
    if (p.look === 'gas') { const h = 22 + p.hue * 26; return `hsl(${h}, 48%, 64%)`; }
    return rgb(LOOK[p.look] || LOOK.barren);
  }
  const planetRadius = p => C.clamp(2.6 + 2.3 * Math.sqrt(p.radius), 3.2, 12.5);
  function blobs(p) {
    if (p._blobs) return p._blobs;
    const r = C.rng('blobs:' + p.seed);
    p._blobs = [];
    const n = p.look === 'ocean' ? Math.round(2 + (1 - p.water) * 6) : 0;
    for (let k = 0; k < n; k++) p._blobs.push([r.float(-0.7, 0.7), r.float(-0.7, 0.7), r.float(0.18, 0.42)]);
    return p._blobs;
  }
  function drawPlanet(p, x, y, r, sx, sy) {
    const dx = sx - x, dy = sy - y, dl = Math.hypot(dx, dy) || 1, lx = dx / dl, ly = dy / dl;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, C.TAU); ctx.clip();
    ctx.fillStyle = planetColor(p);
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (p.look === 'gas' || p.look === 'hot') {
      const h = p.look === 'hot' ? 12 : 22 + p.hue * 26;
      for (let k = 0; k < p.bands; k++) {
        ctx.fillStyle = `hsla(${h + (k % 2 ? 8 : -6)}, 40%, ${k % 2 ? 50 : 74}%, 0.55)`;
        ctx.fillRect(x - r, y - r + (2 * r * (k + 0.3)) / p.bands, 2 * r, (2 * r * 0.42) / p.bands);
      }
    } else if (p.look === 'ocean') {
      for (const [bx, by, br] of blobs(p)) { ctx.fillStyle = 'rgba(96, 148, 92, 0.95)'; ctx.beginPath(); ctx.arc(x + bx * r, y + by * r, br * r, 0, C.TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(x - r, y - r, 2 * r, r * 0.22); ctx.fillRect(x - r, y + r * 0.8, 2 * r, r * 0.22);
    } else if (p.look === 'lava') {
      ctx.strokeStyle = 'rgba(255, 128, 48, 0.9)'; ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.2); ctx.lineTo(x, y + r * 0.1); ctx.lineTo(x + r * 0.5, y - r * 0.4); ctx.moveTo(x - r * 0.2, y + r * 0.6); ctx.lineTo(x + r * 0.3, y + r * 0.3); ctx.stroke();
    }
    const g = ctx.createRadialGradient(x + lx * r * 0.55, y + ly * r * 0.55, r * 0.1, x + lx * r * 0.3, y + ly * r * 0.3, r * 1.7);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
    if (p.rings) {
      ctx.strokeStyle = 'rgba(226, 212, 182, 0.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.95, r * 0.55, -0.42, 0, C.TAU); ctx.stroke();
    }
    for (let k = 0; k < Math.min(p.moons, 5); k++) {
      const ang = moonClock * (1.7 / (k + 1)) + k * 2.3 + p.hue * 6, mr = r + 4 + k * 3.3;
      ctx.fillStyle = 'rgba(206, 206, 212, 0.85)';
      ctx.fillRect(x + Math.cos(ang) * mr - 0.9, y + Math.sin(ang) * mr * 0.8 - 0.9, 1.8, 1.8);
    }
  }
  // Distances are squeezed by default (drawn at the square root of the true distance), so the
  // inner planets aren't lost in the star's glare. "True distances" eases the power back to 1.
  function toward(dt) {
    const goal = squeeze ? 0.5 : 1;
    if (pw !== goal) pw = reduced ? goal : goal > pw ? Math.min(goal, pw + dt * 0.9) : Math.max(goal, pw - dt * 0.9);
  }
  const sq = r => Math.pow(r, pw);
  function orbitPath(p, ox, oy, S) {
    const c = Math.cos(p.w), s = Math.sin(p.w), b = Math.sqrt(1 - p.e * p.e);
    ctx.beginPath();
    for (let k = 0; k <= 96; k++) {
      const E = k / 96 * C.TAU, x0 = p.a * (Math.cos(E) - p.e), y0 = p.a * b * Math.sin(E);
      const x = x0 * c - y0 * s, y = x0 * s + y0 * c, r = Math.hypot(x, y), f = sq(r) / r * S;
      if (k) ctx.lineTo(ox + x * f, oy + y * f); else ctx.moveTo(ox + x * f, oy + y * f);
    }
  }
  function drawSystem() {
    ctx.globalCompositeOperation = 'source-over';
    if (!backdrop) makeBackdrop();
    ctx.drawImage(backdrop, 0, 0, W, H);
    sv.s = sysFit() * sv.z;
    const [cx, cy] = sysCentre(), st = sys.star, S = sv.s, ox = cx - sv.x * S, oy = cy - sv.y * S;
    ctx.font = '600 12px Recursive, ui-sans-serif, system-ui, sans-serif';
    // where water can stay liquid
    const zi = sq(sys.hzIn) * S, zo = sq(sys.hzOut) * S;
    ctx.fillStyle = 'rgba(110, 220, 186, 0.08)';
    ctx.beginPath(); ctx.arc(ox, oy, zo, 0, C.TAU); ctx.arc(ox, oy, zi, 0, C.TAU, true); ctx.fill('evenodd');
    const sn = sq(sys.snow) * S;
    ctx.strokeStyle = 'rgba(190, 220, 255, 0.24)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(ox, oy, sn, 0, C.TAU); ctx.stroke(); ctx.setLineDash([]);
    if (sys.belt) {
      const b = sys.belt;
      ctx.fillStyle = 'rgb(204, 194, 176)';
      for (const [a, ph, k] of b.rocks) {
        const ang = ph + C.TAU * years / (b.period * Math.pow(a / b.a, 1.5)), rr = sq(a) * S;
        ctx.globalAlpha = 0.2 + 0.45 * k;
        ctx.fillRect(ox + Math.cos(ang) * rr - 0.7, oy + Math.sin(ang) * rr - 0.7, 1.4, 1.4);
      }
      ctx.globalAlpha = 1;
    }
    for (const p of sys.planets) {
      ctx.strokeStyle = p === sel ? 'rgba(143, 214, 196, 0.75)' : 'rgba(210, 222, 242, 0.17)';
      ctx.lineWidth = p === sel ? 1.6 : 1;
      orbitPath(p, ox, oy, S); ctx.stroke();
    }
    // the star: at its true size when distances are true, a modest disc when they're squeezed
    const inner = sys.planets.length ? sq(sys.planets[0].a * (1 - sys.planets[0].e)) * S : 1e9;
    const small = Math.min(C.clamp(7 * Math.pow(st.R, 0.25), 6, 15), inner * 0.45);
    const tru = Math.max(7, st.R * 0.00465 * S);
    sunR = Math.max(3, C.lerp(small, tru, C.clamp((pw - 0.5) * 2, 0, 1)));
    ctx.globalCompositeOperation = 'lighter';
    const gl = Math.min(sunR * 6, Math.max(W, H));
    ctx.drawImage(sprite(st.col), ox - gl, oy - gl, 2 * gl, 2 * gl);
    ctx.globalCompositeOperation = 'source-over';
    const sg = ctx.createRadialGradient(ox - sunR * 0.25, oy - sunR * 0.25, sunR * 0.05, ox, oy, sunR);
    sg.addColorStop(0, '#fffefa'); sg.addColorStop(0.75, rgb(st.col.map(v => Math.round(v + (255 - v) * 0.45)))); sg.addColorStop(1, rgb(st.col));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(ox, oy, sunR, 0, C.TAU); ctx.fill();
    placed = [];
    for (const p of sys.planets) {
      const [px, py] = G.position(p, years), d = Math.hypot(px, py), f = sq(d) / d * S;
      const x = ox + px * f, y = oy + py * f, r = planetRadius(p);
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) { placed.push({ p, x, y, r, off: true }); continue; }
      drawPlanet(p, x, y, r, ox, oy);
      placed.push({ p, x, y, r });
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const boxes = [[ox - sunR, oy - sunR, ox + sunR, oy + sunR]];
    const hit = (x0, y0, x1, y1) => boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
    for (const q of placed) if (!q.off) boxes.push([q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r]);
    const order = placed.filter(q => !q.off).sort((a, b) => (b.p === sel) - (a.p === sel) || (b.p.habitable - a.p.habitable));
    for (const q of order) {
      const name = G.planetName(q.p).name, w = ctx.measureText(name).width;
      let bx = q.x - w / 2, by = q.y + q.r + 5;
      if (hit(bx, by, bx + w, by + 14)) by = q.y - q.r - 19;
      if (q.p !== sel && hit(bx, by, bx + w, by + 14)) continue;
      boxes.push([bx, by, bx + w, by + 14]);
      ctx.fillStyle = q.p === sel ? '#8fd6c4' : q.p.habitable ? 'rgba(190, 236, 222, 0.9)' : 'rgba(222, 230, 242, 0.75)';
      ctx.fillText(name, q.x, by);
    }
    for (const q of placed) {
      if (q.off || !(q.p === sel || (hover && hover.obj === q.p))) continue;
      ctx.strokeStyle = q.p === sel ? '#8fd6c4' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 5, 0, C.TAU); ctx.stroke();
    }
    // name the rings, wherever along them there's room
    const ringLabel = (text, rad, col) => {
      const w = ctx.measureText(text).width;
      for (const ang of [-Math.PI / 2, Math.PI / 2, -2.4, -0.75, 2.4, 0.75]) {
        const x = ox + Math.cos(ang) * rad, y = oy + Math.sin(ang) * rad - 7;
        if (x - w / 2 < 4 || x + w / 2 > W - 4 || y < 4 || y > H - 18 || hit(x - w / 2, y, x + w / 2, y + 14)) continue;
        boxes.push([x - w / 2, y, x + w / 2, y + 14]);
        ctx.fillStyle = col; ctx.fillText(text, x, y);
        return;
      }
    };
    if (zo - zi > 14) ringLabel('liquid water', (zi + zo) / 2, 'rgba(143, 214, 196, 0.6)');
    if (sn > 60) ringLabel('snow line', sn, 'rgba(190, 220, 255, 0.5)');
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(160, 172, 190, 0.6)';
    ctx.fillText(pw < 0.97 ? 'distances squeezed · planet sizes not to scale' : 'true distances · planet sizes not to scale', 14, 70);
  }
  function pickPlanet(px, py) {
    let best = null, bd = 1e9;
    for (const q of placed) {
      if (q.off) continue;
      const d = Math.hypot(q.x - px, q.y - py) - q.r;
      if (d < bd) { bd = d; best = q; }
    }
    return best && bd < 12 ? best.p : null;
  }
  function onSun(px, py) {
    const [cx, cy] = sysCentre(), ox = cx - sv.x * sv.s, oy = cy - sv.y * sv.s;
    return Math.hypot(px - ox, py - oy) < sunR + 10;
  }

  // ---------------------------------------------------------------- moving between sky and star
  function ease(e) { return e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2; }
  function flyTo(to, dur, then) {
    const from = { x: view.x, y: view.y, s: view.s };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const mid = Math.min(from.s, to.s, Math.max(fitScale(), Math.min(W, H) * 0.9 / Math.max(dist, 1e-6)));
    flight = { from, to, mid, t0: performance.now(), dur: reduced ? 1 : dur, then };
  }
  function stepFlight(now) {
    if (!flight) return;
    const f = flight, e = C.clamp((now - f.t0) / f.dur, 0, 1), k = ease(e);
    view.x = f.from.x + (f.to.x - f.from.x) * k;
    view.y = f.from.y + (f.to.y - f.from.y) * k;
    const a = Math.log(f.from.s), m = Math.log(f.mid), b = Math.log(f.to.s);
    view.s = Math.exp((1 - k) * (1 - k) * a + 2 * (1 - k) * k * m + k * k * b);
    if (e >= 1) { flight = null; if (f.then) f.then(); }
  }
  function go(s, then) {
    if (mode === 'system') leave(true);
    picked = null; hover = null;
    const deep = Math.min(maxS(), Math.max(view.s * 3, 30 * (1 << (s.L + 4)) / G.T0));
    flyTo({ x: s.x, y: s.y, s: deep }, 1500, () => { enter(s); if (then) then(); });
  }
  function enter(s, quiet) {
    star = s; sys = G.system(gal, s); sel = null; hover = null; picked = null;
    skyBefore = { x: s.x, y: s.y, s: view.s };
    mode = 'system';
    sv.x = 0; sv.y = 0; sv.z = 1; sv.s = sysFit();
    years = 0;
    const p1 = sys.planets.length ? sys.planets[0].period : 1;
    ri = 0;
    while (ri < RATES.length - 1 && RATES[ri + 1] <= p1 / 7) ri++;
    paused = false; showRate();
    $('#timectl').hidden = false;
    $('#stage').classList.add('sys');
    if (!quiet && !reduced) flash = { t0: performance.now(), col: sys.star.col };
    hideHint();
    savePlace(); crumbs(); card();
  }
  function leave(instant) {
    if (mode !== 'system') return;
    mode = 'sky';
    $('#timectl').hidden = true;
    $('#stage').classList.remove('sys');
    sel = null; hover = null;
    const back = skyBefore || { x: star.x, y: star.y, s: view.s };
    view.x = back.x; view.y = back.y; view.s = back.s;
    picked = star;
    star = sys = null;
    if (!instant) flyTo({ x: back.x, y: back.y, s: Math.max(fitScale(), back.s / 6) }, 900);
    savePlace(); crumbs(); card();
  }
  function select(p) { sel = p; card(); savePlace(); }

  function findWater() {
    if (!gal || !light) return;
    const r = C.rng('seek:' + gal.seed + ':' + Math.random());
    for (let k = 0; k < 3000; k++) {
      const ang = r.float(0, C.TAU), rr = Math.sqrt(r()) * gal.R * 0.85;
      const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr, L = r.int(4, 8), T = G.T0 / (1 << L);
      for (const s of G.tile(gal, L, Math.floor(x / T), Math.floor(y / T))) {
        const p = G.system(gal, s).planets.find(q => q.habitable);
        if (p) { go(s, () => select(p)); return; }
      }
    }
  }

  // the Globe can show any rocky world from here: same seed, so the same name
  function openOnGlobe(p) {
    C.store.set('globe:seed', p.seed);
    C.store.set('globe:settings', G.globeSettings(p));
    C.store.set('globe:visit', { seed: p.seed, star: sys.star.name.name, nth: sys.planets.indexOf(p) + 1, galaxy: gal.name.name });
    if (C.embedded && window.parent !== window) window.parent.postMessage({ type: 'corner-open', id: 'globe' }, '*');
    else location.href = '../globe/index.html';
  }

  // ---------------------------------------------------------------- words
  function crumbs() {
    const el = $('#crumbs');
    if (!gal) { el.innerHTML = ''; return; }
    let h = `<button id="c-gal" ${mode === 'sky' ? 'disabled' : ''}>${esc(gal.name.name)}</button>`;
    if (mode === 'system') h += `<span>›</span><button id="c-star" ${sel ? '' : 'disabled'}>${esc(sys.star.name.name)}</button>`;
    if (mode === 'system' && sel) h += `<span>›</span><button disabled>${esc(G.planetName(sel).name)}</button>`;
    el.innerHTML = h;
    const g = $('#c-gal'); if (g) g.addEventListener('click', () => leave());
    const s = $('#c-star'); if (s) s.addEventListener('click', () => select(null));
  }
  const gloss = n => (n.gloss ? `“${esc(n.gloss)}” in its own tongue` : 'what its name meant is forgotten');
  const num = (x, d) => (x >= 100 ? C.fmt(Math.round(x)) : x.toFixed(d == null ? (x < 1 ? 2 : 1) : d));
  function galaxyCard() {
    const n = gal.name;
    return `<h3>${esc(n.name)}</h3><p class="gloss">${gloss(n)}</p>
      <p>A ${gal.bar ? 'barred ' : ''}spiral galaxy with ${words(gal.arms)} arms and tens of millions of stars. Zoom in and fainter stars appear; click any star to visit it.</p>`;
  }
  function starCard(s, inSky) {
    const st = G.details(gal, s), sy = G.system(gal, s), n = sy.planets.length;
    const wet = sy.planets.filter(p => p.habitable).length;
    return `<h3><i style="color:${rgb(st.col)}"></i>${esc(st.name.name)}</h3><p class="gloss">${gloss(st.name)}</p>
      <p>${cap(st.word)}, with ${words(n)} planet${n === 1 ? '' : 's'}${wet ? `, ${wet === 1 ? 'one' : words(wet)} with open water` : ''}.</p>
      <dl><dt>Surface</dt><dd>${C.fmt(st.T)} K</dd><dt>Mass</dt><dd>${num(st.M)} × the Sun</dd><dt>Light</dt><dd>${num(st.L, st.L < 0.1 ? 3 : undefined)} × the Sun</dd>
      ${n ? `<dt>Liquid water</dt><dd>${num(sy.hzIn)} to ${num(sy.hzOut)} AU out</dd>` : ''}</dl>
      ${inSky ? `<div class="row"><button class="primary" id="visit">Visit ${esc(st.name.name)}</button></div>` : ''}`;
  }
  function describe(p) {
    const big = p.mass > 3 ? 'a large ' : p.mass < 0.3 ? 'a small ' : 'a ';
    switch (p.look) {
      case 'ocean': return `${cap(big)}world with open water: seas cover about ${Math.round(p.water * 100)}% of it, and it lies where water can stay liquid.`;
      case 'ice': return p.type === 'dwarf' ? 'An icy dwarf world, far out in the cold.' : `${cap(big)}frozen world. Its water is locked in ice.`;
      case 'desert': return p.tsurf > 373 ? `${cap(big)}scorched world, too hot for any water to stay.` : `${cap(big)}hot, dry world${p.water > 0.12 ? ' with a few shallow seas' : ''}.`;
      case 'barren': return p.type === 'dwarf' ? 'A small rocky dwarf.' : `${cap(big)}world too small to hold much air: bare rock and craters.`;
      case 'lava': return 'So close to its star that its surface is molten.';
      case 'gas': return `A gas giant${p.rings ? ' with rings' : ''}, ${num(p.mass / 318)} times the mass of Jupiter.`;
      case 'icegiant': return `An ice giant, like Uranus or Neptune${p.rings ? ', with faint rings' : ''}.`;
      case 'hot': return 'A hot Jupiter: a gas giant closer to its star than Mercury is to the Sun.';
      default: return '';
    }
  }
  function planetCard(p) {
    const n = G.planetName(p), days = p.period * 365.25;
    const year = days < 700 ? `${num(days, 0)} days` : `${num(p.period)} years`;
    return `<h3><i style="color:${planetColor(p)}"></i>${esc(n.name)}</h3><p class="gloss">${gloss(n)} · ${esc(sys.star.name.name)} ${p.letter}</p>
      <p>${describe(p)}</p>
      <dl><dt>Orbit</dt><dd>${num(p.a)} AU${p.e > 0.12 ? ', quite stretched' : ''}</dd><dt>A year</dt><dd>${year}</dd>
      <dt>Surface</dt><dd>${p.type === 'gas' || p.type === 'icegiant' || p.type === 'hot' ? 'cloud tops ' : ''}about ${Math.round(p.tsurf - 273)} °C</dd>
      <dt>Mass</dt><dd>${num(p.mass)} × Earth</dd><dt>Moons</dt><dd>${p.moons ? words(p.moons) : 'none'}</dd></dl>
      ${p.visitable ? `<div class="row"><button class="primary" id="toglobe">Open it on the Globe</button></div>` : ''}`;
  }
  let lastCard = '';
  function card() {
    if (!gal) return;
    let h;
    if (mode === 'sky') {
      const s = (hover && hover.kind === 'star' && hover.obj) || picked;
      h = s ? starCard(s, true) : galaxyCard();
    } else {
      const p = sel || (hover && hover.kind === 'planet' ? hover.obj : null);
      h = p ? planetCard(p) : starCard(star, false);
    }
    if (h === lastCard) return;
    lastCard = h;
    $('#card').innerHTML = h;
    $('#card').classList.toggle('brief', mode === 'sky' && !((hover && hover.kind === 'star') || picked));
    const v = $('#visit'); if (v) v.addEventListener('click', () => { const s = (hover && hover.obj) || picked; if (s) go(s); });
    const g = $('#toglobe'); if (g) g.addEventListener('click', () => { const p = sel || (hover && hover.obj); if (p) openOnGlobe(p); });
    crumbs();
  }
  function showRate() {
    const r = RATES[ri], d = Math.round(r * 365.25);
    $('#t-rate').textContent = '1 s = ' + (r < 1 ? `${d} day${d === 1 ? '' : 's'}` : `${r} year${r === 1 ? '' : 's'}`);
    $('#t-play').textContent = paused ? '▶' : '❚❚';
    $('#t-play').setAttribute('aria-label', paused ? 'Play' : 'Pause');
    $('#t-true').setAttribute('aria-pressed', String(!squeeze));
  }

  // ---------------------------------------------------------------- input
  const pointers = new Map();
  let drag = null, pinch = null;
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function zoomAt(px, py, f) {
    const v = cur(), [lo, hi] = limits(), ns = C.clamp(v.s * f, lo, hi);
    const [cx, cy] = mode === 'sky' ? [W / 2, H / 2] : sysCentre();
    const wx = v.x + (px - cx) / v.s, wy = v.y + (py - cy) / v.s;
    v.s = ns; v.x = wx - (px - cx) / ns; v.y = wy - (py - cy) / ns;
    if (mode === 'sky') clampSky(); else sv.z = sv.s / sysFit();
  }
  function clampSky() {
    const lim = 16 * 1.3;
    view.x = C.clamp(view.x, -lim, lim); view.y = C.clamp(view.y, -lim, lim);
  }
  let hintGone = false;
  const hideHint = () => { if (!hintGone) { hintGone = true; $('#hint').classList.add('gone'); } };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (flight) return;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), last: 1 }; drag = null;
    } else if (pointers.size === 1) {
      const [x, y] = local(e), v = cur();
      drag = { x, y, vx: v.x, vy: v.y, moved: false, touch: e.pointerType !== 'mouse' };
    }
  });
  cv.addEventListener('pointermove', e => {
    const p = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (flight) return;
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), ratio = d / pinch.d;
      zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ratio / pinch.last);
      pinch.last = ratio; hideHint();
      return;
    }
    if (drag) {
      const dx = p[0] - drag.x, dy = p[1] - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; cv.classList.add('dragging'); hideHint(); }
      if (drag.moved) {
        const v = cur();
        v.x = drag.vx - dx / v.s; v.y = drag.vy - dy / v.s;
        if (mode === 'sky') clampSky();
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      let h = null;
      if (mode === 'sky') { const s = pickStar(p[0], p[1]); if (s) h = { kind: 'star', obj: s }; }
      else { const q = pickPlanet(p[0], p[1]); if (q) h = { kind: 'planet', obj: q }; }
      if ((h && h.obj) !== (hover && hover.obj)) { hover = h; card(); }
      cv.style.cursor = h ? 'pointer' : '';
    }
  });
  function up(e) {
    pointers.delete(e.pointerId);
    cv.classList.remove('dragging');
    if (pinch) { if (pointers.size < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved || e.type !== 'pointerup' || flight) { if (mode === 'sky') savePlace(); return; }
    const [x, y] = local(e);
    if (mode === 'sky') {
      const s = pickStar(x, y);
      if (!s) { picked = null; card(); return; }
      if (d.touch && picked !== s) { picked = s; card(); return; }
      go(s);
    } else {
      const p = pickPlanet(x, y);
      if (p) select(p);
      else if (onSun(x, y) || sel) select(null);
    }
  }
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && hover) { hover = null; card(); } });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (flight) return;
    const [x, y] = local(e);
    zoomAt(x, y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016)));
    hideHint();
  }, { passive: false });
  cv.addEventListener('dblclick', e => { const [x, y] = local(e); zoomAt(x, y, 2.5); });

  const zc = () => (mode === 'sky' ? [W / 2, H / 2] : sysCentre());
  $('#z-in').addEventListener('click', () => zoomAt(...zc(), 2));
  $('#z-out').addEventListener('click', () => zoomAt(...zc(), 0.5));
  $('#t-slow').addEventListener('click', () => { ri = Math.max(0, ri - 1); showRate(); });
  $('#t-fast').addEventListener('click', () => { ri = Math.min(RATES.length - 1, ri + 1); showRate(); });
  $('#t-play').addEventListener('click', () => { paused = !paused; showRate(); });
  $('#t-true').addEventListener('click', () => {
    squeeze = !squeeze; C.store.set('telescope:squeeze', squeeze);
    sv.x = 0; sv.y = 0; sv.z = 1;
    showRate();
  });
  $('#findwater').addEventListener('click', findWater);
  $('#newgal').addEventListener('click', () => build(C.seedWord()));
  $('#seedform').addEventListener('submit', e => { e.preventDefault(); build($('#seed').value); });
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    const k = e.key;
    if (k === 'Escape' && mode === 'system') { e.preventDefault(); if (sel) select(null); else leave(); }
    else if (k === '+' || k === '=') zoomAt(...zc(), 1.6);
    else if (k === '-' || k === '_') zoomAt(...zc(), 1 / 1.6);
    else if (k === ' ' && mode === 'system' && document.activeElement === document.body) { e.preventDefault(); paused = !paused; showRate(); }
    else if (k.startsWith('Arrow')) {
      const v = cur(), d = 80 / v.s;
      if (k === 'ArrowLeft') v.x -= d; else if (k === 'ArrowRight') v.x += d; else if (k === 'ArrowUp') v.y -= d; else v.y += d;
      if (mode === 'sky') clampSky();
    }
  });

  // ---------------------------------------------------------------- frames
  C.loop(dt => {
    const now = performance.now();
    stepFlight(now);
    if (mode === 'system' && !paused) { years += dt * RATES[ri]; moonClock += dt; }
    if (mode === 'system') toward(dt);
    if (mode === 'sky') drawSky(); else if (sys) drawSystem();
    if (flash) {
      const e = (now - flash.t0) / 700;
      if (e >= 1) flash = null;
      else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(${flash.col[0]},${flash.col[1]},${flash.col[2]},${0.5 * (1 - e) * (1 - e)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
  });

  setTimeout(() => $('#hint').classList.add('gone'), 9000);
  build(C.store.get('telescope:seed', null) || C.seedWord(), C.store.get('telescope:place', null));
  window.telescope = { get gal() { return gal; }, get sys() { return sys; }, get mode() { return mode; }, view, sv, go, enter, leave, select, findWater, build, draw: () => (mode === 'sky' ? drawSky() : drawSystem()) };
})();
