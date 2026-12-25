/* Puzzle box: the workbench, where you lay out a box of your own. The solver looks at it after every change.
   app.js opens it, plays what is on it and keeps the finished boxes. Exposes window.Bench. */
(function () {
  'use strict';
  const C = window.Corner, B = window.Box, D = window.BoxDraw, K = window.BoxCode, S = window.BoxSound, T = window.Trinkets;
  const $ = s => document.querySelector(s), MOST = K.MOST, esc = C.esc;
  const NAMES = D.GLASS.map(g => g.name), WAYS = ['up', 'right', 'down', 'left'];
  const TOOLS = [['wall', 'Wall'], ['pillar', 'Pillar'], ['felt', 'Felt'], ['block', 'Block'], ['marble', 'Marble'], ['hole', 'Hole'], ['pin', 'Pin'], ['out', 'Take out']];
  const LISTS = { marble: 'marbles', hole: 'holes', pin: 'pins' }, COLOURED = k => k in LISTS;
  const TIPS = {
    wall: 'Click between two squares to put up a wall or take it down. Drag to draw a longer one.',
    pillar: 'Nothing gets past a pillar.', felt: 'Felt stops whatever rolls onto it.', block: 'A block slides like a marble but never drops into a hole.',
    marble: 'Every marble needs a hole of its own colour.', hole: 'A marble that drops into a hole of another colour jams the box.',
    pin: 'A pin stands in the way until every hole of its colour is filled.', out: 'Click whatever should go. Right-clicking does that with any tool.',
  };
  const TOUCH = !!window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (TOUCH) { TIPS.wall = TIPS.wall.replace('Click', 'Tap'); TIPS.out = 'Tap whatever should go.'; }
  const QUICK = 60000, LONG = 400000;                                    // how many positions to follow in one go, and at most
  let atOnce = 20000;                                                    // as many as this computer follows between two frames
  const ARROW = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13l6-6 6 6" transform="rotate(${d * 90} 10 10)"/></svg>`;
  const num = n => n.toLocaleString('en-US'), many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  const cv = $('#bench-board'), map = $('#b-map'), space = B.newSpace(), look0 = C.rng('bench marbles'), mats = Array.from({ length: MOST.marbles }, () => D.newMatrix(look0));
  let host = null, active = false, fit = null, W = 1, H = 1, dpr = 1, G = null, still = null, dirty = true, topH = 0;
  let spec = null, meta = { id: null, name: '', note: '', thing: null }, offer = [], past = [], future = [];
  let tool = 'wall', colour = 0, L = null, a = null, slow = null, work = null, dots = null;
  let hover = null, hand = null, cursor = 0, keys = false, peek = -1, mark = null;

  // ---------------------------------------------------------------- what is in the box
  function at(s, c) {
    if (s.solid[c]) return { kind: 'pillar' };
    if (s.felt[c]) return { kind: 'felt' };
    if (s.blocks.includes(c)) return { kind: 'block' };
    for (const kind in LISTS) { const q = s[LISTS[kind]].find(q => q[0] === c); if (q) return { kind, k: q[1] }; }
    return null;
  }
  function clear(s, c) {
    s.solid[c] = s.felt[c] = 0; s.blocks = s.blocks.filter(q => q !== c);
    for (const l of Object.values(LISTS)) s[l] = s[l].filter(q => q[0] !== c);
    return s;
  }
  function put(s, c, t) {
    clear(s, c);
    if (t.kind === 'pillar') s.solid[c] = 1; else if (t.kind === 'felt') s.felt[c] = 1; else if (t.kind === 'block') s.blocks.push(c); else s[LISTS[t.kind]].push([c, t.k]);
    return s;
  }
  const same = (a, b) => a && b && a.kind === b.kind && a.k === b.k;
  const called = t => (COLOURED(t.kind) ? `${NAMES[t.k]} ${t.kind}` : t.kind === 'felt' ? 'patch of felt' : t.kind);
  // why another one of these can't go in, or nothing
  function noRoom(s, kind) {
    const most = { marble: MOST.marbles, hole: MOST.holes, pin: MOST.pins, block: MOST.blocks }[kind];
    if (!most || (kind === 'block' ? s.blocks : s[LISTS[kind]]).length < most) return '';
    return `${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][most]} ${kind}s is the most a box can take.`;
  }
  // walls: { axis: 'E' or 'S', c } is the right or the lower side of square c
  const sideOf = e => (e.axis === 'E' ? 'wallE' : 'wallS'), hasWall = (s, e) => !!s[sideOf(e)][e.c];
  function allWalls(s) { const out = []; for (let c = 0; c < s.w * s.h; c++) { if (c % s.w < s.w - 1) out.push({ axis: 'E', c }); if (c < s.w * (s.h - 1)) out.push({ axis: 'S', c }); } return out; }

  function resized(s, w, h) {
    const t = B.blankSpec(w, h), move = c => { const x = c % s.w, y = (c / s.w) | 0; return x < w && y < h ? y * w + x : -1; };
    for (let c = 0; c < s.w * s.h; c++) { const q = move(c); if (q < 0) continue; const has = at(s, c); if (has) put(t, q, has); if (c % s.w < w - 1) t.wallE[q] = s.wallE[c]; if (((c / s.w) | 0) < h - 1) t.wallS[q] = s.wallS[c]; }
    return t;
  }

  // ---------------------------------------------------------------- changing it
  const text = s => B.encode(s);
  function change(next, quiet) {
    if (text(next) === text(spec)) return;
    past.push(spec); if (past.length > 300) past.shift();
    future = []; spec = next; if (!quiet) mark = null; look();
  }
  function undo() { if (!past.length || hand) return; future.push(spec); spec = past.pop(); mark = null; look(); }
  function redo() { if (!future.length || hand) return; past.push(spec); spec = future.pop(); mark = null; look(); }
  const knock = kind => S.knock({ marble: 'piece', hole: 'felt', felt: 'felt', block: 'block', pin: 'pin' }[kind] || 'wall', 0.35);

  // ---------------------------------------------------------------- asking the solver
  function missing(s) {
    if (!s.marbles.length) return 'Put in a marble, and a hole of its colour.';
    for (let k = 0; k < 4; k++) {
      const m = s.marbles.filter(q => q[1] === k).length, h = s.holes.filter(q => q[1] === k).length;
      if (m > h) return m === 1 ? `The ${NAMES[k]} marble has no hole to drop into.` : h ? `There are ${m} ${NAMES[k]} marbles and only ${h} ${NAMES[k]} hole${h === 1 ? '' : 's'}.` : `The ${NAMES[k]} marbles have no holes to drop into.`;
    }
    return '';
  }
  function look() {
    L = B.build(spec); still = null; peek = -1; slow = null; work = null; dirty = true;
    const t0 = performance.now();
    a = missing(spec) ? null : B.analyse(L, atOnce, { map: true, ws: space });
    if (a && a.states > 4000) atOnce = Math.round(C.clamp(atOnce / 2 + a.states / Math.max(1, performance.now() - t0) * 8, 5000, QUICK));
    if (a && a.capped) slow = { gen: B.analysing(L, LONG, { map: true, ws: space, every: 3000 }), after: performance.now() + 400 };
    tell(); if (!hand) draft();
  }
  // the shortest way turns up long before the last position, so a box can be known to open while the counting goes on
  const opens = () => !!a && a.len >= 0;

  function verdict() {
    const why = missing(spec);
    if (why) return ['Not finished yet', 'Not finished yet.', why];
    if (a.capped && a.len < 0) return slow ? ['Still looking', 'Still looking.', 'There is a lot this box can do.'] : ['Too much to follow', 'Too much to follow.', `This box can get into more than ${num(LONG)} positions, and that is as far as the solver goes. Take something out of it.`];
    if (a.len < 0) return ['Can’t be opened', 'It can’t be opened.', a.states === 1 ? 'Nothing in it can move.' : `It can get into ${num(a.states)} positions, and in none of them is every marble home.`];
    const hard = a.len + 4 * (a.capped ? 0.5 : a.trap), how = hard < 5 ? 'That is a quick one.' : hard < 8.5 ? 'That is an easy one.' : hard < 12.5 ? 'That is a middling one.' : hard < 17 ? 'That is a hard one.' : 'That will take someone a while.';
    return [`Opens in ${many(a.len, 'tilt')}`, `It opens in ${many(a.len, 'tilt')}.`, [how, ...remarks()].slice(0, 3).join(' ')];
  }
  function remarks() {
    if (a.capped) return [slow ? 'There is a lot this box can do, so I am still counting.' : `It can get into more than ${num(LONG)} positions, too many to follow them all.`];
    const out = [], s = spec, colours = new Set(s.pins.map(q => q[1]));
    for (const k of colours) {
      const m = s.marbles.filter(q => q[1] === k).length, h = s.holes.filter(q => q[1] === k).length;
      if (!h) out.push(`The ${NAMES[k]} pin stays down, because there is no ${NAMES[k]} hole.`); else if (h > m) out.push(`The ${NAMES[k]} pin never goes down: there are more ${NAMES[k]} holes than marbles.`);
      else if (!s.pins.some(q => q[1] === k && a.pinUsed.has(q[0]))) out.push(`The ${NAMES[k]} pin stops nothing on the shortest way.`);
    }
    if (a.feltN > a.feltUsed.size) out.push(a.feltUsed.size ? 'Some of the felt stops nothing on the shortest way.' : 'The felt stops nothing on the shortest way.');
    if (a.blockIdle) out.push(`The block${s.blocks.length > 1 ? 's stop' : ' stops'} no marble on the shortest way.`);
    if (a.forks) out.push('There is more than one shortest way.');
    return out;
  }

  function tell() {
    const [short, head, more] = verdict(), ok = opens();
    chip(short); $('#b-verdict').textContent = head; $('#b-remark').textContent = more;
    $('#b-stats').innerHTML = `<div><b>${ok ? a.len : '–'}</b><span>tilts</span></div><div><b>${!a ? '–' : !a.capped ? num(a.states) : slow ? '…' : LONG / 1000 + 'k+'}</b><span>positions</span></div><div><b>${ok && !a.capped ? Math.round(a.trap * 100) + '%' : '–'}</b><span>no way back</span></div>`;
    $('#b-steps').innerHTML = ok ? a.path.map((d, i) => `<button type="button" data-step="${i + 1}" aria-label="After tilt ${i + 1}, ${WAYS[d]}" title="${cap(WAYS[d])}. Point here to see the box after it.">${ARROW(d)}</button>`).join('') : '';
    $('#b-steps').hidden = !ok;
    $('#b-undo').disabled = !past.length; $('#b-redo').disabled = !future.length;
    $('#b-try').disabled = $('#b-watch').disabled = !ok; $('#b-tidy').disabled = !ok || a.capped;
    $('#b-suggest').disabled = !a || !!a.capped;
    $('#b-wide').textContent = spec.w; $('#b-deep').textContent = spec.h;
    for (const [id, off] of [['#b-wide-less', spec.w <= MOST.least], ['#b-wide-more', spec.w >= MOST.size], ['#b-deep-less', spec.h <= MOST.least], ['#b-deep-more', spec.h >= MOST.size]]) $(id).disabled = off;
    drawMap(); tellCode();
  }
  function chip(t) { $('#bench-chip').textContent = t; }
  function tellCode() {
    const ok = opens(), code = ok ? K.pack(spec, gift()) : '', kept = ok && !!meta.id && host.code(meta.id) === code;
    if ($('#b-code').value !== code) $('#b-code').value = code;
    $('#b-code').placeholder = ok ? '' : 'none until it opens';
    $('#b-copy').disabled = !ok; $('#b-keep').disabled = !ok || kept;
    $('#b-keep').textContent = kept ? 'Kept' : meta.id && host.code(meta.id) ? 'Keep the changes' : 'Keep it';
  }
  const gift = () => ({ name: meta.name, note: meta.note, thing: meta.thing });

  // ---------------------------------------------------------------- the map: every position a dot, every tilt a line
  function drawMap() {
    if (!active) return;
    const m = a && a.map; dots = null;
    $('#b-mapnote').hidden = map.hidden = !m;
    if (!m) { $('#b-mapsay').textContent = !a ? 'Once every marble has a hole, this is a map of all the positions the box can get into.' : slow ? 'Counting…' : 'There are too many positions to draw.'; return; }
    const w = map.clientWidth, h = map.clientHeight; if (!w) return;
    const d = Math.min(2, window.devicePixelRatio || 1), g = map.getContext('2d');
    if (map.width !== Math.round(w * d) || map.height !== Math.round(h * d)) { map.width = Math.round(w * d); map.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const col = k => getComputedStyle($('#b-mapnote .' + k)).backgroundColor, C1 = { fine: col('fine'), lost: col('lost'), open: col('open') }, pad = 11, foot = 17, soft = getComputedStyle($('#b-mapsay')).color;
    const cols = []; for (let i = 0; i < m.n; i++) (cols[m.far[i]] = cols[m.far[i]] || []).push(i);
    const tall = Math.max(...cols.map(c => c.length)), dx = (w - 2 * pad) / Math.max(1, cols.length - 1), x = i => pad + m.far[i] * dx;
    // how many tilts from the start, under every column or every fifth
    const every = dx >= 19 ? 1 : dx * 5 >= 19 ? 5 : 20; g.font = '11px ' + getComputedStyle(map).fontFamily; g.textAlign = 'center'; g.fillStyle = soft;
    for (let i = 0; i < cols.length; i += every) g.fillText(i, pad + i * dx, h - 5);
    if (tall > 90 || m.n > 1500) {                                       // too many to tell apart: how many there are after so many tilts
      const bw = Math.max(2, Math.min(18, dx * 0.72)), k = (h - pad - foot) / tall;
      cols.forEach((c, i) => { const lost = c.filter(q => m.left[q] < 0).length, y0 = h - foot, fine = c.length - lost, x0 = C.clamp(pad + i * dx - bw / 2, 1, w - bw - 1); g.fillStyle = C1.lost; g.fillRect(x0, y0 - lost * k, bw, lost * k); g.fillStyle = C1.fine; g.fillRect(x0, y0 - c.length * k, bw, fine * k); });
      $('#b-mapsay').textContent = `Up to ${num(tall)} positions, counted by how many tilts it takes to get there.`;
      return;
    }
    $('#b-mapsay').textContent = `A dot for every position, a line for every tilt. ${TOUCH ? 'Touch' : 'Point at'} a dot to see it.`;
    const y = new Float32Array(m.n), sum = new Float32Array(m.n), cnt = new Uint16Array(m.n), gap = c => Math.min(15, (h - pad - foot - 4) / Math.max(1, c.length - 1)), mid = (h - foot + pad - 6) / 2;
    cols.forEach((c, i) => {
      if (i) c.sort((p, q) => sum[p] / cnt[p] - sum[q] / cnt[q] || p - q);
      c.forEach((s, j) => { y[s] = mid + (j - (c.length - 1) / 2) * gap(c); });
      for (const s of c) for (let k = 0; k < 4; k++) { const t = m.to[s * 4 + k]; if (t >= 0 && m.far[t] === i + 1) { sum[t] += y[s]; cnt[t]++; } }
    });
    const line = (s, t) => { g.moveTo(x(s), y[s]); if (m.far[t] === m.far[s] + 1) g.lineTo(x(t), y[t]); else { const mx = (x(s) + x(t)) / 2, my = (y[s] + y[t]) / 2; g.quadraticCurveTo(mx + (y[s] - y[t]) * 0.12, my + (x(t) - x(s)) * 0.12 - 4, x(t), y[t]); } };
    g.lineWidth = 0.8;
    for (const lost of [true, false]) { g.strokeStyle = lost ? C1.lost : C1.fine; g.globalAlpha = m.n > 300 ? 0.16 : 0.3; g.beginPath(); for (let s = 0; s < m.n; s++) for (let k = 0; k < 4; k++) { const t = m.to[s * 4 + k]; if (t >= 0 && (m.left[t] < 0) === lost) line(s, t); } g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = C1.open; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath(); m.way.forEach((s, i) => { if (i) line(m.way[i - 1], s); }); g.stroke();
    const r = C.clamp(260 / m.n, 1.5, 3.4), on = new Set(m.way);
    for (let s = 0; s < m.n; s++) { g.fillStyle = m.kind[s] === 2 || on.has(s) ? C1.open : m.left[s] < 0 ? C1.lost : C1.fine; g.beginPath(); g.arc(x(s), y[s], m.kind[s] === 2 || s === 0 ? r + 1.8 : on.has(s) ? r + 0.8 : r, 0, Math.PI * 2); g.fill(); }
    if (peek >= 0) { g.strokeStyle = getComputedStyle(map).color; g.lineWidth = 1.6; g.beginPath(); g.arc(x(peek), y[peek], r + 5, 0, Math.PI * 2); g.stroke(); }
    dots = { x, y, n: m.n };
  }
  function peekAt(id) {
    if (id === peek) return;
    peek = id; dirty = true;
    if (id < 0) chip(verdict()[0]);
    else { const m = a.map, f = m.far[id], l = m.left[id]; chip(m.kind[id] === 1 ? 'Jammed' : m.kind[id] === 2 ? 'Open' : `After ${many(f, 'tilt')}: ${l < 0 ? 'no way back' : `${l} to go`}`); }
    drawMap();
    document.querySelectorAll('#b-steps button').forEach((b, i) => b.classList.toggle('at', id >= 0 && a.map.way[i + 1] === id));
  }
  function dotAt(e) {
    low = e.clientY < 170;
    if (!dots) return -1;
    const r = map.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = -1, bd = e.pointerType === 'touch' ? 26 : 14;
    for (let i = 0; i < dots.n; i++) { const q = Math.hypot(dots.x(i) - x, dots.y[i] - y); if (q < bd) { bd = q; best = i; } }
    return best;
  }

  // ---------------------------------------------------------------- the solver's own ideas
  const worth = q => B.score(q, { lo: 0, hi: 99 });
  // every way of changing one thing: a wall, a pillar, or where something stands
  function* edits(s) {
    const n = s.w * s.h, free = [], things = [];
    for (let c = 0; c < n; c++) { const t = at(s, c); if (!t || t.kind === 'pillar') { const q = B.cloneSpec(s); if (t) clear(q, c); else { put(q, c, { kind: 'pillar' }); free.push(c); } yield [q, { c, t: { kind: 'pillar' }, gone: !!t }]; } else things.push([c, t]); }
    for (const e of allWalls(s)) { const q = B.cloneSpec(s); q[sideOf(e)][e.c] ^= 1; yield [q, { e, gone: hasWall(s, e) }]; }
    for (const [c, t] of things) for (const to of free) yield [put(clear(B.cloneSpec(s), c), to, t), { c: to, t }];
  }
  function* better() {
    const was = opens() ? a : null, base = was ? worth(was) : -Infinity, found = []; let top = -Infinity;
    const weigh = (q, how) => {
      const z = B.analyse(B.build(q), 15000); if (z.capped || z.len < 2) return;
      if (was && !(z.len > was.len || z.len === was.len && worth(z) > base + 1)) return;
      const v = worth(z); top = Math.max(top, v); found.push({ q, how, z, v });
    };
    for (const [q, how] of edits(spec)) { weigh(q, how); yield; }
    if (!found.length) {                                                 // no single change will do, so a few at once, at random
      const r = C.rng('ideas:' + text(spec) + Math.random());
      for (let i = 0; i < 1500 && found.length < 8; i++) { let q = spec; for (let k = 0; k < 2 + i % 3 && q; k++) q = B.mutate(r, q); if (q) weigh(q, null); yield; }
    }
    if (!found.length) return null;
    const good = found.filter(f => f.v > top - 0.7);
    return Object.assign(good[Math.floor(Math.random() * good.length)], { was });
  }
  function suggest() {
    if (work || !a || a.capped) return;
    busy('#b-suggest', 'Thinking…', better(), f => {
      if (!f) { host.say(opens() ? 'I can’t find a change that makes it harder. Put something new in, a marble or a bit of felt, and ask again.' : 'I can’t find a change that would let it open. Move things about a little and ask again.'); return; }
      const h = f.how, marks = differ(spec, f.q), n = f.z.len, was = f.was;
      const what = !h ? `With ${marks.length > 1 ? 'these changes' : 'this change'}` : h.e || h.t.kind === 'pillar' ? `${h.gone ? 'Without the' : 'With a'} ${h.e ? 'wall' : 'pillar'} here` : `With the ${called(h.t)} here`;
      const then = !was ? `it opens in ${many(n, 'tilt')}.` : n > was.len ? `it takes ${many(n, 'tilt')} instead of ${was.len}.` : `it still takes ${many(n, 'tilt')}, but there are more ways to go wrong.`;
      change(f.q, true); mark = { marks, until: performance.now() + 6000 }; knock('wall');
      host.say(`${what}, ${then}`, 'Undo', undo, 9000);
    });
  }
  function differ(s, t) {
    const out = []; for (const e of allWalls(s)) if (hasWall(s, e) !== hasWall(t, e)) out.push({ e });
    for (let c = 0; c < s.w * s.h; c++) { const p = at(s, c), q = at(t, c); if (!same(p, q) && (p || q) && (q || p.kind === 'pillar')) out.push({ c }); }
    return out;
  }
  function* tidying() {
    let s = spec, n = 0; const r = C.rng('tidy:' + text(spec)), parts = allWalls(s).filter(e => hasWall(s, e)).map(e => ({ e }));
    for (let c = 0; c < s.w * s.h; c++) if (s.solid[c]) parts.push({ c });
    for (const p of r.shuffle(parts)) {
      const q = B.cloneSpec(s); if (p.e) q[sideOf(p.e)][p.e.c] = 0; else q.solid[p.c] = 0;
      const z = B.analyse(B.build(q), QUICK); if (!z.capped && z.len === a.len && z.trap >= a.trap - 0.03 && z.forks <= a.forks) { s = q; n++; }
      yield;
    }
    return { s, n };
  }
  function tidyUp() {
    if (work || !opens() || a.capped) return;
    busy('#b-tidy', 'Tidying…', tidying(), ({ s, n }) => {
      if (!n) { host.say('Every wall and pillar does something. There is nothing to take out.'); return; }
      const marks = differ(spec, s); change(s, true); mark = { marks, until: performance.now() + 4000 }; knock('felt');
      host.say(`Took out ${n === 1 ? 'one thing' : `${n} things`} that made no difference.`, 'Undo', undo, 9000);
    });
  }
  // work that takes a while is done in the gaps between frames, and dropped as soon as the box is changed
  function busy(id, label, gen, done) {
    const b = $(id), was = b.textContent; b.textContent = label; b.setAttribute('aria-busy', 'true');
    const end = () => { b.textContent = was; b.removeAttribute('aria-busy'); };
    work = { gen, done, end, own: spec };
    const w = work, tick = () => {
      if (work !== w) { end(); return; }
      const t0 = performance.now(); let r;
      do { r = gen.next(); } while (!r.done && performance.now() - t0 < 14);
      if (!r.done) { setTimeout(tick, 0); return; }
      work = null; end(); done(r.value);
    };
    setTimeout(tick, 0);
  }

  // ---------------------------------------------------------------- the hand on the board
  const inBox = (fx, fy, m) => fx > -m && fy > -m && fx < spec.w + m && fy < spec.h + m;
  function spot(e) {
    const r = cv.getBoundingClientRect(), fx = (e.clientX - r.left - G.bx) / G.cs, fy = (e.clientY - r.top - G.by) / G.cs, x = C.clamp(Math.floor(fx), 0, spec.w - 1), y = C.clamp(Math.floor(fy), 0, spec.h - 1);
    return { fx, fy, c: inBox(fx, fy, 0.4) ? y * spec.w + x : -1, u: fx - x, v: fy - y, px: e.clientX - r.left, py: e.clientY - r.top };
  }
  // the side of the square nearest to a point, never the rim; when drawing a longer wall only its middle counts, or corners would get in the way
  function edgeAt(p, strict) {
    if (p.c < 0) return null;
    const c = p.c, x = c % spec.w, y = (c / spec.w) | 0, all = [];
    if (x > 0) all.push([p.u, p.v, 'E', c - 1]); if (x < spec.w - 1) all.push([1 - p.u, p.v, 'E', c]);
    if (y > 0) all.push([p.v, p.u, 'S', c - spec.w]); if (y < spec.h - 1) all.push([1 - p.v, p.u, 'S', c]);
    all.sort((a, b) => a[0] - b[0]); const b = all[0];
    return !b || strict && (b[0] > 0.34 || b[1] < 0.16 || b[1] > 0.84) ? null : { axis: b[2], c: b[3], d: b[0] };
  }
  // what a click with "Take out" would take: a wall close by, or else what stands there
  function victim(p) {
    if (p.c < 0) return null;
    const e = edgeAt(p), wall = e && hasWall(spec, e), t = at(spec, p.c);
    return wall && e.d < 0.2 ? { e } : t ? { c: p.c, t } : wall && e.d < 0.4 ? { e } : null;
  }
  function takeOut(v) { const s = B.cloneSpec(spec); if (v.e) s[sideOf(v.e)][v.e.c] = 0; else clear(s, v.c); knock('felt'); return s; }
  const mine = () => (COLOURED(tool) ? { kind: tool, k: colour } : { kind: tool });
  const middle = p => Math.abs(p.u - 0.5) < 0.3 && Math.abs(p.v - 0.5) < 0.3;

  function press(e) {
    if (e.button > 0 || hand) return;
    S.ensure(); keys = false; peekAt(-1); mark = null;
    const p = spot(e); if (p.c < 0) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const has = at(spec, p.c), before = spec; hover = null;
    if (tool === 'out') { hand = { how: 'out', before }; const v = victim(p); if (v) { spec = takeOut(v); look(); } return; }
    if (tool === 'wall') {
      if (has && middle(p)) { hand = { how: 'thing', before, base: clear(B.cloneSpec(spec), p.c), t: has, from: p.c, c: p.c, old: true, p }; dirty = true; return; }
      const w = edgeAt(p); if (!w) return;
      hand = { how: 'wall', before, up: !hasWall(spec, w), p }; setWall(w, hand.up); return;
    }
    if (has) { hand = { how: 'thing', before, base: clear(B.cloneSpec(spec), p.c), t: has, from: p.c, c: p.c, old: true, p }; dirty = true; return; }
    const no = noRoom(spec, tool); if (no) { host.say(no); return; }
    hand = { how: 'thing', before, base: B.cloneSpec(spec), t: mine(), from: p.c, c: p.c, old: false, p };
    spec = put(B.cloneSpec(spec), p.c, hand.t); knock(tool); look();
  }
  function setWall(w, up) {
    if (hasWall(spec, w) === up) return;
    const s = B.cloneSpec(spec); s[sideOf(w)][w.c] = up ? 1 : 0; spec = s; knock(up ? 'wall' : 'felt'); look();
  }
  function drag(e) {
    const p = spot(e);
    if (!hand) { if (e.pointerType === 'mouse') { hover = p.c < 0 ? null : p; dirty = true; } return; }
    if (hand.how === 'wall') {                                           // a quick hand skips squares, so look at the way between
      const q = hand.p, n = Math.max(1, Math.ceil(Math.hypot(p.fx - q.fx, p.fy - q.fy) / 0.15));
      for (let i = 1; i <= n; i++) {
        const fx = q.fx + (p.fx - q.fx) * i / n, fy = q.fy + (p.fy - q.fy) * i / n; if (!inBox(fx, fy, 0)) continue;
        const x = Math.floor(fx), y = Math.floor(fy), w = edgeAt({ c: y * spec.w + x, u: fx - x, v: fy - y }, true); if (w) setWall(w, hand.up);
      }
      hand.p = p;
    } else if (hand.how === 'out') { const v = victim(p); if (v) { spec = takeOut(v); look(); } }
    else {
      const to = p.c >= 0 && inBox(p.fx, p.fy, 0.15) ? p.c : inBox(p.fx, p.fy, 0.6) ? hand.c : -1;
      if (!hand.moved && Math.hypot(p.px - hand.p.px, p.py - hand.p.py) < 7) return;
      hand.moved = true; hand.px = p.px; hand.py = p.py; dirty = true;
      if (to !== hand.c && (to < 0 || !at(hand.base, to))) { hand.c = to; spec = to < 0 ? hand.base : put(B.cloneSpec(hand.base), to, hand.t); look(); }
    }
  }
  function release(e, dropped) {
    if (!hand) return;
    const h = hand; hand = null; dirty = true;
    if (dropped) { spec = h.before; look(); return; }
    if (h.how === 'thing' && h.old && !h.moved && tool !== 'wall') {        // a click on something: away with it, or the new thing instead
      const t = mine(), no = same(h.t, t) ? '' : h.t.kind === t.kind ? '' : noRoom(h.base, t.kind);
      if (no) { host.say(no); return; }
      spec = same(h.t, t) ? h.base : put(B.cloneSpec(h.base), h.from, t); knock(same(h.t, t) ? 'felt' : t.kind);
    } else if (h.how === 'thing' && h.moved) knock(h.t.kind);
    if (text(spec) !== text(h.before)) { past.push(h.before); future = []; }
    look();
  }

  // the keyboard has a square of its own
  function key(e) {
    const k = e.key, typing = e.target.closest && e.target.closest('input, textarea, select'), ctrl = e.ctrlKey || e.metaKey;
    if (typing) return;
    if (ctrl) { const z = k.toLowerCase(); if (z === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); } else if (z === 'y') { redo(); e.preventDefault(); } return; }
    if (e.altKey) return;
    const dir = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[k], onBoard = document.activeElement === cv || document.activeElement === document.body;
    if (dir != null) {
      if (!onBoard) return;
      e.preventDefault(); keys = true; dirty = true; hover = null; peekAt(-1);
      const x = cursor % spec.w, y = (cursor / spec.w) | 0, nx = x + B.DX[dir], ny = y + B.DY[dir], inside = nx >= 0 && ny >= 0 && nx < spec.w && ny < spec.h;
      if (e.shiftKey) {
        if (!inside) return;
        const w = dir === 0 ? { axis: 'S', c: cursor - spec.w } : dir === 1 ? { axis: 'E', c: cursor } : dir === 2 ? { axis: 'S', c: cursor } : { axis: 'E', c: cursor - 1 };
        const s = B.cloneSpec(spec); s[sideOf(w)][w.c] ^= 1; S.ensure(); knock('wall'); change(s); live(`Wall ${hasWall(spec, w) ? 'up' : 'gone'} on the ${['upper', 'right', 'lower', 'left'][dir]} side.`); return;
      }
      if (inside) cursor = ny * spec.w + nx;
      where(); return;
    }
    if ((k === 'Enter' || k === ' ') && onBoard) {
      e.preventDefault(); keys = true; dirty = true; S.ensure();
      if (tool === 'wall') { host.say('Hold Shift and press an arrow key to put up a wall on that side of the square.'); return; }
      const has = at(spec, cursor), t = mine();
      if (tool === 'out' || same(has, t)) { if (has) change(takeOut({ c: cursor })); } else { const no = has && has.kind === t.kind ? '' : noRoom(spec, t.kind); if (no) { host.say(no); return; } knock(t.kind); change(put(B.cloneSpec(spec), cursor, t)); }
      where(); return;
    }
    if ((k === 'Delete' || k === 'Backspace') && onBoard) { e.preventDefault(); if (at(spec, cursor)) change(takeOut({ c: cursor })); where(); return; }
    if (k === 'Escape') { if (hand) { release(null, true); e.preventDefault(); } else if (peek >= 0) { peekAt(-1); e.preventDefault(); } return; }
    if (k >= '1' && k <= String(TOOLS.length)) { choose(TOOLS[+k - 1][0]); e.preventDefault(); }
    else if (k === 'c' || k === 'C') { colour = (colour + 1) % 4; if (!COLOURED(tool)) tool = 'marble'; palette(); }
    else if (k === 'z' || k === 'Z') undo(); else if (k === 'y' || k === 'Y') redo();
    else if ((k === 't' || k === 'T') && opens()) host.tryIt(false);
  }
  function where() { const t = at(spec, cursor); keys = true; dirty = true; live(`Column ${cursor % spec.w + 1}, row ${((cursor / spec.w) | 0) + 1}: ${t ? called(t) : 'empty'}. ${verdict()[0]}.`); }
  const live = t => { $('#live').textContent = t; };

  // ---------------------------------------------------------------- drawing
  function relayout() {
    if (!spec || !fit || W < 40) return;
    G = D.layout(spec, W, H, { top: Math.ceil($('#bench .top').getBoundingClientRect().height) + 18, bottom: 22, side: W < 560 ? 8 : 18 });
    still = null; dirty = true;
  }
  function render() {
    const ctx = fit.ctx; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!G || G.w !== spec.w || G.h !== spec.h) relayout();
    if (!G) return;
    if (!still) still = D.staticLayer(L, G, dpr, 'bench');
    ctx.drawImage(still, 0, 0, W, H);
    const cs = G.cs, R = cs * 0.36, X = c => D.cellX(G, c), Y = c => D.cellY(G, c), P = L.start, on = peek >= 0;
    const p = on ? space.P.subarray(peek * space.np, peek * space.np + L.np) : P, fill = on ? space.F[peek] : 0;
    if (on) {                                                            // whose marbles are in the holes: their own first, whatever is left over in the others
      const lost = []; for (let i = 0; i < L.nM; i++) if (p[i] < 0) lost.push(i);
      const full = L.holeCell.map((c, i) => i).filter(i => fill >> i & 1), who = new Map();
      for (const i of full) { const j = lost.findIndex(m => L.mCol[m] === L.holeCol[i]); if (j >= 0) who.set(i, lost.splice(j, 1)[0]); }
      for (const i of full) { if (!who.has(i)) who.set(i, lost.shift()); const m = who.get(i); if (m != null) D.marble(ctx, X(L.holeCell[i]), Y(L.holeCell[i]), R, L.mCol[m], mats[m % mats.length], { seated: 1 }); }
    }
    for (const [c, k] of L.pins) D.pin(ctx, X(c), Y(c), cs, k, B.pinUp(L, k, fill) ? 1 : 0);
    for (let i = L.nM; i < L.np; i++) D.block(ctx, X(p[i]), Y(p[i]), cs, 'bench:' + (i - L.nM));
    const floor = []; for (let i = 0; i < L.nM; i++) if (p[i] >= 0) floor.push(i);
    for (const i of floor.sort((a, b) => Y(p[a]) - Y(p[b]))) D.marble(ctx, X(p[i]), Y(p[i]), R, L.mCol[i], mats[i % mats.length], {});
    const ring = (c, colour, dash, w) => { D.rrect(ctx, X(c) - cs * 0.46, Y(c) - cs * 0.46, cs * 0.92, cs * 0.92, cs * 0.12); ctx.setLineDash(dash || []); ctx.strokeStyle = colour; ctx.lineWidth = w || Math.max(2, cs * 0.045); ctx.stroke(); ctx.setLineDash([]); };
    if (mark) {
      const left = mark.until - performance.now();
      if (left <= 0) mark = null; else { ctx.globalAlpha = Math.min(1, left / 500) * (C.reducedMotion() ? 0.9 : 0.65 + 0.35 * Math.sin(performance.now() / 160)); for (const m of mark.marks) if (m.e) D.wallMark(ctx, G, m.e.axis, m.e.c, null, '#ffcf6b'); else ring(m.c, '#ffcf6b', null, Math.max(3, cs * 0.07)); ctx.globalAlpha = 1; }
    }
    if (hand && hand.how === 'thing') {
      if (hand.c >= 0) ring(hand.c, 'rgba(255, 246, 226, 0.9)');
      else faint(ctx, hand.t, hand.px, hand.py, 0.6);
    } else if (hover && !hand && !on) ghost(ctx, ring);
    small();
    if (keys && document.activeElement === cv) ring(cursor, '#fff3dc', [cs * 0.12, cs * 0.08], Math.max(2.5, cs * 0.05));
  }
  // what a click would do, faintly
  function ghost(ctx, ring) {
    const p = hover, away = 'rgba(200, 40, 28, 0.85)', has = at(spec, p.c);
    if (tool === 'wall') { if (has && middle(p)) { ring(p.c, 'rgba(255, 246, 226, 0.75)'); return; } const e = edgeAt(p); if (e) hasWall(spec, e) ? D.wallMark(ctx, G, e.axis, e.c, null, away) : D.wallMark(ctx, G, e.axis, e.c, 'rgba(60, 34, 16, 0.42)', 'rgba(255, 240, 214, 0.6)'); }
    else if (tool === 'out') { const v = victim(p); if (v) v.e ? D.wallMark(ctx, G, v.e.axis, v.e.c, null, away) : ring(v.c, away); }
    else if (has) ring(p.c, same(has, mine()) ? away : 'rgba(255, 246, 226, 0.75)');
    else faint(ctx, mine(), D.cellX(G, p.c), D.cellY(G, p.c), 0.5);
  }
  // things set how solid they are drawn themselves, so a faint one is drawn on the side first
  let aside = null, asideKey = '';
  function faint(ctx, t, x, y, alpha) {
    const s = Math.ceil(G.cs * 1.7), key = [t.kind, t.k, s, dpr].join();
    if (key !== asideKey) {
      asideKey = key; aside = document.createElement('canvas'); aside.width = aside.height = Math.round(s * dpr);
      const g = aside.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); D.thing(g, t.kind, t.k || 0, s / 2, s / 2, G.cs);
    }
    ctx.globalAlpha = alpha; ctx.drawImage(aside, x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
  }
  // On a phone the map and the steps are far below the board, so a small copy of it comes along.
  let low = false;
  function small() {
    const m = $('#b-mini'), away = peek >= 0 && cv.getBoundingClientRect().bottom < G.by + G.bh * 0.6;
    m.hidden = !away; if (!away) return;
    m.classList.toggle('low', low);
    const g = m.getContext('2d'), f = G.fr * 0.5, w = G.bw + 2 * f, h = G.bh + 2 * f, k = m.width / Math.max(w, h);
    g.fillStyle = '#4a2e1b'; g.fillRect(0, 0, m.width, m.height); g.imageSmoothingQuality = 'high';
    g.drawImage(cv, (G.bx - f) * dpr, (G.by - f) * dpr, w * dpr, h * dpr, (m.width - w * k) / 2, (m.height - h * k) / 2, w * k, h * k);
  }
  function frame() {
    if (!active) return;
    if (slow && performance.now() > slow.after) {
      const s = slow, t0 = performance.now(); let r; do { r = s.gen.next(); } while (!r.done && performance.now() - t0 < 12);
      if (r.done) { slow = null; a = r.value; tell(); }
    }
    if (!dirty && !mark) return;
    dirty = false;
    try { render(); } catch (e) { cv.width = cv.width; console.error(e); }
  }

  // ---------------------------------------------------------------- the panels
  function choose(t) { tool = t; keys = false; palette(); dirty = true; }
  function palette() {
    document.querySelectorAll('#b-tools button').forEach(b => { const on = b.dataset.tool === tool; b.setAttribute('aria-pressed', on); icon(b.querySelector('canvas'), b.dataset.tool); });
    document.querySelectorAll('#b-colours button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === colour));
    $('#b-colours').classList.toggle('idle', !COLOURED(tool));
    $('#b-tip').textContent = TIPS[tool];
  }
  function icon(c, kind) {
    const d = Math.min(2, window.devicePixelRatio || 1), s = 40, g = c.getContext('2d'); c.width = c.height = s * d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, s, s);
    g.save(); D.rrect(g, 0, 0, s, s, 7); g.clip(); g.fillStyle = '#dcbf93'; g.fillRect(0, 0, s, s);
    if (kind === 'wall') { const G2 = { cs: 34, bx: -14, by: 3, w: 2, h: 1 }; D.wallMark(g, G2, 'E', 0, '#56361f'); g.fillStyle = 'rgba(255,220,170,0.35)'; g.fillRect(18, 3, 1.4, 34); }
    else if (kind === 'out') { g.strokeStyle = '#a3281c'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(13, 13); g.lineTo(27, 27); g.moveTo(27, 13); g.lineTo(13, 27); g.stroke(); }
    else D.thing(g, kind, colour, s / 2, s / 2, kind === 'marble' || kind === 'pin' ? 44 : 38);
    g.restore();
  }
  const trinket = t => T.make('gift:' + t.seed, T.KINDS[t.kind % T.KINDS.length]), anything = () => ({ kind: Math.floor(Math.random() * T.KINDS.length), seed: Math.floor(Math.random() * 65536) });
  function offers(fresh) {
    if (fresh || offer.length < 6) {
      const keep = meta.thing || anything(), kinds = C.rng('offer' + Math.random()).shuffle(T.KINDS.map((k, i) => i)).filter(k => k !== keep.kind); meta.thing = keep;
      offer = [keep, ...kinds.slice(0, 5).map(kind => ({ kind, seed: anything().seed }))];
    }
    const el = $('#b-offer'); el.innerHTML = '';
    for (const t of offer) {
      const b = document.createElement('button'), c = document.createElement('canvas'), q = trinket(t), on = t.kind === meta.thing.kind && t.seed === meta.thing.seed;
      b.type = 'button'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', q.name); b.title = q.name; c.width = c.height = 96; T.draw(c.getContext('2d'), q, 48, 48, 74); b.append(c);
      b.addEventListener('click', () => { meta.thing = t; el.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b)); $('#b-thing').textContent = q.name + '.'; tellCode(); draft(); });
      el.append(b); if (on) $('#b-thing').textContent = q.name + '.';
    }
  }

  // ---------------------------------------------------------------- opening and closing the bench
  const START = '6/6/...#......A.......a................./' + '0'.repeat(36);
  function draft() { if (host && spec) host.draft({ box: text(spec), id: meta.id, name: meta.name, note: meta.note, thing: meta.thing }); }
  // o: { box, id, name, note, thing }; without a box it goes on with what is there, or starts afresh
  function open(o) {
    if (!host) return;
    if (o) {
      let s = null; try { s = B.decode(o.box); if (K.tooFull(s)) s = null; } catch (e) { s = null; }
      spec = s || B.decode(START); past = []; future = []; offer = [];
      meta = { id: o.id || null, name: K.tidy(o.name || C.seedWord(C.rng('name' + Math.random())), MOST.name), note: K.tidy(o.note, MOST.note), thing: o.thing && o.thing.kind >= 0 && o.thing.seed >= 0 ? { kind: o.thing.kind % T.KINDS.length, seed: o.thing.seed & 65535 } : null };
    } else if (!spec) { open({}); return; }
    active = true; document.body.classList.add('building'); $('#bench').hidden = $('#bench-side').hidden = false; $('#play-side').hidden = true;
    if (!fit) {
      fit = C.fitCanvas(cv, { maxDpr: 2, onResize: (w, h, d) => { W = w; H = h; dpr = d; relayout(); drawMap(); } });
      new ResizeObserver(() => { const h = Math.ceil($('#bench .top').getBoundingClientRect().height); if (h !== topH) { topH = h; relayout(); } }).observe($('#bench .top'));
      new ResizeObserver(() => drawMap()).observe(map.parentElement);
    }
    W = fit.w; H = fit.h; dpr = fit.dpr; cursor = Math.min(cursor, spec.w * spec.h - 1); G = null; hand = null; hover = null;
    $('#b-name').value = meta.name; $('#b-note').value = meta.note; offers(); palette(); look(); relayout();
  }
  function close() { active = false; $('#b-mini').hidden = true; work = null; hand = null; document.body.classList.remove('building'); $('#bench').hidden = $('#bench-side').hidden = true; $('#play-side').hidden = false; }

  function init(h) {
    host = h;
    $('#b-tools').innerHTML = TOOLS.map(([id, name], i) => `<button type="button" data-tool="${id}" title="${name} (${i + 1})"><canvas aria-hidden="true"></canvas>${name}</button>`).join('');
    $('#b-colours').innerHTML = NAMES.map((n, k) => `<button type="button" data-k="${k}" title="${cap(n)}"><i style="background: rgb(${D.GLASS[k].base.join()})"></i>${cap(n)}</button>`).join('');
    $('#b-tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(b.dataset.tool); });
    $('#b-colours').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { colour = +b.dataset.k; if (!COLOURED(tool)) tool = 'marble'; palette(); dirty = true; } });
    cv.addEventListener('pointerdown', press); cv.addEventListener('pointermove', drag); cv.addEventListener('pointerup', e => release(e)); cv.addEventListener('pointercancel', e => release(e, true));
    cv.addEventListener('pointerleave', () => { if (hover) { hover = null; dirty = true; } });
    cv.addEventListener('contextmenu', e => { e.preventDefault(); if (hand) return; const v = victim(spot(e)); if (v) { S.ensure(); change(takeOut(v)); } });
    cv.addEventListener('focus', () => { dirty = true; }); cv.addEventListener('blur', () => { dirty = true; });
    map.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') peekAt(dotAt(e)); }); map.addEventListener('pointerdown', e => peekAt(dotAt(e))); map.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') peekAt(-1); });
    const step = e => { const b = e.target.closest('[data-step]'); if (b) low = b.getBoundingClientRect().top < 170; return b && a && a.map ? a.map.way[+b.dataset.step] : -1; };
    $('#b-steps').addEventListener('pointerover', e => { if (e.pointerType === 'mouse') peekAt(step(e)); }); $('#b-steps').addEventListener('pointerleave', () => peekAt(-1));
    $('#b-steps').addEventListener('focusin', e => peekAt(step(e))); $('#b-steps').addEventListener('focusout', () => peekAt(-1)); $('#b-steps').addEventListener('click', e => peekAt(step(e)));
    for (const [id, dw, dh] of [['#b-wide-less', -1, 0], ['#b-wide-more', 1, 0], ['#b-deep-less', 0, -1], ['#b-deep-more', 0, 1]]) $(id).addEventListener('click', () => { const n = { w: spec.w + dw, h: spec.h + dh }; if (n.w < MOST.least || n.h < MOST.least || n.w > MOST.size || n.h > MOST.size) return; cursor = 0; change(resized(spec, n.w, n.h)); relayout(); });
    $('#b-empty').addEventListener('click', () => { change(B.blankSpec(spec.w, spec.h)); host.say('An empty box. Put in a marble and a hole to begin with.', 'Undo', undo, 8000); });
    $('#b-undo').addEventListener('click', undo); $('#b-redo').addEventListener('click', redo);
    $('#b-try').addEventListener('click', () => { if (opens()) host.tryIt(false); }); $('#b-watch').addEventListener('click', () => { if (opens()) host.tryIt(true); });
    $('#b-suggest').addEventListener('click', suggest); $('#b-tidy').addEventListener('click', tidyUp);
    $('#b-others').addEventListener('click', () => offers(true));
    $('#b-note').addEventListener('input', e => { meta.note = K.tidy(e.target.value, MOST.note); tellCode(); draft(); });
    $('#b-name').addEventListener('input', e => { meta.name = K.tidy(e.target.value, MOST.name); tellCode(); draft(); });
    $('#b-keep').addEventListener('click', () => { if (!opens()) return; if (!meta.name) { meta.name = C.seedWord(C.rng('name' + Math.random())); $('#b-name').value = meta.name; } const id = host.keep({ id: meta.id, name: meta.name, code: K.pack(spec, gift()), par: a.len }); if (id) meta.id = id; tellCode(); draft(); });
    $('#b-new').addEventListener('click', () => host.fresh());
    $('#b-copy').addEventListener('click', () => { if (opens()) host.copy($('#b-code').value, $('#b-code')); }); $('#b-code').addEventListener('focus', e => e.target.select());
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => drawMap());
  }

  window.Bench = {
    START, init, open, close, frame, key, undo, redo, choose, get active() { return active; },
    // the box on the bench, for app.js to play: null while it can't be opened
    box: () => (spec && opens() ? { box: text(spec), par: a.len, path: a.path.slice(), name: meta.name, note: meta.note, thing: meta.thing } : null),
    trinket, get state() { return { spec, a, tool, colour, past: past.length, future: future.length, peek, hand: !!hand, working: !!work, slow: !!slow, meta, G }; },
  };
})();
