/* Paintings: the page. One picture at a time: a view, a painter and a seed give a plan of
   strokes, and everything on screen is that plan up to some moment. Playing moves the moment,
   the slider sets it, and going back restores the nearest of a few saved canvases and paints
   forward again. Slow work (planning, the height map) is done a few milliseconds per frame. */
(function () {
  'use strict';
  const C = window.Corner, S = window.Scenes, P = window.Painters, F = window.Forger, G = window.Gallery, $ = id => document.getElementById(id);
  const calm = C.reducedMotion(), clamp = C.clamp, WHO = P.PAINTERS;
  const SPEEDS = { slow: 170, steady: 50, quick: 15, once: 0 }; // seconds for a whole picture
  const mem = Object.assign({ subject: 'any', who: 'any', speed: 'steady', hung: [], seen: 0, hand: '', hands: {} }, C.store.get('paintings', {}));
  if (!Array.isArray(mem.hung)) mem.hung = [];
  // the hands the forger has seen: yours as it was last, and any that a picture on the wall was painted in
  if (!mem.hands || typeof mem.hands !== 'object') mem.hands = {};
  for (const [k, m] of Object.entries(mem.hands)) if (!m || m.v !== 1 || !WHO[m.base] || !Array.isArray(m.ex) || !m.ex.length) delete mem.hands[k];
  if (!mem.hands[mem.hand]) mem.hand = '';
  if (!(mem.speed in SPEEDS)) mem.speed = 'steady';
  const save = () => C.store.set('paintings', mem);

  const st = {
    scene: null, who: '', P: null, base: '', hand: '', id: '', start: null, left: null, seed: '', style: '', box: null, back: null, stale: 0,
    plan: null, job: null, jobAt: 0, after: null,
    t: 0, n: 0, playing: false, done: false, layer: -1,
    paper: null, pc: null, k: 1, marks: [], every: 1000, old: null, oldN: 0,
    view: 0, viewTo: 0, viewHeld: false,
    relief: new G.Relief(), rjob: null, rkey: '', rshown: '', ra: 0, still: 0,
    rake: false, dark: 0, lamp: { x: 0.08, y: 0.1, tx: 0.08, ty: 0.1, auto: true },
    tip: { x: 0, y: 0, a: 0, R: 8, col: [120, 90, 60], lift: 0 },
    own: null, credit: null, dirty: true, gap: 0.016, mine: false, mjob: null, mask: null, ma: 0,
  };
  const easel = $('easel'), stage = $('stage');
  let fit = null, weave = null, weaveDpr = 0;
  const say = t => { $('live').textContent = t; };
  const make = (w, h) => { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); return [cv, cv.getContext('2d', { willReadFrequently: true })]; };

  // ------------------------------------------------------------------ hanging a new view
  const word = () => Math.random().toString(36).slice(2, 8);
  let last = {};
  // whoever paints: one of the seven, or the forger with a hand they have seen
  const forgers = {}, artist = (who, hand) => (who === 'forger' ? forgers[hand] || (forgers[hand] = F.join(mem.hands[hand])) : WHO[who]);
  const call = p => (p.forger ? 'the forger' : p.name.split(' ')[0]); // what to call them in a sentence
  function choose() {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const subject = mem.subject !== 'any' ? mem.subject : pick(Object.keys(S.SUBJECTS).filter(k => k !== last.subject && (k !== 'fields' || Math.random() < 0.5)));
    const able = [...Object.keys(WHO), ...(mem.hand ? ['forger'] : [])].filter(k => k !== last.who && !(subject === 'fields' && (k === 'dalvenna' || k === 'tolven')));
    return { subject, who: mem.who !== 'any' ? mem.who : pick(able), seed: word() };
  }
  // spec: subject and seed (or scene), who, and for a picture from the wall maybe hand (the manner the
  // forger used), own (the paths of your strokes), base (whose brushes you had), id and frame
  function show(spec) {
    last = spec;
    if (st.own) leaveHand();
    const hand = spec.who === 'forger' ? spec.hand || mem.hand : '', you = spec.who === 'you';
    st.scene = spec.scene || S.make(spec.seed, spec.subject); st.who = spec.who; st.seed = spec.seed; st.hand = hand; st.id = spec.id || '';
    st.P = you ? WHO[spec.base] : artist(spec.who, hand); st.base = spec.base || (hand ? mem.hands[hand].base : spec.who);
    st.credit = spec.own ? (you ? 'you' : 'both') : null; st.start = st.left = null;
    st.style = spec.frame || G.choose(st.scene, st.who);
    stage.classList.toggle('tall', st.scene.H > st.scene.W * 1.05);
    fit.resize();
    if (spec.own) { // your strokes first, laid again the way you laid them
      const desk = P.desk(st.scene, st.base), ground = P.craft.undercoat(desk.ref, WHO[st.base]), drawing = P.craft.sketch(desk.ref, st.scene, ground, C.rng(`painter:${st.seed}:${st.base}`));
      st.start = { base: st.base, gestures: F.relay(spec.own, desk, st.seed) }; begin({ start: st.start.gestures.flat(), drawing, ground, only: you });
    } else begin();
    label(); hungNow();
    say(you ? `Your own “${st.scene.title}”.` : `${st.P.name} starts on ${st.scene.own ? 'your picture' : '“' + st.scene.title + '”'}.`);
  }
  // plan the painting (again), showing the view meanwhile: the painter is looking at it
  function begin(opts, after) {
    st.plan = null; st.done = false; st.layer = -1; st.t = 0; st.n = 0; st.rkey = ''; st.relief.ready = false; st.rjob = null; st.ra = 0;
    clearMine();
    st.job = st.hand ? F.plan(st.scene, mem.hands[st.hand], st.seed, opts || {}) : P.plan(st.scene, st.base, st.seed, opts || {}); st.after = after || null; st.jobAt = performance.now();
    if (!after) { st.viewTo = 1; st.view = 1; st.old = null; place(); }
    setRake(false);
    st.playing = false; stages(); buttons(); mind();
  }
  function planned(plan) {
    st.plan = plan; st.every = Math.max(300, Math.ceil(plan.count / 9));
    st.viewTo = st.viewHeld ? 1 : 0;
    prime(); stages(); label();
    if (st.after) { st.after(); st.after = null; } else { st.playing = !calm; if (calm) st.t = 1; }
    if (st.wanted) { st.wanted = false; takeBrush(); }
    buttons();
  }

  // ------------------------------------------------------------------ the canvas being painted
  function place() { // work out where the picture hangs, and draw the wall and its frame
    if (!st.scene || !fit) return;
    const { w, h, dpr } = fit;
    st.box = G.layout(w, h, st.scene.W / st.scene.H, st.style);
    st.back = G.backdrop(w, h, dpr, st.box, st.style, C.theme(), st.seed);
    if (weaveDpr !== dpr) { weave = null; weaveDpr = dpr; }
    prime(true);
  }
  // a fresh canvas with its undercoat; `keep` shows the old one until the new has caught up
  function prime(keep) {
    if (keep && st.paper && st.n > 0) { st.old = st.paper; st.oldN = st.n; } else if (!keep) st.old = null;
    const w = Math.min(1500, st.box.w * fit.dpr);
    [st.paper, st.pc] = make(w, w * st.scene.H / st.scene.W); st.k = st.paper.width / st.scene.W;
    undercoat(); st.marks = []; st.n = 0; st.dirty = true; if (st.mine) { st.mask = null; st.mjob = null; }
    if (st.own) repaintOwn();
  }
  function undercoat() { st.pc.fillStyle = P.rgb(st.plan ? st.plan.ground : [196, 178, 150]); st.pc.fillRect(0, 0, st.paper.width, st.paper.height); }
  // how many strokes are finished at time t
  function upto(t) {
    const s = st.plan.strokes; if (t >= 1) return s.length;
    let a = 0, b = s.length;
    while (a < b) { const m = (a + b) >> 1; if (s[m].t1 <= t) a = m + 1; else b = m; }
    return a;
  }
  // paint towards the moment t for a few milliseconds; true once there
  function work() {
    const s = st.plan.strokes, want = upto(st.t);
    if (want < st.n) {
      let best = null; for (const m of st.marks) if (m.n <= want && (!best || m.n > best.n)) best = m;
      if (best) st.pc.drawImage(best.cv, 0, 0); else undercoat();
      st.n = best ? best.n : 0; st.dirty = true;
    }
    if (st.n === want) return true;
    const t0 = performance.now(), budget = clamp(st.gap * 480, 8, 24);
    let i = st.n;
    while (i < want) {
      P.paint(st.pc, s[i], st.k); i++;
      if (i % st.every === 0 && !st.marks.some(m => m.n === i)) { const [cv, c] = make(st.paper.width, st.paper.height); c.drawImage(st.paper, 0, 0); st.marks.push({ n: i, cv }); }
      if ((i & 7) === 0 && performance.now() - t0 > budget) break;
    }
    st.n = i; st.dirty = true;
    if (st.old && st.n >= Math.min(st.oldN, want)) st.old = null;
    return i >= want;
  }

  // ------------------------------------------------------------------ every frame
  function tick(dt) {
    if (!st.scene) return;
    st.gap += (dt - st.gap) * 0.1; // slow frames get more done in each, or a busy machine never catches up
    if (st.stale && performance.now() - st.stale > 140) { st.stale = 0; place(); }
    if (st.job) {
      const t0 = performance.now();
      for (;;) { const r = st.job.next(); if (r.done) { st.job = null; st.ready = r.value; break; } if (performance.now() - t0 > clamp(st.gap * 700, 10, 32)) break; }
    }
    // give the view a moment to be looked at before the first line goes down
    if (st.ready && (st.after || calm || performance.now() - st.jobAt > 1300)) { const p = st.ready; st.ready = null; planned(p); }

    let caught = true;
    if (st.plan && !st.own) {
      if (st.playing) { const d = SPEEDS[mem.speed]; st.t = d ? Math.min(1, st.t + dt / d) : 1; }
      caught = work();
      if (st.playing) st.dirty = true;
      if (st.t >= 1 && caught && !st.done) finished();
      progress(caught);
    }
    if (st.view !== st.viewTo) { const d = calm ? 1 : dt * 2.6; st.view = st.viewTo > st.view ? Math.min(st.viewTo, st.view + d) : Math.max(st.viewTo, st.view - d); st.dirty = true; }
    light(dt, caught);
    sort(dt, caught);
    tool(dt);
    if (st.dirty) { st.dirty = false; render(); }
  }

  // the height map, whenever the paint has been still for a moment; then the light on it
  function light(dt, caught) {
    const strokes = st.own ? st.own.all() : st.plan && st.plan.strokes, n = st.own ? strokes.length : st.n;
    const quiet = strokes && !st.playing && caught && n > 0 && !(st.own && st.own.brush), key = quiet ? `${st.seed}:${st.who}:${n}:${st.paper.width}:${st.own ? st.own.edit : 0}` : '';
    if (key !== st.rkey) {
      if (st.ra > 0) { st.ra = Math.max(0, st.ra - dt * 5); st.dirty = true; }
      if (!quiet) { st.rjob = null; st.still = 0; }
      else if ((st.still += dt) > 0.3 && (!st.rjob || st.rjob.key !== key)) { st.rjob = st.relief.compute(strokes, n, st.scene.W, st.scene.H, Math.min(900, st.paper.width)); st.rjob.key = key; }
      if (st.rjob) { const t0 = performance.now(); const ms = clamp(st.gap * 480, 8, 24); while (performance.now() - t0 < ms) if (st.rjob.next().done) { st.rkey = st.rjob.key; st.rjob = null; st.rshown = ''; break; } }
    }
    const to = st.rake ? 1 : 0;
    if (st.dark !== to) { const d = calm ? 1 : dt * 2.2; st.dark = to > st.dark ? Math.min(1, st.dark + d) : Math.max(0, st.dark - d); st.dirty = true; }
    if (st.rake) {
      const l = st.lamp;
      if (l.auto && !calm) { l.a = (l.a || 0) + dt * 0.5; l.tx = 0.5 - 0.62 * Math.cos(l.a); l.ty = 0.3 - 0.32 * Math.sin(l.a * 0.8); }
      const f = calm ? 1 : 1 - Math.exp(-dt * 9), dx = l.tx - l.x, dy = l.ty - l.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0008) { l.x += dx * f; l.y += dy * f; st.dirty = true; }
    }
    if (st.rkey && st.rkey === key && st.relief.ready) {
      const want = st.rake ? `${st.lamp.x.toFixed(3)},${st.lamp.y.toFixed(3)}` : 'still';
      if (want !== st.rshown) { st.rshown = want; if (st.rake) st.relief.lamp(st.lamp.x, st.lamp.y); else st.relief.still(); st.dirty = true; }
      if (st.ra < 1) { st.ra = calm ? 1 : Math.min(1, st.ra + dt * 1.6); st.dirty = true; }
    }
  }

  // everything that isn't yours goes grey
  function sort(dt, caught) {
    if (st.mine && !st.mask && caught && st.plan && st.n === st.plan.count) {
      if (!st.mjob) st.mjob = F.whose(st.plan, st.paper);
      const t0 = performance.now(), ms = clamp(st.gap * 480, 8, 24); while (performance.now() - t0 < ms) { const r = st.mjob.next(); if (r.done) { st.mask = r.value; st.mjob = null; const v = r.value.share * 100; hint(v < 0.5 ? `Hardly any of what you can see is still yours. ${Cap(call(st.P))} painted over the rest.` : `${v < 10 ? v.toFixed(1).replace('.0', '') : Math.round(v)}% of what you can see is yours`, 9); say($('hint').textContent); break; } }
    }
    const to = st.mine && st.mask ? 1 : 0; if (st.ma !== to) { const d = calm ? 1 : dt * 2.4; st.ma = to > st.ma ? Math.min(1, st.ma + d) : Math.max(0, st.ma - d); st.dirty = true; if (!st.ma && !st.mine) st.mask = null; }
  }
  function setMine(on) { if (st.mine === on) return; if (on) { if (st.rake) setRake(false); if (st.viewHeld) setView(false); st.playing = false; st.t = 1; } else hint(''); st.mine = on; st.mjob = null; if (on) st.mask = null; st.dirty = true; buttons(); }
  function clearMine() { st.mine = false; st.mjob = st.mask = null; st.ma = 0; }

  // the brush in the painter's hand follows the stroke being laid
  function tool(dt) {
    const tip = st.tip, b = st.box; if (!b) return;
    const kx = b.w / st.scene.W;
    if (st.own) { if (st.own.over && tip.a < 1) { tip.a = Math.min(1, tip.a + dt * 6); st.dirty = true; } else if (!st.own.over && tip.a > 0) { tip.a = Math.max(0, tip.a - dt * 6); st.dirty = true; } return; }
    const busy = st.plan && st.playing && !calm && mem.speed !== 'once' && st.n < st.plan.count;
    if (busy) {
      const s = st.plan.strokes[st.n], f = clamp((st.t - s.t0) / (s.t1 - s.t0), 0, 1), m = s.q.length / 2 - 1, i = Math.min(m, Math.round(f * m)), x = b.x + s.q[i * 2] * kx, y = b.y + s.q[i * 2 + 1] * kx;
      if (tip.a <= 0) { tip.x = x + 90; tip.y = y + 120; }
      const d = Math.hypot(x - tip.x, y - tip.y), g = 1 - Math.exp(-dt * (mem.speed === 'slow' ? 26 : 15));
      tip.x += (x - tip.x) * g; tip.y += (y - tip.y) * g; tip.lift += (Math.min(9, d * 0.12) - tip.lift) * g; tip.R += (s.R * kx - tip.R) * Math.min(1, dt * 10); tip.col = s.col; tip.a = Math.min(1, tip.a + dt * 3);
      st.dirty = true;
    } else if (tip.a > 0) { tip.x += dt * 160; tip.y += dt * 260; tip.lift += dt * 20; tip.a = Math.max(0, tip.a - dt * 2.4); st.dirty = true; }
  }

  function render() {
    const { ctx, w, h, dpr } = fit, b = st.box, kx = b.w / st.scene.W, view = st.view * st.view * (3 - 2 * st.view);
    ctx.globalAlpha = 1; ctx.drawImage(st.back, 0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(st.old || st.paper, b.x, b.y, b.w, b.h);
    // the stroke being laid right now
    ctx.translate(b.x, b.y);
    if (st.own) { if (st.own.live) P.paint(ctx, st.own.live, kx); }
    else if (st.plan && !st.old && st.n < st.plan.count && upto(st.t) === st.n) { const s = st.plan.strokes[st.n], f = clamp((st.t - s.t0) / (s.t1 - s.t0), 0, 1); if (f > 0.02) P.paint(ctx, s, kx, f); }
    ctx.translate(-b.x, -b.y);
    if (view > 0.002) { ctx.globalAlpha = view; ctx.drawImage(st.scene.canvas, b.x, b.y, b.w, b.h); ctx.globalAlpha = 1; }
    if (!weave) weave = ctx.createPattern(G.weave(dpr), 'repeat');
    ctx.globalAlpha = 1 - view * 0.9; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = weave; ctx.fillRect(Math.floor(b.x * dpr), Math.floor(b.y * dpr), Math.ceil(b.w * dpr) + 1, Math.ceil(b.h * dpr) + 1); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (st.ra > 0 && st.relief.ready) { ctx.globalAlpha = st.ra * (1 - view); ctx.drawImage(st.relief.cv, b.x, b.y, b.w, b.h); }
    else if (st.dark > 0) { ctx.globalAlpha = st.dark * 0.7; ctx.fillStyle = '#06070a'; ctx.fillRect(b.x, b.y, b.w, b.h); }
    if (st.ma > 0 && st.mask) { ctx.globalAlpha = st.ma * (1 - view); ctx.drawImage(st.mask.cv, b.x, b.y, b.w, b.h); }
    ctx.globalAlpha = 1;
    // the frame stands proud of the canvas and shades its edge
    let g = ctx.createLinearGradient(0, b.y, 0, b.y + 13); g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, 13);
    g = ctx.createLinearGradient(b.x, 0, b.x + 8, 0); g.addColorStop(0, 'rgba(0,0,0,0.26)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, 8, b.h);
    ctx.restore();
    if (st.dark > 0) { // lights out, except round the lamp
      const lx = b.x + st.lamp.x * b.w, ly = b.y + st.lamp.y * b.h, r = Math.max(b.w, b.h) * 0.62;
      ctx.save(); ctx.globalAlpha = st.dark; ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(b.x, b.y, b.w, b.h);
      g = ctx.createRadialGradient(lx, ly, 6, lx, ly, r); g.addColorStop(0, 'rgba(8,7,6,0.12)'); g.addColorStop(0.35, 'rgba(6,6,8,0.62)'); g.addColorStop(1, 'rgba(4,4,7,0.92)'); ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.globalCompositeOperation = 'lighter'; g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 46); g.addColorStop(0, 'rgba(255,236,196,0.95)'); g.addColorStop(0.14, 'rgba(255,214,140,0.55)'); g.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = g; ctx.fillRect(lx - 46, ly - 46, 92, 92);
      ctx.restore();
    }
    const tip = st.tip;
    if (tip.a > 0) { ctx.save(); ctx.globalAlpha = tip.a * (1 - view); G.tool(ctx, tip.x, tip.y, tip.R, tip.col, (st.own ? WHO[st.own.base] : st.P).knife, 0, tip.lift); ctx.restore(); }
  }

  // ------------------------------------------------------------------ the words round it
  const Cap = s => s[0].toUpperCase() + s.slice(1), num = n => n.toLocaleString('en');
  const tools = b => `${WHO[b].name}'s ${WHO[b].knife ? 'knives' : 'brushes'}`;
  const by = () => (st.own || st.credit === 'you' ? 'you' : st.credit ? `you and ${st.P.forger ? 'the forger' : st.P.name}` : st.P.forger ? 'the forger, after you' : st.P.name);
  function label() {
    const s = st.scene, p = st.P, late = s.own || st.credit || st.own || p.forger, year = late ? new Date().getFullYear() : Math.round(Math.max(1958, p.born + 19) + s.roll * (2026 - Math.max(1958, p.born + 19)));
    $('lb-title').textContent = s.own ? 'After a picture of yours' : s.title;
    $('lb-who').textContent = st.own || st.credit === 'you' ? `You, with ${tools(st.own ? st.own.base : st.base)}` : p.born && !st.credit ? `${p.name} (born ${p.born})` : Cap(by());
    $('lb-what').textContent = `${year}. Oil on canvas, ${s.size[0]} × ${s.size[1]} cm. In ${{ gilt: 'a carved gilt frame', reeded: 'a reeded gilt frame', ebony: 'an ebonised ripple frame', oak: 'a plain oak frame', float: 'a limed-ash tray frame' }[st.style]}.`;
    const noted = st.own ? st.own.notes : st.credit === 'you' ? st.start.notes || (st.start.notes = notesOn(st.start.gestures, st.base)) : p.forger ? F.notes(mem.hands[st.hand]) : null;
    $('lb-how').textContent = noted ? (st.own ? 'The forger is taking notes. ' : '') + noted.join(' ') : st.own ? 'The forger is looking over your shoulder.' : st.credit === 'you' ? 'A few strokes, and then no more.' : `${p.how} ${p.about}`;
    const mine = st.start ? st.start.gestures.reduce((n, g) => n + g.length, 0) : 0;
    $('lb-count').textContent = st.own ? '' : !st.plan ? (st.credit ? 'Looking at your strokes' : 'Looking at the view') : `${num(st.plan.count)} strokes${st.credit === 'both' ? `, ${num(mine)} of them yours` : ''}`;
    easel.setAttribute('aria-label', `${s.own ? 'Your picture' : s.title}, painted by ${by()}, in a frame on a gallery wall.`);
  }
  const notesOn = (gestures, base) => { const m = F.learn(gestures, st.scene, base); return m && F.notes(m); };
  function stages() {
    const ol = $('stages'); ol.textContent = ''; $('deck').hidden = !!st.own;
    if (!st.plan) return;
    st.plan.layers.forEach((l, i) => {
      if (!l.strokes.length) return;
      const li = document.createElement('li'), b = document.createElement('button'); li.style.flex = `${(l.t1 - l.t0).toFixed(4)} 1 0`;
      b.textContent = l.short; b.dataset.i = i; b.title = `${Cap(l.name)}: ${num(l.strokes.length)} strokes`; b.setAttribute('aria-label', `Go to ${l.name}`);
      b.onclick = () => { if (st.mine) setMine(false); st.t = l.t0 + 1e-6; st.done = false; if (!st.playing && !st.rake) st.playing = !calm; buttons(); };
      li.appendChild(b); ol.appendChild(li);
    });
  }
  function progress(caught) {
    const s = st.plan.strokes, t = caught ? st.t : st.n < s.length ? s[st.n].t0 : 1, v = Math.round(t * 1000);
    const r = $('prog'); if (+r.value !== v && (st.playing || caught) && document.activeElement !== r) r.value = v; else if (st.playing) r.value = v;
    let i = st.plan.layers.findIndex(l => l.strokes.length && t < l.t1); if (i < 0) i = st.plan.layers.length - 1;
    if (i !== st.layer) { st.layer = i; for (const b of $('stages').querySelectorAll('button')) +b.dataset.i === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); mind(); }
  }
  // what the painter has in mind with this brush
  function mind() {
    const l = st.plan && st.plan.layers[st.layer], who = Cap(call(st.P)), eyes = $('eyes'), put = t => { $('mind-p').textContent = t; };
    eyes.hidden = !!st.own || !l || l.kind !== 'paint'; kept();
    if (st.own) { put(`The brush is loaded with the colour of the view under it, as ${call(WHO[st.own.base])} sees it, and changes when you cross into something else.`); return; }
    if (!l) { put(st.credit === 'you' ? 'Your picture, stroke by stroke as you painted it.' : `${who} is looking at ${st.credit ? 'what you have done' : 'the view before starting'}.`); return; }
    const n = num(l.strokes.length), one = l.strokes.length === 1;
    put(l.kind === 'drawing' ? `First ${n} thin lines along the strongest edges, to place things. The paint will cover them.`
      : l.kind === 'yours' ? `${n} ${one ? 'stroke' : 'strokes'} of yours. ${st.credit === 'you' ? '' : `${who} will leave whatever is already right.`}`
        : l.kind === 'outline' ? `Last, ${n} dark lines round what matters. Clouds are left alone.`
          : st.P.forger ? `Now ${l.name}. ${num(l.gestures)} ${l.gestures === 1 ? 'time' : 'times'} the forger picks a stroke of yours, turns it to fit, and puts it where the canvas is wrong.`
            : `Now ${l.name}, ${n} strokes. ${l.from < 200 && !st.credit ? 'It goes everywhere, top to bottom.' : 'It only goes where the canvas is still wrong, starting from what the picture is of.'}`);
    if (l.kind === 'paint') for (const [id, src] of [['eye-seen', l.seen], ['eye-wrong', l.wrong]]) { const cv = $(id); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); }
  }
  // the card on which the forger keeps your strokes
  let cardNow = '';
  function kept() {
    const own = st.own, ex = own ? own.kept : st.P && st.P.forger ? mem.hands[st.hand].ex : null, fig = $('kept'), key = ex && ex.length ? (own ? `own ${own.edit}` : st.hand) : '';
    fig.hidden = !key; if (!key || key === cardNow) { if (!key) cardNow = ''; return; } cardNow = key;
    F.card($('card'), ex, own ? own.base : mem.hands[st.hand].base, Math.min(2, window.devicePixelRatio || 1), !!own);
  }
  const ICON = { pause: '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M4 2h3.6v14H4zM10.4 2H14v14h-3.6z"/></svg>', play: '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M4 1.8v14.4L16 9z"/></svg>', again: '<svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.8 9.4A6 6 0 1 1 13 4.7M13.4 1.6v3.6H9.8"/></svg>' };
  let iconNow = '';
  function buttons() {
    const k = st.playing ? 'pause' : st.plan && st.t >= 1 ? 'again' : 'play';
    if (k !== iconNow) { iconNow = k; $('play').innerHTML = ICON[k]; $('play').setAttribute('aria-label', { pause: 'Pause', play: 'Carry on painting', again: 'Paint it again' }[k]); }
    $('play').disabled = $('prog').disabled = !st.plan;
    $('view').setAttribute('aria-pressed', st.viewHeld); $('rake').setAttribute('aria-pressed', st.rake); $('hand').setAttribute('aria-pressed', !!st.own);
    $('hand').disabled = !st.plan && !st.own; $('rake').disabled = !st.plan && !st.own;
    $('hand').textContent = st.own ? 'Give the brush back' : 'Paint it yourself';
    const hung = st.own ? st.own.hungAt === st.own.edit : mem.hung.some(h => keyOf(h) === keyNow());
    $('hang').hidden = !!((st.own && !st.own.gestures.length) || (st.scene && st.scene.own)); $('hang').disabled = hung || !st.plan; $('hang').textContent = hung ? 'Hung' : 'Hang it';
    $('whose').hidden = st.credit !== 'both' || !!st.own; $('whose').disabled = !st.plan; $('whose').setAttribute('aria-pressed', st.mine);
    $('next').classList.toggle('primary', !st.own);
    easel.classList.toggle('busy', st.rake || !!st.own);
    keys();
  }
  // the keys that do something at the moment
  let keysNow = '';
  function keys() {
    const k = st.own ? [['Space', 'a stroke'], ['← → ↑ ↓', 'move the brush'], ['1', 'to'], [String(WHO[st.own.base].brushes.length), 'change brush'], ['Ctrl Z', 'undo'], ['Esc', 'give it back']]
      : st.rake ? [['← → ↑ ↓', 'move the light'], ['L', 'lights on']] : [['Space', 'pause'], ['← →', 'back and forward'], ['N', 'another'], ['V', 'the view'], ['L', 'the light'], ['H', 'hang it']];
    const html = k.map(([a, b]) => `${a.split(/ (?=[←→↑↓Z])/).map(q => `<kbd>${q}</kbd>`).join(' ')} ${b}`).join(', ').replace('</kbd> to, <kbd>', '</kbd> to <kbd>') + '.';
    if (html !== keysNow) $('keys').innerHTML = keysNow = html;
  }
  function hint(text, secs = 6) { const h = $('hint'); clearTimeout(hint.id); h.hidden = !text; h.textContent = text || ''; if (text) hint.id = setTimeout(() => { h.hidden = true; }, secs * 1000); }

  function finished() {
    st.done = true; st.playing = false; buttons(); if (st.told === st.plan) return; st.told = st.plan; // said once for each picture
    say(`${Cap(by())} ${st.credit ? 'have' : 'has'} finished${st.scene.own ? '' : ' “' + st.scene.title + '”'}.`);
    if (!st.scene.own) C.store.set('painting', { img: thumb(236, 0.78), title: st.scene.title, who: by() }); // the frame in the room shows the latest
  }
  // the whole picture, small, as a data URL
  function thumb(wide, q, strokes = st.plan.strokes) {
    const s = st.scene, k = wide / s.W, [cv, c] = make(wide, s.H * k); c.fillStyle = P.rgb(st.plan.ground); c.fillRect(0, 0, cv.width, cv.height);
    for (const x of strokes) if (x.R * k > 0.35) P.paint(c, x, k);
    try { return cv.toDataURL('image/jpeg', q); } catch (e) { return ''; }
  }

  // ------------------------------------------------------------------ playing and looking
  function playPause() {
    if (!st.plan || st.own) return;
    if (st.mine) setMine(false);
    if (st.playing) st.playing = false; else { if (st.t >= 1) { st.t = 0; } st.done = false; st.playing = true; if (st.rake) setRake(false); }
    buttons();
  }
  function scrub(t) { if (!st.plan || st.own) return; if (st.mine) setMine(false); st.playing = false; st.t = clamp(t, 0, 1); st.done = false; st.dirty = true; buttons(); }
  function setView(on) { st.viewHeld = on; st.viewTo = on || (!st.plan && !st.own) ? 1 : 0; if (on && st.rake) setRake(false); if (on && st.mine) setMine(false); buttons(); }
  function setRake(on) {
    if (st.rake === on) return;
    if (on && st.mine) setMine(false);
    st.rake = on; st.rshown = '';
    if (on) { st.playing = false; st.lamp.auto = true; st.lamp.a = 0; Object.assign(st.lamp, { x: -0.1, y: 0.2, tx: 0.06, ty: 0.12 }); if (st.viewHeld) setView(false); if (st.own) leaveHand(true); hint(matchMedia('(hover: none)').matches ? 'Drag to move the light' : 'Move the light with the pointer or the arrow keys'); } else hint('');
    st.dirty = true; buttons();
  }

  // ------------------------------------------------------------------ painting by hand
  function takeBrush() {
    if (!st.plan || st.own) return;
    setRake(false); if (st.viewHeld) setView(false); if (st.mine) setMine(false);
    st.playing = false;
    // go on where you were, if you have painted on this one before
    const base = st.base, p = WHO[base], had = st.left && st.left.base === base ? st.left : st.start, drawing = (st.plan.layers.find(l => l.kind === 'drawing') || { strokes: [] }).strokes;
    st.own = { base, drawing, gestures: had ? had.gestures.slice() : [], all() { return this.flat || (this.flat = this.drawing.concat(...this.gestures)); }, desk: P.desk(st.scene, base), R: p.brushes[1], brush: null, live: null, over: false, edit: 0, hungAt: -1, notes: null, kept: [], x: st.scene.W / 2, y: st.scene.H / 2 };
    $('handbar').hidden = false; sizes();
    $('finish').textContent = `Let ${call(p)} finish it`; $('likeness').textContent = '';
    prime(); stages(); watch(); mind();
    hint(had ? 'Here is what you had. Drag to paint on.' : 'Drag to paint, or tap for one stroke. The brush finds its own colour.', 8);
    say(`You have ${tools(base)}. Arrow keys move the brush, Space lays a stroke.`);
  }
  function leaveHand(quiet) { // hand it back unfinished: the painter's own picture returns
    const own = st.own; if (!own) return;
    st.left = own.gestures.length ? { base: own.base, gestures: own.gestures } : null;
    st.own = null; $('handbar').hidden = true; easel.classList.remove('busy');
    if (st.plan) { prime(); st.t = quiet ? 1 : 0; st.done = !!quiet; st.playing = !quiet && !calm; if (calm) st.t = 1; }
    hint(''); stages(); buttons(); label(); st.layer = -1;
  }
  // the painter whose brushes you have goes on from here, or the forger does, with your own strokes
  function letFinish(who) {
    const own = st.own, gestures = own.gestures, start = gestures.flat(); if (!start.length) { leaveHand(); return; }
    let hand = '';
    if (who === 'forger') { const m = F.learn(gestures, st.scene, own.base, own.desk); if (!m) return; hand = mem.hand = word(); mem.hands[hand] = m; tidy(); save(); painters(); }
    st.own = null; $('handbar').hidden = true; hint('');
    const keep = st.paper, ground = st.plan.ground;
    Object.assign(st, { who: who === 'forger' ? who : own.base, base: own.base, hand, id: word(), credit: 'both', start: { base: own.base, gestures }, left: null, old: keep, oldN: start.length + own.drawing.length }); st.P = artist(st.who, hand);
    begin({ start, drawing: own.drawing, ground }, () => { const l = st.plan.layers[1]; st.old = keep; st.oldN = l.to; st.t = l.t1; st.playing = !calm; if (calm) st.t = 1; });
    st.plan = null; label(); buttons(); hungNow(); st.viewTo = 0;
    say(`${st.P.name} is looking at what you have done.`);
  }
  // the forger looks on while you paint
  function watch() {
    const o = st.own, left = F.more(o.gestures), b = $('forge'), m = left ? null : F.learn(o.gestures, st.scene, o.base, o.desk);
    if (m && !o.notes) say('The forger has seen enough to copy you.');
    o.notes = m && F.notes(m); o.kept = F.specimens(o.gestures);
    b.disabled = left > 0; b.textContent = left ? `The forger needs ${left} more ${left === 1 ? 'stroke' : 'strokes'}` : 'Let the forger finish it';
    likeness(); label(); kept(); buttons();
  }
  function repaintOwn() { undercoat(); for (const s of st.own.all()) P.paint(st.pc, s, st.k); st.dirty = true; }
  function undo() { const o = st.own; if (!o || o.brush || !o.gestures.length) return; o.gestures.pop(); o.flat = null; o.edit++; repaintOwn(); watch(); }
  function sizes() {
    const box = $('sizes'), p = WHO[st.own.base]; box.textContent = '';
    p.brushes.forEach((R, i) => { const b = document.createElement('button'), dot = document.createElement('i'), d = clamp(R * 1.5, 5, 28); dot.style.width = d + 'px'; dot.style.height = (p.knife ? d * 0.6 : d) + 'px'; if (p.knife) dot.style.borderRadius = '2px'; b.appendChild(dot); b.setAttribute('aria-label', Cap(P.toolName(p, i))); b.title = `${Cap(P.toolName(p, i))} (${i + 1})`; b.setAttribute('aria-pressed', st.own.R === R); b.onclick = () => setSize(i); box.appendChild(b); });
  }
  function setSize(i) { const p = st.own && WHO[st.own.base]; if (!p || !p.brushes[i]) return; st.own.R = p.brushes[i]; [...$('sizes').children].forEach((b, j) => b.setAttribute('aria-pressed', i === j)); carry(); }
  // how much of the view is there: 0 for the bare undercoat, 100 for a perfect copy
  let small = null;
  function likeness() {
    const o = st.own, { W, H } = st.scene, w = 80, h = Math.round(80 * H / W); if (!o) return;
    if (!small) small = make(w, h); if (small[0].height !== h) small = make(w, h);
    small[1].imageSmoothingQuality = 'high'; small[1].drawImage(st.paper, 0, 0, w, h);
    const d = small[1].getImageData(0, 0, w, h).data, g = st.plan.ground; let a = 0, b = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, i = (Math.min(H - 1, Math.floor((y + 0.5) * H / h)) * W + Math.min(W - 1, Math.floor((x + 0.5) * W / w))) * 3, R = o.desk.ref[i], G2 = o.desk.ref[i + 1], B = o.desk.ref[i + 2]; a += Math.hypot(d[k] - R, d[k + 1] - G2, d[k + 2] - B); b += Math.hypot(g[0] - R, g[1] - G2, g[2] - B); }
    const v = Math.round(clamp(100 * (1 - Math.max(0, a - b * 0.12) / (b * 0.88)), 0, 100)), n = o.gestures.reduce((m, q) => m + q.length, 0);
    $('likeness').textContent = n ? `${num(n)} ${n === 1 ? 'stroke' : 'strokes'}, ${v}% of the view caught` : '';
  }
  // the pointer in picture coordinates
  const local = e => { const r = easel.getBoundingClientRect(), b = st.box, k = b.w / st.scene.W; return [(e.clientX - r.left - b.x) / k, (e.clientY - r.top - b.y) / k]; };
  const onCanvas = (x, y, m = 0) => x > -m && y > -m && x < st.scene.W + m && y < st.scene.H + m;
  const half = Object.assign(() => 0.5, {}), tenth = v => Math.round(v * 10) / 10;
  function carry() { const o = st.own, b = st.box, k = b.w / st.scene.W; st.tip.x = b.x + o.x * k; st.tip.y = b.y + o.y * k; st.tip.R = o.R * k; st.tip.lift = o.brush ? 0 : 7; if (!o.brush) st.tip.col = o.desk.mix(o.x, o.y, o.R, half); st.dirty = true; }
  // tenths of a unit and the same luck every time, so that a picture can be kept as nothing but the paths
  const wet = (strokes, b) => { for (const s of strokes) P.paint(st.pc, s, st.k); if (b) { st.own.live = b.live; st.tip.col = b.col; } st.dirty = true; };
  function strokeStart(x, y) { const o = st.own; o.brush = o.desk.hand(o.R, F.luck(st.seed, o.gestures.length)).start(tenth(x), tenth(y)); o.size = o.R; o.live = null; st.tip.col = o.brush.col; }
  function strokeTo(x, y) { const b = st.own.brush; wet(b.to(tenth(x), tenth(y), true), b); }
  function strokeEnd() {
    const o = st.own, b = o.brush; if (!b) return;
    wet(b.end()); o.live = o.brush = null; o.gestures.push(F.gesture(b, o.size)); o.flat = null; o.edit++; watch();
  }

  // ------------------------------------------------------------------ pointers and keys
  easel.addEventListener('pointerdown', e => {
    if (e.button || !st.box) return;
    const [x, y] = local(e);
    if (st.own) { if (!onCanvas(x, y, 6) || st.own.brush) return; e.preventDefault(); easel.setPointerCapture(e.pointerId); Object.assign(st.own, { x, y, over: true, pointer: e.pointerId }); strokeStart(x, y); carry(); hint(''); } else if (st.rake) { easel.setPointerCapture(e.pointerId); aim(x, y); }
  });
  easel.addEventListener('pointermove', e => {
    if (!st.box) return;
    if (st.own) {
      const o = st.own; if (o.brush && e.pointerId !== o.pointer) return; // one finger paints, the others wait
      const list = o.brush && e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const q of list.length ? list : [e]) { const [x, y] = local(q); if (o.brush) strokeTo(x, y); o.x = x; o.y = y; }
      o.over = onCanvas(o.x, o.y, 20) || !!o.brush; carry();
    } else if (st.rake && (e.pointerType === 'mouse' || e.buttons)) aim(...local(e));
  });
  const up = e => { if (st.own && (!st.own.brush || e.pointerId === st.own.pointer)) { strokeEnd(); carry(); if (e.pointerType !== 'mouse') st.own.over = false; } };
  easel.addEventListener('pointerup', up); easel.addEventListener('pointercancel', up);
  easel.addEventListener('pointerleave', () => { if (st.own && !st.own.brush) { st.own.over = false; st.dirty = true; } });
  easel.addEventListener('click', e => { if (st.own || st.rake || !st.box) return; const [x, y] = local(e); if (onCanvas(x, y)) playPause(); });
  function aim(x, y) { const l = st.lamp; l.auto = false; l.tx = clamp(x / st.scene.W, -0.25, 1.25); l.ty = clamp(y / st.scene.H, -0.25, 1.25); st.dirty = true; }

  document.addEventListener('keydown', e => {
    const el = e.target, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName), pressable = /^(BUTTON|A|SUMMARY)$/.test(el.tagName), k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z' && st.own) { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || (typing && el.type !== 'range')) return;
    if (k === 'Escape') { if (st.own) { e.preventDefault(); leaveHand(); } else if (st.mine) { e.preventDefault(); setMine(false); } else if (st.rake) { e.preventDefault(); setRake(false); } else if (st.viewHeld) { e.preventDefault(); setView(false); } return; }
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (arrow && !typing) {
      if (st.own) { e.preventDefault(); const o = st.own, step = e.shiftKey ? 30 : Math.max(3, o.R); o.x = clamp(o.x + arrow[0] * step, 0, st.scene.W); o.y = clamp(o.y + arrow[1] * step, 0, st.scene.H); o.over = true; carry(); } else if (st.rake) { e.preventDefault(); aim((st.lamp.tx + arrow[0] * 0.06) * st.scene.W, (st.lamp.ty + arrow[1] * 0.06) * st.scene.H); } else if (arrow[0]) { e.preventDefault(); scrub(st.t + arrow[0] * (e.shiftKey ? 0.1 : 0.02)); }
      return;
    }
    if ((k === ' ' || k === 'Enter') && !pressable) { if (st.own) { e.preventDefault(); if (!st.own.brush) { strokeStart(st.own.x, st.own.y); strokeEnd(); carry(); } } else if (k === ' ') { e.preventDefault(); playPause(); } return; }
    if (st.own && /^[1-4]$/.test(k)) { setSize(+k - 1); return; }
    const act = { n: () => $('next').click(), v: () => setView(!st.viewHeld), l: () => { if (!$('rake').disabled) setRake(!st.rake); }, h: () => { if (!$('hang').hidden && !$('hang').disabled) $('hang').click(); } }[k.toLowerCase()];
    if (act) { e.preventDefault(); act(); }
  });

  $('play').onclick = playPause;
  $('prog').oninput = e => scrub(+e.target.value / 1000);
  $('speed').value = mem.speed; $('speed').onchange = e => { mem.speed = e.target.value; save(); };
  $('next').onclick = () => { setView(false); show(choose()); };
  $('view').onclick = () => setView(!st.viewHeld);
  $('rake').onclick = () => setRake(!st.rake);
  $('hand').onclick = () => (st.own ? leaveHand() : takeBrush());
  $('undo').onclick = undo;
  $('finish').onclick = () => letFinish('painter'); $('forge').onclick = () => letFinish('forger');
  $('whose').onclick = () => setMine(!st.mine);

  // ------------------------------------------------------------------ what to paint, and by whom
  function fill(sel, any, entries, now) { sel.textContent = ''; for (const [v, t] of [['any', any], ...entries]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); } sel.value = now; if (!sel.value) sel.value = 'any'; }
  fill($('subject'), 'Anything', Object.entries(S.SUBJECTS).map(([k, v]) => [k, v.name]), mem.subject);
  $('subject').onchange = e => { mem.subject = e.target.value; save(); setView(false); show(choose()); };
  $('who').onchange = e => { // the same view by another hand
    mem.who = e.target.value; save(); if (mem.who === 'any' || (mem.who === st.who && !st.credit)) return;
    setView(false); show({ scene: st.scene, subject: st.scene.subject, seed: st.seed, who: mem.who });
  };
  const toStage = () => stage.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  const button = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; return b; };
  function person(name, text, ...buttons) { const li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p'); h.textContent = name; p.textContent = text; li.append(h, p, ...buttons); $('roster').appendChild(li); return li; }
  for (const [k, v] of Object.entries(WHO)) person(v.name, `${v.how} ${v.about}`, button(`Watch ${v.name.split(' ')[0]} paint`, () => { setView(false); show({ ...choose(), who: k }); toStage(); }));
  // the forger's place among the painters, and in the list, depends on whether they have seen you paint
  let forgerLi = null;
  function painters() {
    if (!mem.hand && mem.who === 'forger') { mem.who = 'any'; save(); }
    fill($('who'), 'Whoever is free', [...Object.entries(WHO).map(([k, v]) => [k, `${v.name}, ${v.hand}`]), ['forger', mem.hand ? 'The forger, after you' : 'The forger, once they have seen you paint']], mem.who); $('who').lastChild.disabled = !mem.hand;
    if (forgerLi) forgerLi.remove();
    const text = 'No hand of their own. They watch you paint, and every stroke they make is one of yours, turned and stretched a little.';
    forgerLi = mem.hand ? person('The forger', `${text} What they have noticed: ${F.notes(mem.hands[mem.hand]).join(' ')}`,
      button('Watch them paint like you', () => { setView(false); show({ ...choose(), who: 'forger' }); toStage(); }), button('Forget my hand', () => { mem.hand = ''; tidy(); save(); painters(); say('The forger has forgotten your hand.'); $('roster').lastChild.querySelector('button').focus(); }))
      : person('The forger', `${text} Eight strokes are enough.`, button('Paint something for them', () => { if (!st.own) { if (st.plan) takeBrush(); else st.wanted = true; } toStage(); }));
  }
  painters();

  async function useFile(file) {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const seed = word(), scene = S.fromImage(bmp, bmp.width, bmp.height, seed); bmp.close();
      setView(false); show({ scene, subject: 'yours', seed, who: mem.who !== 'any' ? mem.who : choose().who });
    } catch (e) { hint("That file couldn't be opened as a picture. Try a JPEG or PNG.", 7); say("That file couldn't be opened as a picture."); }
  }
  $('mine').onclick = () => $('file').click();
  $('file').onchange = e => { useFile(e.target.files[0]); e.target.value = ''; };
  let drags = 0;
  const has = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  stage.addEventListener('dragenter', e => { if (has(e)) { e.preventDefault(); drags++; stage.classList.add('drop'); } });
  stage.addEventListener('dragover', e => { if (has(e)) e.preventDefault(); });
  stage.addEventListener('dragleave', () => { if (--drags <= 0) { drags = 0; stage.classList.remove('drop'); } });
  stage.addEventListener('drop', e => { if (!has(e)) return; e.preventDefault(); drags = 0; stage.classList.remove('drop'); useFile(e.dataTransfer.files[0]); });

  // ------------------------------------------------------------------ your wall
  $('hang').onclick = () => {
    if (!st.plan) return;
    const o = st.own, h = { seed: st.seed, subject: st.scene.subject, who: o ? 'you' : st.who, title: st.scene.title, frame: st.style, img: thumb(150, 0.74, o ? o.all() : undefined) };
    if (st.hand && !o) h.hand = st.hand;
    if (o || st.credit) Object.assign(h, { id: o ? word() : st.id, base: o ? o.base : st.base, own: F.pack(o ? o.gestures : st.start.gestures) }); if (o) o.hungAt = o.edit;
    mem.hung.unshift(h);
    const gone = mem.hung.length > 12 ? mem.hung.pop() : null;
    tidy(); save(); wall(); buttons();
    say(`Hung “${st.scene.title}” on your wall.${gone ? ` “${gone.title}” came down to make room.` : ''}`);
  };
  // which picture is it? Your own can be hung in several states, so they carry an id
  const keyOf = h => `${h.seed}/${h.subject}/${h.who}/${h.hand || ''}/${h.id || ''}`, keyNow = () => (st.scene ? keyOf({ seed: st.seed, subject: st.scene.subject, who: st.who, hand: st.hand, id: st.id }) : '');
  const named = h => ({ you: 'you', forger: h.own ? 'you and the forger' : 'the forger, after you' }[h.who] || (h.own ? 'you and ' : '') + WHO[h.who].name);
  // hands nobody needs any more are forgotten
  function tidy() { const used = new Set([mem.hand, st.hand, ...mem.hung.map(h => h.hand)]); for (const k of Object.keys(mem.hands)) if (!used.has(k)) delete mem.hands[k]; }
  function wall() {
    const ul = $('hung'); ul.textContent = ''; $('hung-none').hidden = mem.hung.length > 0;
    for (const h of mem.hung) {
      if (!S.SUBJECTS[h.subject] || !(h.who === 'you' ? WHO[h.base] && h.own : h.who === 'forger' ? mem.hands[h.hand] : WHO[h.who])) continue;
      const li = document.createElement('li'), b = document.createElement('button'), i = document.createElement('img'), x = document.createElement('button');
      b.className = 'pic'; b.dataset.frame = h.frame || 'gilt'; i.src = h.img; i.alt = b.title = `${h.title}, ${named(h)}`; b.appendChild(i);
      b.onclick = () => { setView(false); show({ ...h }); stage.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); };
      x.className = 'down'; x.textContent = '×'; x.setAttribute('aria-label', `Take down ${h.title}`); x.title = 'Take it down';
      x.onclick = () => { mem.hung = mem.hung.filter(o => o !== h); tidy(); save(); wall(); buttons(); $('hang').focus(); };
      li.append(b, x); li.dataset.key = keyOf(h); ul.appendChild(li);
    }
    hungNow();
  }
  function hungNow() { const k = keyNow(); for (const li of $('hung').children) li.dataset.key === k ? li.firstChild.setAttribute('aria-current', 'true') : li.firstChild.removeAttribute('aria-current'); }

  // ------------------------------------------------------------------ begin
  fit = C.fitCanvas(easel, { maxDpr: 2, onResize() { if (st.box) { st.stale = performance.now(); st.dirty = true; } } });
  C.onTheme(() => place());
  wall();
  show(mem.seen ? choose() : { subject: 'night', who: 'tolven', seed: 'n2' });
  mem.seen++; save();
  C.loop(tick);
  window.paintings = { st, mem, show, scrub, setRake, setView, setMine, takeBrush, leaveHand, letFinish, aim, work, render, tick, useFile }; // for poking at from the console
})();
