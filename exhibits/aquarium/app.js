/* Aquarium — the page: the tank on screen, what clicks and taps do, the panel, the diary, keeping the tank between visits. */
(function () {
  'use strict';
  const C = window.Corner, FI = window.Fish, SH = window.Shrimp, SN = window.Snail, TK = window.Tank, CR = window.Crawl, GL = window.Glide, FM = window.Film, LI = window.Life, $ = C.$, esc = C.esc;
  const TAU = Math.PI * 2;
  const KEY = 'aquarium:tank';
  const cv = $('#tank'), stage = $('#stage');
  const scene = new TK.Scene();
  let T = null, W = 1, H = 1, dpr = 1;
  let sel = 0, selKind = -1, armed = 0, armTimer = 0, undo = null, toastTimer = 0, uiT = 0, lastLog = -1;

  // ---------------------------------------------------------------- the tank, new or remembered
  function restore() {
    const st = C.store.get(KEY, null);
    if (!st) return null;
    try {
      const t = LI.load(st);
      if (!t) return null;
      if (st.savedAt) {
        const away = (Date.now() - st.savedAt) / 1000, cu = LI.catchUp(t, away);
        if (cu && cu.days > 0.04) t.log.push({ d: t.day, text: `While you were away, ${cu.days >= 2.95 ? 'three days or more' : cu.days < 1 ? 'part of a day' : (cu.days < 1.5 ? 'a day' : `${Math.round(cu.days)} days`)} went by in the tank.`, k: -1 });
      }
      return t;
    } catch (e) { console.warn('aquarium: could not restore', e); return null; }
  }
  function save() { if (T) C.store.set(KEY, LI.save(T)); }
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const fit = C.fitCanvas(cv, { maxDpr: 1.5, onResize(w, h, d) { W = w; H = h; dpr = d; if (T) relayout(); } });
  const ctx = fit.ctx;
  function relayout() {
    const d = TK.fit(W, H);
    LI.setSize(T, d.W, d.H, d.Dz);
    scene.resize(T, W, H, dpr);
  }
  function setTank(t) {
    T = t;
    T.onNote = text => toast(text);
    sel = 0; selKind = -1; lastLog = -1;
    scene.caustic = null; scene.bubbles.length = 0; scene.pops.length = 0; scene.ripples.length = 0;
    relayout();
    renderAll();
  }

  // ---------------------------------------------------------------- drawing
  const EGG = { plant: [44, 70, 62, 0.75], glass: [48, 40, 86, 0.9], rock: [24, 90, 58, 0.95], leaf: [24, 90, 58, 0.95], wood: [24, 90, 58, 0.95], nest: [40, 60, 80, 0.9] };
  function draw() {
    const v = scene.v, items = [];
    for (const f of T.fish) items.push(f.glides ? { z: f.front, draw: g => drawSnail(g, f) } : f.crawls ? { z: f.front, draw: g => drawShrimp(g, f) } : { z: f.z, draw: g => drawFish(g, f) });
    for (const s of T.shells) items.push({ z: s.front, draw: g => (s.snail ? drawHusk : drawShell)(g, s) });
    for (const j of T.jelly) items.push({ z: j.z || -0.5, draw: g => drawJelly(g, j) });
    items.push({ z: -0.6, draw: g => FM.draw(g, T, v) });                // the green on the inside of the front glass, and what crawls there behind it
    for (const p of T.food) items.push({ z: p.z, draw: g => drawFood(g, p) });
    for (const c of T.clutches) items.push({ z: c.z, draw: g => drawEggs(g, c) });
    for (const n of T.nests) items.push({ z: n.z, draw: g => drawNest(g, n) });
    scene.draw(ctx, T, T.time, T.light, items);
    scene.drawOver(ctx, T, T.time, T.light);
    if (T.wipe) drawWipe(ctx);
    if (sel) {                                                        // a quiet ring round the chosen fish
      const f = T.fish.find(q => q.id === sel);
      if (f) {
        const m = f.glides ? GL.middle(T, f) : f.crawls ? CR.middle(f) : f, s = v.f(f.z) * v.px, r = Math.max(14, f.len * s * (f.glides ? 0.85 : f.crawls ? 0.62 : 0.75));
        ctx.strokeStyle = 'rgba(200,240,255,0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.arc(v.X(m.x, m.z), v.Y(m.y, m.z), r, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  function drawFish(g, f) {
    const sp = T.sp[f.s], v = scene.v, s = v.f(f.z) * v.px, len = f.len * s;
    if (len < 1.5) return;
    const side = Math.hypot(f.hx, f.hz) || 1e-6;
    if (f.hx > 0.06 * side) f.face = 1; else if (f.hx < -0.06 * side) f.face = -1;   // a little give, so a fish head-on doesn't flicker
    const m = LI.matureAge(sp);
    FI.draw(g, sp, {
      x: v.X(f.x, f.z), y: v.Y(f.y, f.z), len, face: f.face, turn: 1 - Math.abs(f.hx) / side, tilt: -Math.atan2(f.hy, side) * 0.9,
      phase: f.phase, beat: f.beat, male: f.male, fry: C.clamp(1 - f.age / (m * 0.6), 0, 1),
      tint: { w: scene.B.water, f: 0.06 + 0.5 * f.z / T.Dz, l: 0.84 + 0.16 * f.y / T.H },
      alpha: selKind >= 0 && f.s !== selKind ? 0.3 : 1, glow: f.id === sel, fade: f.sleep, gravid: f.gravid >= 0 ? Math.min(1, f.gravid / 5) : 0,
      lod: len < 26,
    });
  }
  const inWater = z => ({ w: scene.B.water, f: 0.05 + 0.42 * z / T.Dz, l: 0.9 });
  function drawShrimp(g, f) {
    const sp = T.sp[f.s], v = scene.v, s = v.f(f.z) * v.px, len = f.len * s, x = v.X(f.x, f.z), y = v.Y(f.y, f.z), alpha = selKind >= 0 && f.s !== selKind ? 0.3 : 1;
    if (len < 2) return;
    if (f.on === CR.SAND || f.on >= 0 && f.inset > 0.05) {              // the shade under it
      g.fillStyle = `rgba(0,0,0,${0.2 * alpha})`; g.beginPath(); g.ellipse(x - Math.cos(f.yaw) * len * 0.12, y + 1, len * (0.12 + 0.24 * Math.abs(Math.cos(f.yaw))), Math.max(1, len * 0.04), f.tilt, 0, TAU); g.fill();
    }
    SH.draw(g, sp, Object.assign(CR.pose(T, f), { x, y, len, alpha, glow: f.id === sel, tint: inWater(f.z) }));
  }
  function drawSnail(g, f) {
    const sp = T.sp[f.s], v = scene.v, s = v.f(f.z) * v.px, len = f.len * s, x = v.X(f.x, f.z), y = v.Y(f.y, f.z), alpha = selKind >= 0 && f.s !== selKind ? 0.3 : 1;
    if (len < 2) return;
    if (f.on === CR.SAND && f.down < 0.7) { g.fillStyle = `rgba(0,0,0,${0.22 * alpha * (1 - f.down)})`; g.beginPath(); g.ellipse(x - f.fw[0] * len * 0.12, y + 1, len * (0.26 + 0.2 * Math.abs(f.fw[0])), Math.max(1, len * 0.07), 0, 0, TAU); g.fill(); }
    if (f.down > 0.01) { g.save(); g.beginPath(); g.rect(x - len * 2, y - len * 3, len * 4, len * 3 + 1); g.clip(); }      // the sand hides what is in it
    SN.draw(g, sp, Object.assign(GL.pose(T, f), { who: f, x, y: y + f.down * len * 0.55, len, alpha, tint: inWater(f.z) }));
    if (f.down > 0.01) g.restore();
  }
  function drawHusk(g, s) {
    const v = scene.v, k = v.f(s.z) * v.px, fade = 1 - C.smoothstep(3.2, 4, T.day - s.t), c = Math.cos(s.a), q = Math.sin(s.a);
    if (fade > 0.02) SN.draw(g, T.sp[s.s], { x: v.X(s.x, s.z), y: v.Y(s.y, s.z) - s.len * k * 0.34, len: s.len * k, view: SN.viewOf([c, q * 0.94, -q * 0.34], [0, 0.34, 0.94]), out: 0, empty: true, alpha: fade * (selKind >= 0 && s.s !== selKind ? 0.3 : 1), tint: inWater(s.z) });
  }
  // what snails leave: a patch of clear jelly with a dot for every egg, a pink cluster above the water, or one white grain
  function drawJelly(g, j) {
    const v = scene.v, s = v.f(j.z) * v.px, x = v.X(j.x, j.z), y = v.Y(j.y, j.z), r = C.rng('jelly:' + j.seed), age = C.clamp((T.day - j.laid) / (j.hatch - j.laid), 0, 1), alpha = selKind >= 0 && j.s !== selKind ? 0.3 : 1;
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(j.kind === 'air' ? 0 : -j.a);
    if (j.kind === 'sea') { g.fillStyle = 'rgba(250,246,230,0.95)'; g.beginPath(); g.ellipse(0, 0, Math.max(1.1, 0.13 * s), Math.max(0.8, 0.09 * s), 0, 0, TAU); g.fill(); }
    else if (j.kind === 'air') { for (let i = 0; i < j.n; i++) { const a = r() * TAU, d = Math.sqrt(r()), l = r.float(0, 1); g.fillStyle = `hsl(${C.lerp(350, 14, age)},${62 - 34 * age}%,${62 + 12 * l + 10 * age}%)`; g.beginPath(); g.arc(Math.cos(a) * d * 1.35 * s, Math.sin(a) * d * 0.62 * s, Math.max(1, 0.17 * s), 0, TAU); g.fill(); } }
    else {
      g.fillStyle = 'rgba(236,206,140,0.34)'; g.strokeStyle = 'rgba(255,240,205,0.4)'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, 0.62 * s, 0.4 * s, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = `hsla(30,${30 + 30 * age}%,${70 - 48 * age}%,0.9)`; g.beginPath(); for (let i = 0; i < j.n; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / j.n), ex = Math.cos(a) * d * 0.5 * s, ey = Math.sin(a) * d * 0.3 * s, q = Math.max(0.6, (0.045 + 0.03 * age) * s); g.moveTo(ex + q, ey); g.arc(ex, ey, q, 0, TAU); } g.fill();
    }
    g.restore();
  }
  // the keeper's magnet: a pad outside, and the felt it drags along inside
  function drawWipe(g) {
    const w = T.wipe, v = scene.v, s = v.px, x = v.X(w.x, 0), y = v.Y(w.y, 0), W = LI.PAD.w * s, H = LI.PAD.h * s, r = 0.7 * s;
    g.save(); g.beginPath(); g.rect(v.X(0, 0), 0, T.W * v.px, v.ch); g.clip();
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.roundRect(x - W * 0.46, y - H * 0.44, W, H, r); g.fill();
    g.fillStyle = '#d8d2c2'; g.beginPath(); g.roundRect(x - W * 0.54, y - H * 0.52, W * 1.08, H * 1.04, r * 1.1); g.fill();
    const c = g.createLinearGradient(0, y - H / 2, 0, y + H / 2); c.addColorStop(0, '#3f6f86'); c.addColorStop(1, '#274a5c'); g.fillStyle = c; g.beginPath(); g.roundRect(x - W / 2, y - H / 2, W, H, r); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.16)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(x - W * 0.24, y - H * (0.27 - 0.16 * i), W * 0.48, H * 0.06, 2); g.fill(); }
    g.restore();
  }
  function drawShell(g, s) {
    const v = scene.v, k = v.f(s.z) * v.px, fade = 1 - C.smoothstep(0.35, 0.7, T.day - s.t);
    if (fade > 0.02) SH.draw(g, T.sp[s.s], { x: v.X(s.x, s.z), y: v.Y(s.y, s.z), len: s.len * k, yaw: s.yaw, tilt: s.tilt, curl: s.curl, male: s.male, shell: true, picking: 0, feel: s.t, alpha: fade * (selKind >= 0 && s.s !== selKind ? 0.3 : 1), tint: inWater(s.z) });
  }
  function drawFood(g, p) {
    const v = scene.v, s = v.f(p.z) * v.px, x = v.X(p.x, p.z), y = v.Y(p.y, p.z);
    if (p.kind === 'wafer') {
      const r = CR.WAFER * Math.sqrt(Math.max(0.05, p.left)) * s, h = 0.26 * s;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x, y + h * 0.4, r * 1.15, r * 0.46, 0, 0, TAU); g.fill();
      g.fillStyle = '#3c4a22'; g.beginPath(); g.ellipse(x, y + h * 0.2, r, r * 0.4, 0, 0, Math.PI); g.lineTo(x - r, y - h * 0.8); g.lineTo(x + r, y - h * 0.8); g.closePath(); g.fill();
      g.fillStyle = '#62763a'; g.beginPath(); g.ellipse(x, y - h * 0.8, r, r * 0.4, 0, 0, TAU); g.fill();
      return;
    }
    if (p.kind === 'pellet') {
      g.fillStyle = '#5a3a1e';
      g.beginPath(); g.arc(x, y, Math.max(1.2, 0.17 * s), 0, TAU); g.fill();
      return;
    }
    const r = Math.max(1.3, 0.22 * s), a = p.rot + p.t * (p.float > 0 ? 0.2 : 1.3);
    g.fillStyle = p.c < 0.45 ? '#d9772f' : p.c < 0.75 ? '#b99b52' : '#6f8f3a';
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6);
    g.lineTo(x + Math.cos(a + 2.1) * r * 0.8, y + Math.sin(a + 2.1) * r * 0.5);
    g.lineTo(x + Math.cos(a + 4.0) * r * 0.9, y + Math.sin(a + 4.0) * r * 0.6);
    g.closePath(); g.fill();
  }
  function drawEggs(g, c) {
    const v = scene.v, s = v.f(c.z) * v.px, col = EGG[c.site], r = C.rng('eggs:' + c.seed);
    const rad = Math.max(1, (c.site === 'glass' ? 0.16 : 0.11) * s);
    const n = Math.min(40, c.n), spread = c.site === 'glass' ? 2.2 : c.site === 'plant' ? 2.6 : 1.4;
    g.fillStyle = `hsla(${col[0]},${col[1]}%,${col[2]}%,${col[3]})`;
    g.beginPath();
    for (let i = 0; i < c.n0 && i < 40; i++) {
      const ex = r.normal(0, spread), ey = r.normal(0, spread * (c.site === 'plant' ? 1.2 : 0.5));
      if (i >= n) continue;
      const x = v.X(c.x + ex, c.z), y = v.Y(c.y + ey, c.z);
      g.moveTo(x + rad, y); g.arc(x, y, rad, 0, TAU);
    }
    g.fill();
  }
  function drawNest(g, n) {
    const v = scene.v, r = C.rng('nest:' + n.id), m = Math.round(40 * C.clamp(n.size, 0, 1));
    g.strokeStyle = 'rgba(240,250,255,0.55)'; g.fillStyle = 'rgba(240,250,255,0.18)'; g.lineWidth = 1;
    for (let i = 0; i < m; i++) {
      const z = C.clamp(n.z + r.normal(0, 1.6), 0.5, T.Dz - 0.5), x = n.x + r.normal(0, 2.4), s = v.f(z) * v.px, rad = r.float(0.18, 0.42) * s;
      const sx = v.X(x, z), sy = v.Y(T.H, z) + rad * 0.4;
      g.beginPath(); g.ellipse(sx, sy, rad, rad * 0.75, 0, 0, TAU); g.fill(); g.stroke();
    }
  }

  // ---------------------------------------------------------------- pointing at things
  function fishAt(x, y, touch) {
    const v = scene.v;
    let best = null, bd = 1e9;
    for (const f of T.fish) {
      const s = v.f(f.z) * v.px, len = f.len * s, sp = T.sp[f.s], m = f.glides ? GL.middle(T, f) : f.crawls ? CR.middle(f) : f, give = (touch ? 12 : 4) + (f.crawls ? 3 : 0);
      const ex = x - v.X(m.x, m.z), ey = y - v.Y(m.y, m.z);
      if (f.glides) { const q = Math.hypot(ex, ey) / (len * 0.6 + give); if (q < 1 && q + Math.max(0, f.z) / T.Dz * 0.6 < bd) { bd = q + Math.max(0, f.z) / T.Dz * 0.6; best = f; } continue; }
      const up = f.crawls ? Math.abs(Math.sin(f.tilt)) : 0, rx = len * (f.crawls ? 0.45 - 0.2 * up : 0.62) + give, ry = len * (f.crawls ? 0.2 + 0.25 * up : Math.max(0.22, sp.D * 0.6)) + give;
      const q = (ex * ex) / (rx * rx) + (ey * ey) / (ry * ry);
      if (q < 1) { const score = q + f.z / T.Dz * 0.6; if (score < bd) { bd = score; best = f; } }
    }
    return best;
  }
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.offsetX, y: e.offsetY, t: performance.now() }; });
  cv.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.offsetX - down.x, e.offsetY - down.y);
    down = null;
    if (moved > 10) return;
    click(e.offsetX, e.offsetY, e.pointerType === 'touch' || e.pointerType === 'pen');
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !T) return;
    const f = fishAt(e.offsetX, e.offsetY, false), v = scene.v;
    cv.style.cursor = f ? 'pointer' : (v.onSurface(e.offsetX, e.offsetY) || e.offsetY < v.Y(T.H, 0)) ? 'copy' : 'default';
  });
  function click(x, y, touch) {
    const v = scene.v;
    const f = fishAt(x, y, touch);
    if (f) { select(f.id); return; }
    const s = v.onSurface(x, y);
    if (s || y < v.Y(T.H, 0)) {
      const z = s ? s.z : T.Dz * 0.25, fx = s ? s.x : v.unX(x, z);
      LI.feed(T, C.clamp(fx, 2, T.W - 2), C.clamp(z, 1, T.Dz - 1));
      return;
    }
    const tx = v.unX(x, 0), ty = v.unY(y, 0);
    LI.tap(T, tx, ty);
    scene.ripples.push({ x, y, t: T.time });
  }

  // ---------------------------------------------------------------- the panel
  function select(id) {
    sel = id; armed = 0;
    renderCard();
  }
  function stamp(d) { return `Day ${Math.floor(d) + 1}`; }
  function renderAll() {
    renderTank(); renderKinds(true); renderCard(); renderDiary(true); renderClock();
  }
  function renderClock() {
    const k = TK.clockAt(T.lt), on = T.light > 0.5;
    $('#clock').textContent = `Day ${Math.floor(T.day) + 1} · ${String(k.h).padStart(2, '0')}:${String(k.m).padStart(2, '0')}`;
    const b = $('#lights');
    if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Lights off' : 'Lights on'; }
  }
  function renderTank() {
    const B = TK.BIOTOPES[T.biotope];
    $('#biotope').textContent = B.name;
    $('#blurb').textContent = `${cap(B.blurb)}. Tank “${T.seed}”, ${Math.round(LI.litres(T))} litres.`;
    const fish = T.fish.filter(f => !f.crawls), shrimp = T.fish.filter(f => f.crawls && !f.glides), snails = T.fish.filter(f => f.glides), n = fish.length, small = a => a.filter(f => f.age < LI.matureAge(T.sp[f.s])).length, young = small(fish), tiny = small(shrimp), wee = small(snails);
    const fed = T.day - T.fedAt, hunger = n ? fish.reduce((a, f) => a + f.hunger, 0) / n : 0;
    $('#stats').innerHTML = `<div><b>${n}</b><span>fish${young ? `, ${young} young` : ''}</span></div>`
      + `<div><b>${shrimp.length}</b><span>shrimp${tiny ? `, ${tiny} young` : ''}</span></div>`
      + `<div><b>${snails.length}</b><span>snail${snails.length === 1 ? '' : 's'}${wee ? `, ${wee} young` : ''}</span></div>`;
    const g = FM.cover(T); $('#glass').textContent = T.wipe ? 'Wiping the front glass.' : g < 0.06 ? 'The front glass is clean.' : g < 0.16 ? 'A little green on the front glass.' : g < 0.32 ? 'The front glass is getting green.' : 'The front glass is green.';
    $('#wipe').disabled = !!T.wipe;
    const ld = LI.bioload(T), cp = LI.capacity(T), frac = ld / cp;
    const m = $('#meter');
    m.querySelector('i').style.width = Math.min(100, frac * 100).toFixed(1) + '%';
    m.classList.toggle('full', frac > 0.95);
    $('#meter-label').textContent = `${Math.round(ld)} of ${Math.round(cp)} cm of fish`
      + (frac > 0.95 ? ': full, so few eggs survive. ' : frac > 0.7 ? ': filling up. ' : '. ')
      + (hunger > 0.6 ? 'They are hungry.' : fed < 0.25 ? 'Just fed.' : hunger > 0.4 ? 'They could eat.' : 'Well fed.');
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const portrait = (cv, sp, o) => (sp.F.glides ? SN : sp.F.crawls ? SH : FI).portrait(cv, sp, o);
  let kindSig = '';
  function renderKinds(force) {
    const counts = LI.counts(T);
    const sig = T.species.map((s, k) => s.gone ? '' : `${k}:${counts[k].adults}:${counts[k].young}:${selKind === k}`).join('|');
    if (!force && sig === kindSig) return;
    const rebuild = force || kindSig.split('|').filter(Boolean).map(x => x.split(':')[0]).join() !== sig.split('|').filter(Boolean).map(x => x.split(':')[0]).join();
    kindSig = sig;
    const ul = $('#kinds');
    if (rebuild) {
      ul.innerHTML = '';
      T.sp.forEach((sp, k) => {
        if (T.species[k].gone) return;
        const li = document.createElement('li');
        li.innerHTML = `<button class="kind" data-k="${k}" aria-pressed="false"><canvas></canvas><span class="nm"><b>${esc(sp.common)}</b><i>${esc(sp.genus + ' ' + sp.epithet)}</i></span><span class="n"></span></button>`;
        ul.append(li);
        requestAnimationFrame(() => portrait(li.querySelector('canvas'), sp, { male: !sp.F.crawls }));
      });
    }
    ul.querySelectorAll('.kind').forEach(b => {
      const k = +b.dataset.k, c = counts[k];
      b.setAttribute('aria-pressed', String(selKind === k));
      b.querySelector('.n').textContent = c.young ? `${c.adults} + ${c.young} young` : `${c.adults}`;
    });
    const full = LI.bioload(T) > LI.capacity(T) * 0.92 || T.species.filter(s => !s.gone).length >= 9;
    $('#add').disabled = full;
    $('#add').title = full ? 'The tank is full. Rehome a kind of fish to make room.' : '';
    const shrimps = T.sp.filter((s, k) => s.family === 'shrimp' && !T.species[k].gone).length, packed = shrimps > 1 || CR.crowd(T) > CR.most(T) - 6;
    $('#add-shrimp').disabled = packed; $('#add-shrimp').textContent = shrimps ? 'More shrimp' : 'Add shrimp';
    $('#add-shrimp').title = packed ? 'There are as many shrimp as the tank can feed.' : '';
    const snails = T.sp.filter((s, k) => s.family === 'snail' && !T.species[k].gone).length, plenty = snails > 2 || GL.crowd(T) > GL.most(T) - 4;
    $('#add-snail').disabled = plenty; $('#add-snail').textContent = snails ? 'More snails' : 'Add snails'; $('#add-snail').title = plenty ? 'There are as many snails as the glass can feed.' : '';
  }
  $('#kinds').addEventListener('click', e => {
    const b = e.target.closest('.kind');
    if (!b) return;
    const k = +b.dataset.k;
    selKind = selKind === k ? -1 : k;
    if (selKind >= 0) { const f = T.fish.find(q => q.id === sel); if (!f || f.s !== k) sel = 0; }
    armed = 0;
    renderKinds(); renderCard();
  });
  $('#add').addEventListener('click', () => {
    if (LI.bioload(T) > LI.capacity(T) * 0.92) { toast('The tank is full. Rehome a kind of fish to make room.'); return; }
    const k = LI.addSpecies(T);
    selKind = k; sel = 0;
    renderAll();
  });

  for (const what of ['shrimp', 'snail']) $('#add-' + what).addEventListener('click', () => { selKind = LI.addSpecies(T, what); sel = 0; renderAll(); });

  let cardSig = '', cardOf = '';
  function renderCard(force) {
    const card = $('#card');
    const f = sel ? T.fish.find(q => q.id === sel) : null;
    if (sel && !f) sel = 0;
    const k = f ? f.s : selKind;
    if (k < 0) {
      if (cardSig !== 'none' || force) {
        cardSig = cardOf = 'none';
        card.innerHTML = `<h2>Who's who</h2><p class="hint">Click a fish, a shrimp or a snail to see who it is, or a kind in the list below. Click the water's surface to drop food just there; tap anywhere else on the glass and whoever is near will dart away.</p>`;
      }
      return;
    }
    const sp = T.sp[k], c = LI.counts(T)[k];
    const what = f ? `${f.glides ? GL.sexOf(sp, f) : f.male ? 'Male' : 'Female'} · ${ageWords(f.age)} · ${f.len.toFixed(1)} cm` : `${c.adults} adult${c.adults === 1 ? '' : 's'}${c.young ? `, ${c.young} young` : ''}${c.eggs ? `, ${c.eggs} eggs` : ''}`;
    const n = c.adults + c.young, eggs = f && f.crawls && f.gravid >= 0 ? f.clutch : 0, who = [k, f ? f.id : 0, armed, selKind].join('|');
    const sig = [who, what, n, eggs, f ? LI.describe(T, f) : '', f ? LI.hungerWord(f.hunger) : '', f && f.crawls ? `${f.saddle > 0.5} ${f.soft > 0.35}` : ''].join('|');
    if (sig === cardSig && !force) return;
    const fresh = cardOf.split('|').slice(0, 2).join() !== who.split('|').slice(0, 2).join(), same = who === cardOf && !force;
    cardSig = sig; cardOf = who;
    const stats = f
      ? `<div><b>${esc(LI.describe(T, f))}</b><span>doing</span></div><div><b>${LI.hungerWord(f.hunger)}</b><span>hunger</span></div>${eggs ? `<div><b>${eggs}</b><span>eggs with her</span></div>` : `<div><b>${n}</b><span>of its kind</span></div>`}`
      : `<div><b>${c.adults}</b><span>adults</span></div><div><b>${c.young}</b><span>young</span></div><div><b>${c.eggs}</b><span>eggs</span></div>`;
    const rehome = armed === k + 1 ? `Really rehome all ${n}?` : `Rehome the ${esc(LI.plural(sp, 2).toLowerCase())}`;
    if (same) {                                                       // the same card with other numbers: its buttons stay, for whoever is about to press one
      card.querySelector('.sub').textContent = what; card.querySelector('.stats').innerHTML = stats; card.querySelector('[data-act=rehome]').textContent = rehome;
    } else card.innerHTML = `<canvas class="portrait"></canvas><div class="latin">${esc(sp.genus)} ${esc(sp.epithet)}</div><h2>${esc(sp.common)}</h2><p class="sub">${esc(what)}</p>`
      + `<div class="stats">${stats}</div><ul class="traits">${LI.facts(T, k).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
      + `<div class="actions">${f ? `<button data-act="kind" aria-pressed="${selKind === k}">Show its kind</button>` : ''}<button data-act="rehome">${rehome}</button>${f || selKind >= 0 ? '<button data-act="close">Done</button>' : ''}</div>`;
    const pc = card.querySelector('.portrait');
    portrait(pc, sp, sp.F.glides ? { out: f ? f.out : 1, feel: T.time } : sp.F.crawls ? (f ? CR.pose(T, f) : { male: false }) : { male: f ? f.male : true, phase: fresh ? 0.6 : (T.time * 3) % TAU });
  }
  function ageWords(d) {
    if (d < 1) return 'hatched today';
    const n = Math.floor(d);
    return `${n} day${n === 1 ? '' : 's'} old`;
  }
  $('#card').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const f = sel ? T.fish.find(q => q.id === sel) : null, k = f ? f.s : selKind;
    if (b.dataset.act === 'close') { sel = 0; selKind = -1; armed = 0; renderKinds(); renderCard(); return; }
    if (b.dataset.act === 'kind') { selKind = selKind === k ? -1 : k; renderKinds(); renderCard(true); return; }
    if (b.dataset.act === 'rehome') {
      if (armed !== k + 1) {
        armed = k + 1; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = 0; renderCard(true); }, 4000);
        renderCard(true); return;
      }
      armed = 0; LI.rehome(T, k); sel = 0; selKind = -1;
      renderAll();
    }
  });

  function renderDiary(force) {
    if (!force && T.log.length === lastLog && T.log.length < 60) return;
    lastLog = T.log.length;
    const items = T.log.slice(-30).reverse();
    $('#diary').innerHTML = items.map(e => `<li><span class="d">${stamp(e.d)}</span><span>${esc(e.text)}</span></li>`).join('');
  }
  function toast(text, action) {
    const el = $('#toast');
    el.hidden = false;
    el.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
    if (action) el.querySelector('button').addEventListener('click', () => { action.run(); el.hidden = true; });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, action ? 12000 : 5000);
  }

  // ---------------------------------------------------------------- buttons and keys
  $('#feed').addEventListener('click', () => LI.feed(T));
  $('#wipe').addEventListener('click', () => { LI.wipe(T); renderTank(); });
  $('#lights').addEventListener('click', () => { LI.toggleLights(T); renderClock(); });
  $('#newtank').addEventListener('submit', e => {
    e.preventDefault();
    const word = $('#seedword').value.trim().toLowerCase() || C.seedWord(C.rng());
    const bio = $('#newbiotope').value || null;
    undo = LI.save(T);
    const t = LI.create(word, bio);
    setTank(t);
    save();
    $('#seedword').value = '';
    toast(`A new tank: ${TK.BIOTOPES[t.biotope].name.toLowerCase()} “${word}”.`, { label: 'Undo', run: () => { const old = LI.load(undo); if (old) { setTank(old); save(); } } });
  });
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    if (e.key === 'Escape' && (sel || selKind >= 0)) { e.preventDefault(); sel = 0; selKind = -1; renderKinds(); renderCard(); }
    else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey) LI.feed(T);
    else if ((e.key === 'l' || e.key === 'L') && !e.metaKey && !e.ctrlKey) { LI.toggleLights(T); renderClock(); }
  });

  // ---------------------------------------------------------------- go
  setTank(restore() || LI.create(C.seedWord(C.rng())));
  C.loop(dt => {
    if (document.hidden) return;
    const n = dt > 0.034 ? 2 : 1;
    for (let i = 0; i < n; i++) LI.step(T, dt / n);
    scene.stepBubbles(T, dt, T.time);
    try { draw(); }
    catch (e) {                                                       // never leave the canvas half-clipped for the next frame
      console.error(e);
      cv.width = cv.width; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    uiT -= dt;
    if (uiT <= 0) {
      uiT = 0.5;
      renderClock(); renderTank(); renderKinds(); renderCard(); renderDiary();
    }
  });

  window.aquarium = {
    get T() { return T; }, scene, select, feed: (x, z) => LI.feed(T, x, z), tap: (x, y) => LI.tap(T, x, y), click, save,
    newTank: (w, b) => { setTank(LI.create(w, b)); save(); }, step(s) { for (let i = 0; i < s * 30; i++) LI.step(T, 1 / 30); },
    showKind(k) { selKind = k; renderKinds(); renderCard(true); },
  };
})();
