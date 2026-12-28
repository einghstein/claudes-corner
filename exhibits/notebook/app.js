/* The notebook itself: builds the pages from pages.js, turns them (buttons, keys, tabs, or by
   dragging the paper), runs only the drawing that is open, draws the room across a spread, and
   lets you pick up a pencil. On narrow screens each spread is one long sheet instead. */
(function () {
  'use strict';
  const C = window.Corner, D = document, root = D.documentElement, $ = s => D.querySelector(s), Marks = window.Marks, Sketch = window.Sketch;
  const PAGES = window.NOTEBOOK, reduced = C.reducedMotion(), narrowQ = matchMedia('(max-width: 899px), (max-height: 559px)');
  const book = $('#book'), host = $('#spreads'), tabs = $('#tabs'), live = $('#live'), prev = $('#prev'), next = $('#next'), pick = $('#pick'), pencil = $('#pencil');
  let W = 420, narrow = narrowQ.matches, at = 0, turn = null, raf = 0;
  const make = (tag, cls, html) => { const e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const later = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 300));
  const numbers = i => [2 * i - 2, 2 * i - 1], indexOf = id => PAGES.findIndex(p => p.id === id);
  const RULES = ['M2 6.2C40 2.6 88 7.6 128 4.2S186 3 198 5.6', 'M2 4C36 6.8 76 2.2 120 5.2S180 6.6 198 3.4', 'M2 5.6C52 3 96 3.6 134 6.2S184 4.6 198 4'];
  const underline = i => `<svg class="under" viewBox="0 0 200 9" preserveAspectRatio="none" aria-hidden="true"><path d="${RULES[i % 3]}"/></svg>`;
  const sheet = (page, html) => { const d = make('div', 'sheet', html); page.append(d); return d; };

  // ------------------------------------------------------------------ what goes on the pages
  function drawing(d) {
    return `<h3 class="head">${d.head}</h3><div class="sketch"><div class="stage" style="--ar:${(400 / Sketch.height(d.draw)).toFixed(4)}"><canvas role="img" aria-label="${d.head}"></canvas></div><div class="tools"></div><p class="say" aria-live="polite"></p></div>`
      + (d.open ? `<a class="open" data-exhibit="${d.at || d.id}" href="../${d.at || d.id}/index.html">Open ${d.open}</a>` : '');
  }
  function chapter(s) {
    const d = s.def, v = d.view;
    sheet(s.L, (d.date ? `<p class="date">${d.date}</p>` : '') + (v ? `<canvas class="view" style="aspect-ratio:${v[2]}/${v[3]}" aria-hidden="true"></canvas>` : '') + `<h2>${d.heading || d.title}${underline(s.i)}</h2>`
      + (d.text || []).map(t => `<p>${t}</p>`).join('') + (d.list ? `<ul class="slips">${d.list.map(t => `<li>${t}</li>`).join('')}</ul>` : '')
      + (d.wrong ? `<aside class="wrong"><h3>What went wrong</h3><p>${d.wrong}</p></aside>` : ''));
    sheet(s.R, drawing(d));
  }
  const special = {
    cover(s) { s.R.classList.add('cover'); s.R.append(make('div', 'label', '<b>Notebook</b><span>Claude</span>'), make('i', 'band')); },
    inside(s) {
      s.L.classList.add('endpaper'); s.L.append(make('canvas', 'pattern'), make('div', 'plate', '<p>This is Claude’s notebook.</p><p>If found, please put it back in the drawer.</p>'));
      const d = s.def, items = PAGES.map((p, i) => (i < 2 ? '' : `<li><button type="button" data-go="${i}"><canvas aria-hidden="true"></canvas><span>${p.id === 'yours' ? 'Not yet, and a page for you' : p.heading || p.title}</span><i></i><b>${numbers(i)[0]}</b></button></li>`)).join('');
      sheet(s.R, `<p class="date">${d.date}</p><h2>${d.heading}${underline(1)}</h2><p>${d.text[0]}</p><ol class="contents">${items}</ol><p class="foot">${d.foot}</p>`);
      s.R.querySelectorAll('[data-go]').forEach(b => { window.Icons.draw(PAGES[b.dataset.go].id, b.querySelector('canvas'), 22, inkOf(PAGES[b.dataset.go])); b.addEventListener('click', () => go(+b.dataset.go)); });
    },
    room(s) {
      const d = s.def; s.L.append(make('canvas', 'half')); s.R.append(make('canvas', 'half'));
      sheet(s.L, `<h2>${d.heading}${underline(2)}</h2>`); const list = PAGES.map((p, i) => (p.view ? `<li><button type="button" data-go="${i}">${p.title}</button></li>` : '')).join('');
      sheet(s.R, `<p class="foot wide-only">${d.note}</p><p class="narrow-only">I drew it in shapes first. This is the same room in pencil. Its things have pages of their own:</p><ul class="things narrow-only">${list}</ul>`);
      s.R.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(+b.dataset.go)));
      // names written next to the things, where the room itself has them
      for (const [id, x, y] of [['paintings', 1112, 134], ['terrarium', 300, 342], ['globe', 566, 330], ['telescope', 990, 424], ['musicbox', 1340, 408], ['lanterns', 946, 735], ['puzzlebox', 1359, 224], ['radio', 1500, 372], ['aquarium', 1130, 556], ['garden', 1370, 640], ['games', 178, 670]]) {
        const i = indexOf(id), b = make('button', 'name', PAGES[i].title); b.type = 'button'; b.dataset.x = x; b.dataset.y = y; b.style.setProperty('--c', `var(--p-${PAGES[i].color})`); b.addEventListener('click', () => go(i)); (x < 800 ? s.L : s.R).append(b);
      }
    },
    yours(s) {
      const d = s.def; sheet(s.L, `<h2>${d.heading}${underline(s.i)}</h2><ul class="todo">${d.todo.map(([t, done]) => `<li class="${done ? 'done' : ''}"><i></i><span>${t}</span></li>`).join('')}</ul><p class="after">I tick things off as I go. The rest of the room is on its pages, and the journal behind it all is a plain text file called JOURNAL.md.</p>`);
      sheet(s.R, `<h3 class="head">${d.head}</h3><p class="soft">Draw whatever you like. It stays in this browser.</p><div class="tray-here"></div><div class="yours-box"></div>`);
    },
  };
  function inkOf(p) { return { soft: 'lead' }[p.color] || p.color || 'lead'; }

  function edge(dir) {
    const b = make('button', 'edge'); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
    b.addEventListener('pointerdown', e => grip(e, dir));
    return b;
  }
  const spreads = PAGES.map((def, i) => {
    const el = make('section', 'spread s-' + def.id), L = make('article', 'page left'), R = make('article', 'page right'), s = { def, i, el, L, R, sketch: null };
    el.setAttribute('aria-label', def.title); el.style.setProperty('--c', `var(--p-${def.color || 'soft'})`);
    if (def.id !== 'cover') el.append(L); el.append(R);
    if (special[def.id]) special[def.id](s); else chapter(s);
    if (i > 1) L.append(make('b', 'no', String(numbers(i)[0]))); if (i > 0) R.append(make('b', 'no', String(numbers(i)[1])));
    for (const p of [L, R]) p.append(p.shade = make('i', 'shade'));
    if (i > 0) L.append(edge(-1)); if (i < PAGES.length - 1) R.append(edge(1));
    el.inert = true; host.append(el);
    return s;
  });
  const LAST = spreads.length - 1;
  const cardboard = side => book.querySelector('.board.' + side), stack = side => book.querySelector('.stack.' + side);

  // ------------------------------------------------------------------ the room, in pencil
  const room = {
    s: spreads[indexOf('room')], jobs: null, n: 0, raf: 0, size: '',
    // the whole room fits across both pages, or across one sheet when narrow
    setup() {
      const cs = [...this.s.el.querySelectorAll('canvas.half')], [a, b] = cs, r = a.getBoundingClientRect(), key = [Math.round(r.width), Math.round(r.height), narrow].join();
      if (key === this.size || r.width < 10) return false;
      this.size = key; const dpr = Math.min(2, window.devicePixelRatio || 1), U = 400, u = r.width * dpr / U, h = r.height * dpr / u, both = narrow ? U : U * 2, k = both * (narrow ? 1 : 0.956) / 1600, x0 = -(both - 1600 * k) / 2 / k, y0 = narrow ? 0 : -(h * 0.128) / k;
      this.place = { k, x0, y0, h, U };
      this.jobs = (narrow ? [a] : cs).map((c, i) => {
        c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); const P = window.Pencil.create(window.Pencil.on(c)); P.ctx.setTransform(u, 0, 0, u, 0, 0); P.begin(u, 0);
        return window.RoomDraw.steps(P, { x: x0 + i * U / k, y: y0, k }, U, h);
      });
      if (narrow) { b.width = b.height = 1; }
      this.s.el.querySelectorAll('.name').forEach(q => { const px = (q.dataset.x - x0) * k; q.style.left = (px % U) / U * 100 + '%'; q.style.top = (q.dataset.y - y0) * k / h * 100 + '%'; });
      return true;
    },
    upto(n) { n = Math.min(n, this.jobs[0].length); for (; this.n < n; this.n++) for (const j of this.jobs) j[this.n](); this.s.el.classList.toggle('drawn', this.n >= this.jobs[0].length); },
    all() { this.upto(1e9); },
    peek() { if (this.setup()) { const seen = this.seen; this.n = 0; if (seen || reduced) this.all(); } },
    show() {
      this.peek(); if (!this.jobs || this.n >= this.jobs[0].length) return;
      const N = this.jobs[0].length, n0 = this.n; let t0 = 0; this.seen = true;
      const tick = now => { if (!t0) t0 = now; const u = Math.min(1, (now - t0) / 6500); this.upto(Math.max(this.n + 1, n0 + Math.round((N - n0) * (u * 0.65 + u * u * 0.35)))); if (this.n < N) this.raf = requestAnimationFrame(tick); };
      this.raf = requestAnimationFrame(tick);
    },
    hide() { cancelAnimationFrame(this.raf); if (this.seen && this.jobs) this.all(); },
  };

  // ------------------------------------------------------------------ getting a spread ready, and running it
  function prepare(i) {
    const s = spreads[i]; if (!s) return;
    if (s.def.draw && !s.sketch) s.sketch = Sketch.mount(s.def.draw, s.R.querySelector('.sketch'));
    if (s.def.view) vignette(s);
    if (s.def.id === 'inside') endpaper(s);
    if (s.def.id === 'room') room.peek();
    if (!narrow) for (const p of [s.L, s.R]) if (Marks.has(keyOf(s, p))) Marks.sheet(p, keyOf(s, p));
    if (s.def.id === 'yours') Marks.sheet(s.R.querySelector('.yours-box'), 'yours.R');
  }
  const keyOf = (s, p) => s.def.id + (p === s.L ? '.L' : '.R');
  function vignette(s) {
    const c = s.L.querySelector('.view'), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(r.width * dpr); if (w < 8 || s.view === w) return;
    s.view = w; const v = s.def.view, U = 150, k = U / v[2], h = v[3] * k, u = w / U; c.width = w; c.height = Math.round(h * u);
    const P = window.Pencil.create(window.Pencil.on(c)); P.ctx.setTransform(u, 0, 0, u, 0, 0); P.begin(u, 0); for (const f of window.RoomDraw.steps(P, { x: v[0], y: v[1], k }, U, h)) f();
  }
  function endpaper(s) {
    const c = s.L.querySelector('.pattern'), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(r.width * dpr); if (w < 8 || s.view === w) return;
    s.view = w; c.width = w; c.height = Math.round(r.height * dpr); const x = window.Pencil.on(c), P = window.Pencil.create(x), u = w / 400, q = C.rng('endpaper'), names = window.Icons.names.filter(n => !['inside', 'mistakes', 'room'].includes(n));
    P.begin(u, 0); const rows = Math.ceil(c.height / u / 62); let k = 0;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) { x.setTransform(u, 0, 0, u, 0, 0); x.translate(i * 66 + (j % 2) * 33 + q.float(-4, 4) + 12, j * 62 + q.float(-4, 4) + 10); x.translate(20, 20); x.rotate(q.float(-0.45, 0.45)); x.scale(0.94, 0.94); x.translate(-20, -20); window.Icons.on(P, names[(k++ * 5 + j) % names.length], 'lead'); }
  }
  let watch = null;
  function start(i) {
    const s = spreads[i]; prepare(i);
    if (s.def.id === 'room') room.show();
    if (!s.sketch) return;
    if (!narrow) { s.sketch.show(); return; }
    // on a long sheet the drawing may be further down: run it only while it can be seen
    s.sketch.show(); s.sketch.hide();
    watch = new IntersectionObserver(es => { for (const e of es) (e.isIntersecting ? s.sketch.show() : s.sketch.hide()); }, { root: s.el, rootMargin: '40px' }); watch.observe(s.sketch.canvas);
  }
  function leave(i) { const s = spreads[i]; if (watch) { watch.disconnect(); watch = null; } if (s.sketch) s.sketch.hide(); if (s.def.id === 'room') room.hide(); }
  // one still picture of a drawing, so that it is there while its page turns
  function still(i) { const s = spreads[i]; prepare(i); if (s.sketch) { s.sketch.show(); s.sketch.hide(); } }

  // ------------------------------------------------------------------ turning
  const shift = p => (narrow ? 0 : -W / 2 * p);          // a closed book sits in the middle
  const bookAt = x => { book.style.transform = x ? `translateX(${x.toFixed(1)}px)` : ''; };
  function begin(to) {
    const from = at, dir = to > from ? 1 : -1, A = spreads[from], B = spreads[to];
    leave(from); if (narrow) B.el.scrollTop = 0; still(to);
    turn = narrow ? { from, to, dir, p: 0, a: dir > 0 ? A.el : B.el } : { from, to, dir, p: 0, a: dir > 0 ? A.R : A.L, b: dir > 0 ? B.L : B.R, over: dir > 0 ? A.L : A.R, bare: dir > 0 ? B.R : B.L, cover: from === 0 ? 1 : to === 0 ? -1 : 0 };
    A.el.classList.add('on'); B.el.classList.add('on'); root.classList.add('turning');
    if (narrow) turn.a.classList.add('lifted'); else { turn.a.classList.add('lifted'); turn.b.classList.add('lifted'); }
    pose();
  }
  function pose() {
    const t = turn, p = t.p, up = Math.sin(p * Math.PI);
    if (narrow) { const q = t.dir > 0 ? p : 1 - p; t.a.style.transform = `perspective(1500px) rotateY(${(-104 * q).toFixed(2)}deg)`; t.a.style.opacity = String(1 - C.smoothstep(0.82, 1, q)); return; }
    // both sides of one leaf, hinged at the spine; a little askew, as if pulled by a corner
    const th = 180 * p, per = `perspective(${Math.round(W * 6.5)}px) `, sk = 2.3 * up, d = t.dir;
    t.a.style.transform = `${per}rotateY(${(-d * th).toFixed(2)}deg) skewY(${(-d * sk).toFixed(2)}deg)`;
    t.b.style.transform = `${per}rotateY(${(d * (180 - th)).toFixed(2)}deg) skewY(${(d * sk).toFixed(2)}deg)`;
    const dark = (el, v) => { el.shade.style.opacity = v.toFixed(3); };
    dark(t.a, up * 0.62); dark(t.b, up * 0.42); dark(t.bare, C.clamp(1 - p * 1.25, 0, 1) * 0.6 * Math.min(1, p * 8)); dark(t.over, C.clamp((p - 0.35) * 1.2, 0, 0.55));
    if (t.cover) {
      const open = t.cover > 0 ? p : 1 - p; bookAt(shift(1 - open));
      const b = cardboard('left'); b.style.visibility = 'visible'; b.style.transform = `${per}rotateY(${(180 - 180 * open).toFixed(2)}deg)`; stack('left').style.opacity = open > 0.98 ? '' : '0';
    }
  }
  function run(target) {
    cancelAnimationFrame(raf);
    const t = turn, p0 = t.p, ms = (narrow ? 420 : 680) * Math.max(0.3, Math.abs(target - p0)); let t0 = 0;
    const tick = now => {
      if (turn !== t) return; if (!t0) t0 = now;
      const u = Math.min(1, (now - t0) / ms), e = p0 > 0.02 && p0 < 0.98 ? 1 - Math.pow(1 - u, 3) : u < 0.5 ? 2 * u * u : 1 - Math.pow(2 - 2 * u, 2) / 2;
      t.p = p0 + (target - p0) * e; pose();
      if (u < 1) raf = requestAnimationFrame(tick); else end(target === 1);
    };
    raf = requestAnimationFrame(tick);
    setTimeout(() => { if (turn === t && !t.held) end(target === 1); }, ms + 700);       // if the page isn't being painted
  }
  function end(done) {
    cancelAnimationFrame(raf); const t = turn; if (!t) return; turn = null; root.classList.remove('turning');
    for (const p of [t.a, t.b, t.over, t.bare]) if (p) { p.classList.remove('lifted'); p.style.transform = p.style.opacity = ''; if (p.shade) p.shade.style.opacity = ''; }
    const b = cardboard('left'); b.style.transform = b.style.visibility = ''; stack('left').style.opacity = '';
    if (done) at = t.to;
    arrive();
  }
  function go(to) {
    to = C.clamp(to, 0, LAST); if (turn) end(true); if (to === at) return;
    begin(to); if (reduced) end(true); else run(1);
  }
  function arrive() {
    const s = spreads[at], d = s.def, [l, r] = numbers(at);
    spreads.forEach((q, i) => { q.el.classList.toggle('on', i === at); q.el.inert = i !== at; });
    root.classList.toggle('closed', at === 0); bookAt(at === 0 ? shift(1) : 0);
    prev.disabled = at === 0; next.disabled = at === LAST;
    tabs.querySelectorAll('button').forEach(b => { const i = +b.dataset.go; b.classList.toggle('passed', i < at); if (i === at) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    stack('left').style.setProperty('--n', Math.round(1 + 7 * at / LAST)); stack('right').style.setProperty('--n', Math.round(1 + 7 * (1 - at / LAST)));
    Marks.open(narrow ? (d.id === 'yours' ? ['yours.R'] : []) : [keyOf(s, s.L), keyOf(s, s.R)]); dress();
    live.textContent = at === 0 ? 'The cover' : at === 1 ? 'Contents' : `${d.title}, pages ${l} and ${r}`;
    C.store.set('notebook:at', d.id);
    start(at); later(() => { if (!turn) prepare(at + 1); }); later(() => { if (!turn && at > 1) prepare(at - 1); });
  }

  // ---- by hand: the edge of a page follows the pointer
  function grip(e, dir) {
    if (e.button || narrow) return;
    if (turn) end(true); const to = at + dir; if (to < 0 || to > LAST) return;
    const el = e.currentTarget, id = e.pointerId, x0 = e.clientX; let moved = false, lx = x0, lt = e.timeStamp, v = 0;
    try { el.setPointerCapture(id); } catch (x) { /* ignore */ } e.preventDefault();
    const move = q => {
      if (q.pointerId !== id) return; if (!moved && Math.abs(q.clientX - x0) < 6) return;
      if (!moved) { moved = true; if (!reduced) { begin(to); turn.held = true; } }
      const dt = q.timeStamp - lt; if (dt > 0) { v = v * 0.6 + (q.clientX - lx) / dt * 0.4; lx = q.clientX; lt = q.timeStamp; }
      if (reduced || !turn) return;
      const r = book.getBoundingClientRect(), c = (q.clientX - (r.left + r.width / 2)) / W; turn.p = Math.acos(C.clamp(c * dir, -1, 1)) / Math.PI; pose();
    };
    const up = q => {
      if (q.pointerId !== id) return; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      if (!moved) { if (q.type === 'pointerup') go(to); return; } if (reduced) { go(to); return; } if (!turn) return;
      turn.held = false; const flick = -v * dir; run(q.type === 'pointerup' && (flick > 0.35 || (turn.p > 0.4 && flick > -0.35)) ? 1 : 0);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  // ---- on narrow screens: a sideways swipe on the paper
  host.addEventListener('pointerdown', e => {
    if (!narrow || e.pointerType === 'mouse' || turn || e.target.closest('canvas:not(.view):not(.half), input, button, a, label, .tools')) return;
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY; let dir = 0, v = 0, lx = x0, lt = e.timeStamp;
    const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    const move = q => {
      if (q.pointerId !== id) return; const dx = q.clientX - x0, dy = q.clientY - y0;
      if (!dir) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { off(); return; } if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.4) return; const d = dx < 0 ? 1 : -1; if (at + d < 0 || at + d > LAST) { off(); return; } dir = d; if (!reduced) { begin(at + dir); turn.held = true; } }
      const dt = q.timeStamp - lt; if (dt > 0) { v = v * 0.6 + (q.clientX - lx) / dt * 0.4; lx = q.clientX; lt = q.timeStamp; }
      if (turn) { turn.p = C.clamp(-dx * dir / (innerWidth * 0.8), 0, 1); pose(); }
    };
    const up = q => { if (q.pointerId !== id) return; off(); if (!dir) return; if (reduced) { go(at + dir); return; } if (!turn) return; turn.held = false; const flick = -v * dir; run(flick > 0.3 || (turn.p > 0.35 && flick > -0.3) ? 1 : 0); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });

  // ------------------------------------------------------------------ the pencil
  function dress() {
    const s = spreads[at], on = Marks.picked && !narrow && at > 0;
    root.classList.toggle('penning', on); pick.setAttribute('aria-pressed', on); pick.hidden = narrow || at === 0 || s.def.id === 'yours'; pencil.hidden = on || at === 0;
    if (on) for (const p of [s.L, s.R]) if (!(s.def.id === 'yours' && p === s.R)) Marks.sheet(p, keyOf(s, p));
    // on the page that is yours the pencils are always out
    root.classList.toggle('tray-out', on || s.def.id === 'yours'); Marks.refresh();
  }
  const usePencil = on => { Marks.pick(on); dress(); };
  pick.addEventListener('click', () => usePencil(!Marks.picked)); pencil.innerHTML = window.Desk.PENCIL; pencil.addEventListener('click', () => usePencil(true));
  $('#table').insertAdjacentHTML('beforebegin', `<div id="mug" aria-hidden="true">${window.Desk.MUG}</div>`);

  // ------------------------------------------------------------------ tabs, buttons, keys
  PAGES.forEach((p, i) => {
    if (i < 2) return;
    const b = make('button', '', '<canvas aria-hidden="true"></canvas>'); b.type = 'button'; b.dataset.go = i; b.dataset.name = p.title; b.setAttribute('aria-label', p.title); b.style.setProperty('--i', i - 2); b.style.setProperty('--c', `var(--p-${p.color})`);
    window.Icons.draw(p.id, b.firstChild, 21, 'lead'); b.addEventListener('click', () => go(i)); tabs.append(b);
  });
  tabs.style.setProperty('--of', PAGES.length - 2);
  // a page takes a moment to draw, so start when the pointer reaches the button for it
  D.querySelectorAll('[data-go], .name').forEach(b => { const i = b.dataset.go ? +b.dataset.go : indexOf(PAGES.find(p => p.title === b.textContent).id); b.addEventListener('pointerenter', () => { if (!turn && i !== at) setTimeout(() => { if (!turn && b.matches(':hover')) prepare(i); }, 40); }); });
  prev.addEventListener('click', () => go((turn ? turn.to : at) - 1)); next.addEventListener('click', () => go((turn ? turn.to : at) + 1)); $('#index').addEventListener('click', () => go(1));
  D.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { if ((Marks.picked || spreads[at].def.id === 'yours') && Marks.undo()) e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea')) return;
    const to = turn ? turn.to : at, k = { ArrowRight: to + 1, PageDown: narrow ? null : to + 1, ArrowLeft: to - 1, PageUp: narrow ? null : to - 1, Home: 1, End: LAST }[e.key];
    if (k == null) return; e.preventDefault(); go(k);
  });
  D.addEventListener('click', e => {
    const a = e.target.closest('a[data-exhibit]'); if (!a) return;
    const note = spreads[at].def.leave; if (note) C.store.set(note[0], Object.assign(C.store.get(note[0], {}), note[1]));
    if (!C.embedded) return;
    e.preventDefault(); try { window.parent.postMessage({ type: 'corner-open', id: a.dataset.exhibit }, '*'); } catch (x) { /* ignore */ }
  });

  // ------------------------------------------------------------------ sizes
  function measure() {
    const was = narrow; narrow = narrowQ.matches; root.classList.toggle('narrow', narrow);
    const short = !narrow && innerHeight < 690; root.classList.toggle('short', short);
    if (!narrow) { W = Math.floor(Math.min(720, (innerHeight - (short ? 66 : 88)) * 0.75, (innerWidth - 92) / 2)); root.style.setProperty('--w', W + 'px'); root.style.setProperty('--h', Math.round(W / 0.75) + 'px'); }
    const margin = (innerWidth - 2 * W) / 2; root.classList.toggle('roomy', !narrow && margin > 190); root.classList.toggle('cosy', !narrow && margin > 118); root.style.setProperty('--margin', margin + 'px');
    const home = narrow ? $('.s-yours .tray-here') : $('#tray-home'); if (Marks.tray.parentNode !== home) home.append(Marks.tray);
    return was !== narrow;
  }
  let settle = 0;
  addEventListener('resize', () => { if (turn) end(true); const other = measure(); clearTimeout(settle); if (other || at === 0) { leave(at); arrive(); } settle = setTimeout(() => { window.Desk.draw($('#desk')); prepare(at); if (spreads[at].def.id === 'room') room.show(); }, 220); });
  C.onTheme(() => window.Desk.draw($('#desk')));

  // ------------------------------------------------------------------ open it
  measure(); window.Desk.draw($('#desk'));
  const kept = indexOf(C.store.get('notebook:at', '')), first = kept < 1;
  at = first ? 0 : kept;
  const hello = () => { arrive(); root.classList.add('ready'); if (first) setTimeout(() => { if (at === 0 && !turn) go(1); }, reduced ? 0 : 900); };
  // the drawings write in this hand too, so wait for it, but not for long
  let begun = false; const once = () => { if (!begun) { begun = true; hello(); } };
  try { Promise.all([500, 650, 700, 800].map(w => D.fonts.load(`${w} 13px "Shantell Sans"`))).then(once, once); } catch (e) { once(); } setTimeout(once, 1600);
  window.notebook = { go, spreads, room, Marks, get at() { return at; }, get turn() { return turn; }, get narrow() { return narrow; }, begin, pose, end, hold(p) { turn.held = true; turn.p = p; pose(); } };
})();
