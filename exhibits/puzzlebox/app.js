/* Puzzle box: the game. Tilting and rolling, undo and hints, the shelves of boxes,
   boxes made from words, and the things found inside. */
(function () {
  'use strict';
  const C = window.Corner, B = window.Box, D = window.BoxDraw, S = window.BoxSound, T = window.Trinkets;
  const LEVELS = window.PUZZLE_LEVELS, CAMP = window.PuzzleCampaign;
  const $ = s => document.querySelector(s);
  const DIR_WORDS = ['up', 'right', 'down', 'left'];
  const LEVEL_WORDS = { easy: 'easy', medium: 'middling', hard: 'hard' };
  const ACC = 64;    // how fast things roll: cells per second squared
  const SINK = 0.2;  // seconds for a marble to settle into a hole
  const RADIUS = 0.36; // marble radius in cells

  const stage = $('#stage'), tiltEl = $('#tilt'), cv = $('#board');

  // ---------------------------------------------------------------- state
  let cur = null;            // the open box: { id, n | word, code, par, L, ... }
  let hist = [];             // positions: { p, fill, dead, into } (into: the hole each marble is in)
  let moves = [];            // tilts taken, for saving
  let won = false, hinted = false;
  let anim = null, queue = [], mats = [], pinVis = [], hover = -1, hint = null, dirty = true;
  let fit = null, G = null, still = null, W = 1, H = 1, dpr = 1;
  let making = null;

  const KEY = 'puzzlebox';
  const saved = C.store.get(KEY, null) || {};
  const prog = {
    solved: saved.solved && typeof saved.solved === 'object' ? saved.solved : {},
    clean: saved.clean && typeof saved.clean === 'object' ? saved.clean : {},
    finds: Array.isArray(saved.finds) ? saved.finds : [],
    words: Array.isArray(saved.words) ? saved.words : [],
    at: typeof saved.at === 'string' ? saved.at : 'box:1',
    moves: Array.isArray(saved.moves) ? saved.moves : [],
    sound: saved.sound !== false,
    seen: !!saved.seen,
  };
  function save() {
    prog.moves = moves.slice();
    C.store.set(KEY, prog);
  }

  const last = () => hist[hist.length - 1];
  const isWon = () => B.isGoal(cur.L, last().p, last().dead);

  // ---------------------------------------------------------------- boxes
  function boxInfo(id) {
    let m = /^box:(\d+)$/.exec(id);
    if (m) {
      const n = +m[1], lv = LEVELS[n - 1], b = CAMP.BOXES[n - 1];
      if (!lv || !b) return null;
      const sh = CAMP.SHELVES[b.shelf];
      return { n, code: lv[0], par: lv[1], title: 'Box ' + n, chip: 'Box ' + n, shelf: sh.name, blurb: sh.blurb };
    }
    m = /^word:(easy|medium|hard):(.+)$/.exec(id);
    if (m) {
      const w = prog.words.find(x => x.id === id);
      if (!w) return null;
      return { word: w.word, level: w.level, code: w.code, par: w.par, title: '“' + w.word + '”', chip: '“' + (w.word.length > 14 ? w.word.slice(0, 13) + '…' : w.word) + '”' };
    }
    return null;
  }

  function features(L) {
    const cols = new Set(L.mCol).size, bits = [];
    bits.push(L.nM === 1 ? 'One marble' : (L.nM === 2 ? 'Two' : L.nM === 3 ? 'Three' : String(L.nM)) + ' marbles' + (cols > 1 ? ` in ${cols === 2 ? 'two' : cols === 3 ? 'three' : 'four'} colours` : ''));
    if (L.pins.length) bits.push(L.pins.length === 1 ? 'a pin' : 'two pins');
    if (L.nB) bits.push(L.nB === 1 ? 'a block' : 'two blocks');
    const felt = L.felt.reduce((a, b) => a + b, 0);
    if (felt) bits.push(felt === 1 ? 'a patch of felt' : 'patches of felt');
    return bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] + '.' : bits[0] + '.';
  }

  function openBox(id, replay) {
    const info = boxInfo(id);
    let L = null;
    try { if (info) L = B.build(B.decode(info.code)); } catch (e) { L = null; }
    if (!L) { if (id !== 'box:1') openBox('box:1'); return; }
    if (anim) { anim = null; S.roll(0); }
    cur = Object.assign(info, { id, L });
    hist = [{ p: Int16Array.from(L.start), fill: 0, dead: false, into: new Int8Array(L.nM).fill(-1) }];
    moves = []; won = false; hinted = false; queue = []; hint = null;
    const r = C.rng('marbles:' + id);
    mats = Array.from({ length: L.nM }, () => D.newMatrix(r));
    if (replay) for (const d of replay) { if (!(d >= 0 && d < 4) || !move(d)) break; }
    if (isWon() || last().dead) { hist.length = 1; moves = []; }
    syncPins();
    hideReveal(); levelBox(true);
    prog.at = id; save();
    relayout();
    renderAll();
  }

  // apply a tilt to the position (no animation); returns its trace, or null if nothing moved
  function move(d) {
    const st = last(), L = cur.L;
    const out = new Int16Array(L.np), res = { fill: 0, dead: false, moved: false }, trace = [];
    B.tilt(L, st.p, st.fill, d, out, res, trace);
    if (!res.moved) return null;
    const into = Int8Array.from(st.into);
    for (const t of trace) if (t.hole >= 0) into[t.i] = t.hole;
    hist.push({ p: out, fill: res.fill, dead: st.dead || res.dead, into });
    moves.push(d);
    return trace;
  }

  function syncPins() {
    const L = cur.L, f = last().fill;
    pinVis = L.pins.map(([, k]) => (B.pinUp(L, k, f) ? 1 : 0));
    dirty = true;
  }

  // ---------------------------------------------------------------- playing
  function tilt(d) {
    if (!cur || won || making) return;
    S.ensure();
    if (anim) { if (queue.length < 2) queue.push(d); return; }
    if (last().dead) { say('The box is jammed. Undo the last tilt to free the marble.', 'Undo', undo); bump(d); return; }
    const from = last(), trace = move(d);
    if (!trace) { bump(d); S.knock('wall', 0.05); return; }
    hint = null;
    if (!prog.seen) { prog.seen = true; hideToast(); }
    startAnim(d, from, trace);
    renderStatus();
    save();
  }

  function startAnim(d, from, trace) {
    const items = trace.map(t => {
      const n = t.path.length - 1;
      return { i: t.i, from: t.from, n, stop: t.stop, by: t.by, hole: t.hole, wrong: t.wrong, end: n > 0 ? Math.sqrt(2 * n / ACC) : 0, s: 0, hit: n === 0 };
    });
    let dur = 0.08;
    for (const it of items) dur = Math.max(dur, it.end + (it.hole >= 0 ? SINK : 0));
    if (C.reducedMotion()) dur = Math.min(dur, 0.6);
    anim = { d, t: 0, dur, items, from };
    tiltBox(d);
  }

  function impact(it) {
    const L = cur.L, v = Math.min(1, (ACC * it.end) / 16), isBlock = it.i >= L.nM;
    if (it.stop === 'hole') S.drop(!it.wrong);
    else if (it.stop === 'piece') S.knock(isBlock || it.by >= L.nM ? 'block' : 'piece', v);
    else if (it.stop === 'wall') S.knock(isBlock ? 'block' : 'wall', v);
    else S.knock(it.stop, v);
  }

  function update(dt) {
    if (anim) {
      const a = anim, L = cur.L;
      a.t += dt;
      let rolling = 0;
      for (const it of a.items) {
        if (it.n === 0) continue;
        const s = Math.min(it.n, 0.5 * ACC * a.t * a.t), ds = s - it.s;
        if (ds > 0 && it.i < L.nM) D.roll(mats[it.i], B.DX[a.d], B.DY[a.d], ds / RADIUS);
        it.s = s;
        if (s < it.n) { if (it.i < L.nM) rolling++; }
        else if (!it.hit) { it.hit = true; impact(it); }
      }
      S.roll(rolling ? Math.min(1, (0.35 + 0.25 * rolling) * Math.min(1, (ACC * a.t) / 10)) : 0);
      dirty = true;
      if (a.t >= a.dur) finishAnim();
    }
    if (!anim && cur) {
      const L = cur.L, f = last().fill;
      for (let j = 0; j < pinVis.length; j++) {
        const target = B.pinUp(L, L.pins[j][1], f) ? 1 : 0;
        if (pinVis[j] !== target) {
          pinVis[j] = target > pinVis[j] ? Math.min(1, pinVis[j] + dt * 6) : Math.max(0, pinVis[j] - dt * 4);
          dirty = true;
        }
      }
    }
    if (hint) dirty = true;
  }

  function finishAnim() {
    const a = anim;
    if (!a) return;
    anim = null;
    for (const it of a.items) {
      if (it.n > 0 && it.s < it.n && it.i < cur.L.nM) D.roll(mats[it.i], B.DX[a.d], B.DY[a.d], (it.n - it.s) / RADIUS);
      it.s = it.n;
    }
    S.roll(0);
    const L = cur.L, st = last();
    L.pins.forEach(([, k], j) => { if (pinVis[j] > 0.5 && !B.pinUp(L, k, st.fill)) S.knock('pin', 0.7, 0.04); });
    announce(a);
    dirty = true;
    renderStatus(); renderInfo();
    if (st.dead) {
      const it = a.items.find(x => x.wrong);
      const m = D.GLASS[L.mCol[it.i]].name, h = D.GLASS[L.holeCol[it.hole]].name;
      say(`The ${m} marble dropped into the ${h} hole and jammed the box.`, 'Undo', undo, 8000);
      queue = []; levelBox();
      return;
    }
    if (isWon()) { queue = []; levelBox(); win(); return; }
    if (queue.length) tilt(queue.shift());
    else levelBox();
  }

  function announce(a) {
    const L = cur.L, parts = ['Tilted ' + DIR_WORDS[a.d] + '.'];
    for (const it of a.items) {
      if (it.hole < 0) continue;
      const m = D.GLASS[L.mCol[it.i]].name, h = D.GLASS[L.holeCol[it.hole]].name;
      parts.push(it.wrong ? `The ${m} marble fell into the ${h} hole.` : `The ${m} marble is home.`);
    }
    $('#live').textContent = parts.join(' ') + ' ' + homeText();
  }

  function homeText() {
    const L = cur.L, st = last();
    if (st.dead) return 'The box is jammed: undo the last tilt.';
    let home = 0;
    for (let i = 0; i < L.nM; i++) if (st.into[i] >= 0) home++;
    if (home === L.nM) return 'Every marble is home.';
    return L.nM === 1 ? 'The marble is still rolling about.' : `${home} of ${L.nM} marbles home.`;
  }

  function win() {
    won = true;
    const n = moves.length, best = prog.solved[cur.id];
    if (!best || n < best) prog.solved[cur.id] = n;
    if (n <= cur.par && !hinted) prog.clean[cur.id] = true;
    const fresh = !prog.finds.includes(cur.id);
    if (fresh) prog.finds.push(cur.id);
    save();
    S.chime();
    hideToast();
    renderAll();
    setTimeout(() => showReveal(n, fresh), 380);
  }

  function undo() {
    if (!cur) return;
    queue = [];
    if (anim) finishAnim();
    if (hist.length <= 1) return;
    hist.pop(); moves.pop();
    if (won) { won = false; hideReveal(); }
    hint = null;
    syncPins(); hideToast(); levelBox();
    renderAll(); save();
  }

  function restart() {
    if (!cur) return;
    queue = [];
    if (anim) finishAnim();
    if (hist.length <= 1 && !won) return;
    hist.length = 1; moves = []; won = false; hinted = false; hint = null;
    syncPins(); hideReveal(); hideToast(); levelBox();
    renderAll(); save();
  }

  function showHint() {
    if (!cur || won || making) return;
    queue = [];
    if (anim) finishAnim();
    const st = last();
    if (st.dead) { say('The box is jammed. Undo the last tilt first.', 'Undo', undo); return; }
    const path = B.solve(cur.L, st.p, st.fill, false, 100000);
    if (path === null) { say('There is no way to open it from here. Undo a few tilts, or start again.', 'Start again', restart, 8000); return; }
    if (!path || !path.length) return;
    hinted = true;
    hint = { d: path[0], until: performance.now() + 2600 };
    say(`Tilt it ${DIR_WORDS[path[0]]}. From here it opens in ${path.length} tilt${path.length === 1 ? '' : 's'}.`);
    dirty = true;
  }

  function nextBox() {
    const N = LEVELS.length, start = cur && cur.n ? cur.n : 0;
    for (let k = 1; k <= N; k++) { const n = ((start + k - 1) % N) + 1; if (!prog.solved['box:' + n]) return 'box:' + n; }
    return 'box:' + ((start % N) + 1);
  }

  function trinketFor(id) {
    const m = /^box:(\d+)$/.exec(id);
    return m ? T.make(id, T.KINDS[(+m[1] - 1) % T.KINDS.length]) : T.make(id);
  }

  // ---------------------------------------------------------------- the box tilting
  function tiltBox(d) {
    if (C.reducedMotion()) return;
    const a = 4.5, rx = d === 0 ? a : d === 2 ? -a : 0, ry = d === 1 ? a : d === 3 ? -a : 0;
    tiltEl.style.transition = 'transform 110ms ease-out';
    tiltEl.style.transform = `perspective(1200px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  }
  function levelBox(now) {
    tiltEl.style.transition = now ? 'none' : 'transform 280ms ease-in-out';
    tiltEl.style.transform = '';
  }
  function bump(d) {
    tiltBox(d);
    setTimeout(() => { if (!anim) levelBox(); }, 130);
  }

  // ---------------------------------------------------------------- drawing
  function relayout() {
    if (!cur || !fit) return;
    const narrow = W < 560;
    const top = Math.ceil($('.top').getBoundingClientRect().height) + 18;
    let g = D.layout(cur.L, W, H, { top, bottom: 22, side: narrow ? 8 : 18 });
    if ((W - (g.bw + 2 * g.fr)) / 2 < 140) g = D.layout(cur.L, W, H, { top, bottom: 90, side: narrow ? 8 : 18 });
    G = g;
    still = D.staticLayer(cur.L, G, dpr, cur.id);
    dirty = true;
  }

  function render() {
    const ctx = fit.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!cur || !G || !still) return;
    ctx.drawImage(still, 0, 0, W, H);
    const L = cur.L, cs = G.cs, R = cs * RADIUS;
    const base = anim ? anim.from : last();
    const at = [];
    for (let i = 0; i < L.np; i++) {
      const c = base.p[i];
      if (c >= 0) at[i] = { x: D.cellX(G, c), y: D.cellY(G, c), seat: 0 };
      else if (i < L.nM && base.into[i] >= 0) { const hc = L.holeCell[base.into[i]]; at[i] = { x: D.cellX(G, hc), y: D.cellY(G, hc), seat: 1 }; }
    }
    if (anim) for (const it of anim.items) {
      const p = at[it.i];
      if (!p) continue;
      p.x += B.DX[anim.d] * it.s * cs; p.y += B.DY[anim.d] * it.s * cs;
      if (it.hole >= 0 && it.s >= it.n) p.seat = C.clamp((anim.t - it.end) / SINK, 0, 1);
    }
    // marbles at rest in their holes, then pins, blocks and marbles on the floor
    const st = last();
    for (let i = 0; i < L.nM; i++) if (at[i] && at[i].seat >= 1) D.marble(ctx, at[i].x, at[i].y, R, L.mCol[i], mats[i], { seated: 1 });
    L.pins.forEach(([c, k], j) => D.pin(ctx, D.cellX(G, c), D.cellY(G, c), cs, k, pinVis[j]));
    for (let i = L.nM; i < L.np; i++) if (at[i]) D.block(ctx, at[i].x, at[i].y, cs, cur.id + ':' + i);
    const floor = [];
    for (let i = 0; i < L.nM; i++) if (at[i] && at[i].seat < 1) floor.push(i);
    floor.sort((a, b) => at[a].y - at[b].y);
    for (const i of floor) D.marble(ctx, at[i].x, at[i].y, R, L.mCol[i], mats[i], { seated: at[i].seat });
    // a jammed hole gets a red ring
    if (!anim && st.dead) {
      for (let i = 0; i < L.nM; i++) {
        const h = st.into[i];
        if (h < 0 || L.holeCol[h] === L.mCol[i]) continue;
        const x = D.cellX(G, L.holeCell[h]), y = D.cellY(G, L.holeCell[h]);
        ctx.strokeStyle = 'rgba(214, 48, 36, 0.9)'; ctx.lineWidth = Math.max(2, cs * 0.06);
        ctx.setLineDash([cs * 0.08, cs * 0.06]);
        ctx.beginPath(); ctx.arc(x, y, cs * 0.47, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (hint) {
      const t = performance.now();
      if (t > hint.until) hint = null;
      else D.chevron(ctx, G, hint.d, 0.55 + 0.45 * Math.sin(t / 140), '#ffd27a');
    } else if (hover >= 0 && !anim && !won) D.chevron(ctx, G, hover, 0.55);
  }

  // ---------------------------------------------------------------- panels
  function renderStatus() {
    if (!cur) return;
    const n = moves.length;
    $('#title').innerHTML = `${C.esc(cur.chip)} · <b>${n}</b> tilt${n === 1 ? '' : 's'} · par ${cur.par}`;
    $('#undo').disabled = hist.length <= 1;
    $('#restart').disabled = hist.length <= 1 && !won;
    $('#hint').disabled = won;
  }

  function renderInfo() {
    if (!cur) return;
    const L = cur.L;
    $('#info-title').textContent = cur.title;
    const art = { easy: 'An easy', medium: 'A middling', hard: 'A hard' }[cur.level];
    $('#info-sub').textContent = cur.n ? `${cur.shelf}, ${L.w} by ${L.h}` : `${art} box made from a word, ${L.w} by ${L.h}`;
    $('#info-blurb').textContent = cur.n ? cur.blurb : features(L);
    const best = prog.solved[cur.id];
    $('#stats').innerHTML = `<div><b>${moves.length}</b><span>tilts</span></div><div><b>${cur.par}</b><span>par</span></div><div><b>${best || '–'}</b><span>your best</span></div>`;
    $('#home').textContent = won ? 'Open. Every marble is home.' : homeText();
  }

  function renderShelves() {
    $('#shelves').innerHTML = CAMP.SHELVES.map((sh, k) => {
      const btns = [];
      CAMP.BOXES.forEach((b, i) => {
        if (b.shelf !== k) return;
        const n = i + 1, id = 'box:' + n, s = prog.solved[id], par = LEVELS[i][1];
        const label = `Box ${n}: ` + (s ? `opened in ${s} tilt${s === 1 ? '' : 's'}, par ${par}` : `not opened yet, par ${par}`);
        const cls = (s ? 'solved' : '') + (prog.clean[id] ? ' clean' : '');
        btns.push(`<button class="${cls}" data-box="${n}" title="${label}" aria-label="${label}"${cur && cur.id === id ? ' aria-current="true"' : ''}>${n}</button>`);
      });
      return `<div class="shelf"><h3>${C.esc(sh.name)}</h3><div class="boxes">${btns.join('')}</div></div>`;
    }).join('');
  }

  function renderWords() {
    $('#words').innerHTML = prog.words.map(w => {
      const s = prog.solved[w.id];
      const label = `“${w.word}”, ${LEVEL_WORDS[w.level]}` + (s ? `, opened in ${s}` : '');
      return `<li><button data-word="${C.esc(w.id)}" class="${s ? 'solved' : ''}" title="${C.esc(label)}"${cur && cur.id === w.id ? ' aria-current="true"' : ''}>${C.esc(w.word)} <span class="muted small">${LEVEL_WORDS[w.level]}</span></button></li>`;
    }).join('');
  }

  function renderFinds() {
    const el = $('#finds');
    $('#finds-none').hidden = prog.finds.length > 0;
    if (el.childElementCount === prog.finds.length && el.dataset.n === String(prog.finds.length)) return;
    el.innerHTML = '';
    for (const id of prog.finds) {
      const t = trinketFor(id);
      const c = document.createElement('canvas');
      c.width = c.height = 104;
      c.title = t.name;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', t.name);
      c.tabIndex = 0;
      T.draw(c.getContext('2d'), t, 52, 52, 82);
      const show = () => { $('#found-name').textContent = t.name + (id.startsWith('box:') ? `, from box ${id.slice(4)}.` : ', from a box made from a word.'); };
      c.addEventListener('click', show);
      c.addEventListener('focus', show);
      el.appendChild(c);
    }
    el.dataset.n = String(prog.finds.length);
  }

  function renderAll() {
    renderStatus(); renderInfo(); renderShelves(); renderWords(); renderFinds();
    dirty = true;
  }

  function showReveal(n, fresh) {
    if (!won) return;
    const t = trinketFor(cur.id), rc = $('#rv-canvas'), ctx = rc.getContext('2d');
    ctx.clearRect(0, 0, rc.width, rc.height);
    T.draw(ctx, t, rc.width / 2, rc.height / 2, rc.width * 0.78);
    $('#rv-name').textContent = t.name;
    let text = n <= cur.par ? `Opened in ${n} tilt${n === 1 ? '' : 's'}, the fewest it can be done in.` : `Opened in ${n} tilts. It can be done in ${cur.par}.`;
    if (hinted) text += ' With a hint.';
    if (!fresh) text += ' You found this one before.';
    $('#rv-text').textContent = text;
    const nx = nextBox();
    $('#rv-next').textContent = cur.n ? 'Box ' + nx.slice(4) : 'Back to the shelves';
    $('#reveal').hidden = false;
    $('#rv-next').focus({ preventScroll: true });
  }
  function hideReveal() { $('#reveal').hidden = true; }

  let toastTimer = 0;
  function say(text, label, action, ms) {
    const el = $('#toast');
    el.textContent = '';
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);
    if (label) {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => { hideToast(); action(); });
      el.appendChild(b);
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    if (ms !== 0) toastTimer = setTimeout(hideToast, ms || 5000);
  }
  function hideToast() { clearTimeout(toastTimer); $('#toast').hidden = true; }

  // ---------------------------------------------------------------- boxes from words
  function makeWordBox(word, level) {
    word = String(word || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
    if (!word || making) return;
    const id = 'word:' + level + ':' + word;
    if (prog.words.some(w => w.id === id)) { openBox(id); return; }
    const gen = B.generator(word + ':' + level, B.recipeFor(word, level));
    making = { gen, id };
    $('#make').disabled = true;
    say(`Making a box from “${word}”…`, null, null, 0);
    const tick = () => {
      if (!making || making.gen !== gen) return;
      const t0 = performance.now();
      let r = null;
      try {
        while (performance.now() - t0 < 16) { r = gen.next(); if (r.done) break; }
      } catch (e) { r = { done: true, value: null }; }
      if (r && !r.done) {
        if (r.value && r.value.phase === 'anneal') say(`Making a box from “${word}”… ${Math.round((100 * r.value.it) / r.value.iters)}%`, null, null, 0);
        setTimeout(tick, 0);
        return;
      }
      making = null;
      $('#make').disabled = false;
      const g = r && r.value;
      if (!g) { say(`No box would come out of “${word}”. Try another word.`); return; }
      prog.words = [{ id, word, level, code: g.code, par: g.a.len }].concat(prog.words.filter(w => w.id !== id)).slice(0, 10);
      hideToast();
      openBox(id);
      say(`A box from “${word}”. It opens in ${g.a.len} tilts.`);
    };
    setTimeout(tick, 30);
  }

  // ---------------------------------------------------------------- input
  function dirAt(clientX, clientY) {
    if (!G) return -1;
    const r = stage.getBoundingClientRect();
    const nx = (clientX - r.left - G.cx) / (G.bw / 2 + G.fr), ny = (clientY - r.top - G.cy) / (G.bh / 2 + G.fr);
    const m = Math.max(Math.abs(nx), Math.abs(ny));
    if (m > 1.5 || m < 0.12) return -1;
    return Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 1 : 3) : ny > 0 ? 2 : 0;
  }

  let down = null;
  cv.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, fired: false };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cv.addEventListener('pointermove', e => {
    if (down && !down.fired) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 28) { down.fired = true; tilt(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); }
    }
    if (e.pointerType === 'mouse') {
      const d = dirAt(e.clientX, e.clientY);
      if (d !== hover) { hover = d; dirty = true; cv.style.cursor = d >= 0 ? 'pointer' : 'default'; }
    }
  });
  cv.addEventListener('pointerup', e => {
    if (!down) return;
    const fired = down.fired;
    down = null;
    if (fired) return;
    const d = dirAt(e.clientX, e.clientY);
    if (d >= 0) tilt(d);
  });
  cv.addEventListener('pointercancel', () => { down = null; });
  cv.addEventListener('pointerleave', () => { if (hover !== -1) { hover = -1; dirty = true; } });

  document.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.metaKey || e.altKey) return;
    const k = e.key;
    if (e.ctrlKey) { if (k === 'z' || k === 'Z') { undo(); e.preventDefault(); } return; }
    if (k === 'Escape') {
      if (!$('#reveal').hidden) { hideReveal(); e.preventDefault(); }
      return;
    }
    if ((k === 'Enter' || k === ' ') && e.target.closest && e.target.closest('button, a, canvas[tabindex]')) return;
    const dirs = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
    if (k in dirs) { if (!won) tilt(dirs[k]); e.preventDefault(); return; }
    if (k === 'z' || k === 'Z' || k === 'u' || k === 'U' || k === 'Backspace') { undo(); e.preventDefault(); }
    else if (k === 'r' || k === 'R') restart();
    else if (k === 'h' || k === 'H') showHint();
    else if ((k === 'n' || k === 'N' || k === 'Enter') && won) openBox(nextBox());
  });

  document.querySelectorAll('.pad button').forEach(b => b.addEventListener('click', () => tilt(+b.dataset.dir)));
  $('#undo').addEventListener('click', undo);
  $('#restart').addEventListener('click', restart);
  $('#hint').addEventListener('click', showHint);
  $('#sound').addEventListener('click', () => {
    prog.sound = !prog.sound;
    S.on = prog.sound;
    $('#sound').setAttribute('aria-pressed', String(prog.sound));
    save();
  });
  $('#rv-next').addEventListener('click', () => openBox(nextBox()));
  $('#rv-again').addEventListener('click', restart);
  $('#rv-close').addEventListener('click', () => { hideReveal(); say('Open. Pick another box from the shelves, or start this one again.', 'Next box', () => openBox(nextBox()), 7000); });
  $('#shelves').addEventListener('click', e => { const b = e.target.closest('button[data-box]'); if (b) openBox('box:' + b.dataset.box); });
  $('#words').addEventListener('click', e => { const b = e.target.closest('button[data-word]'); if (b) openBox(b.dataset.word); });
  $('#wordform').addEventListener('submit', e => { e.preventDefault(); makeWordBox($('#word').value, $('#level').value); });

  // ---------------------------------------------------------------- start
  S.on = prog.sound;
  $('#sound').setAttribute('aria-pressed', String(prog.sound));
  fit = C.fitCanvas(cv, { maxDpr: 2, onResize: (w, h, d) => { W = w; H = h; dpr = d; relayout(); } });
  W = fit.w; H = fit.h; dpr = fit.dpr;
  let topH = 0;
  new ResizeObserver(() => { const h = Math.ceil($('.top').getBoundingClientRect().height); if (h !== topH) { topH = h; relayout(); } }).observe($('.top'));
  openBox(prog.at, prog.moves);
  if (!prog.seen) say('Tilt the box with the arrow keys, a swipe, or a click near one of its edges. Roll the marble into its hole.', null, null, 0);
  C.loop(dt => {
    update(dt);
    if (dirty) {
      dirty = false;
      try { render(); } catch (e) { const ctx = fit.ctx; cv.width = cv.width; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); console.error(e); }
    }
  });
  const flush = () => { if (cur) save(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  window.puzzlebox = {
    get state() { return { id: cur && cur.id, moves: moves.slice(), won, dead: last() && last().dead, anim: !!anim }; },
    tilt, undo, restart, hint: showHint, open: openBox, make: makeWordBox,
    solve: () => B.solve(cur.L, last().p, last().fill, last().dead),
    finish: () => { while (anim) finishAnim(); },
  };
})();
