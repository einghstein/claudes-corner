/* Games box: the open case, and whichever game is out of it. */
(function () {
  'use strict';
  const C = window.Corner, $ = C.$, esc = C.esc, G = window.Games, S = G.sound;
  const canvas = $('#table'), reduced = C.reducedMotion();
  let cur = null, run = null, book = null, fit = null, T = 0;             // the game that is out, what it is doing, its page in the record book
  const key = g => 'games:' + g.id;

  // ------------------------------------------------------------------ the case
  function record(g) {
    const b = C.store.get(key(g), {}); if (g.record) return g.record(b) || '';
    const n = Object.values(b.done || {}).reduce((a, x) => a + x, 0); return n ? `${n} solved` : '';
  }
  function shelf() {
    $('#case').innerHTML = G.list.map((g, i) => { const r = record(g), b = C.store.get(key(g), {}), going = b.game && !b.game.over; return `<button class="slot" data-i="${i}"><canvas class="pic" aria-hidden="true"></canvas><span class="nm">${esc(g.name)}</span><span class="ln">${esc(g.line)}</span>${r || going ? `<span class="rec">${esc([going ? 'one begun' : '', r].filter(Boolean).join(', '))}</span>` : ''}</button>`; }).join('');
    C.$$('.slot').forEach((el, i) => { const cv = el.querySelector('canvas'), g = G.list[i]; const paint = t => { const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, r.width, r.height); if (r.width > 2) g.icon(x, r.width, r.height, t); }; el.paint = paint; paint(0); });
  }
  let over = null, overT = 0;
  $('#case').addEventListener('pointerover', e => { over = e.target.closest('.slot'); overT = 0; });
  $('#case').addEventListener('pointerleave', () => { over = null; });
  $('#case').addEventListener('click', e => { const b = e.target.closest('.slot'); if (b) { S.ready(); S.wood(0.5); take(G.list[+b.dataset.i]); } });

  // ------------------------------------------------------------------ taking one out, putting it back
  function host(g) {
    return {
      canvas, sound: S, reduced, extra: $('#extra'), get w() { return fit.w; }, get h() { return fit.h; }, get dpr() { return fit.dpr; },
      say(html) { const el = $('#status'); if (el.innerHTML !== html) el.innerHTML = html; },
      count(html) { const el = $('#count'); if (el.innerHTML !== html) el.innerHTML = html; el.hidden = !html; },
      // the buttons under the status line: [{ id, label, press, on, off, title }]
      actions(a) { const el = $('#actions'), sig = JSON.stringify(a.map(b => [b.id, b.label, !!b.on, !!b.off, b.title, b.primary])); el.todo = a; if (el.sig === sig) return; const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.do : ''; el.sig = sig; el.innerHTML = a.map(b => `<button data-do="${b.id}"${b.primary ? ' class="primary"' : ''}${b.on == null ? '' : ` aria-pressed="${!!b.on}"`}${b.off ? ' disabled' : ''}${b.title ? ` title="${esc(b.title)}"` : ''}>${b.label}</button>`).join(''); if (f) { const n = el.querySelector(`[data-do="${f}"]`); if (n) n.focus(); } },
      // what somebody on the table says: words in a box, its middle at x, y; the game draws the tail
      bubble(html, x, y, width) { const el = $('#bubble'); el.hidden = !html; if (!html) return; if (el.innerHTML !== html) el.innerHTML = html; el.style.maxWidth = Math.round(width) + 'px'; const s = this.bubbleSize(); el.style.left = Math.round(C.clamp(x, s.w / 2 + 6, fit.w - s.w / 2 - 6)) + 'px'; el.style.top = Math.round(C.clamp(y, s.h / 2 + 6, fit.h - s.h / 2 - 6)) + 'px'; },
      bubbleSize() { const el = $('#bubble'); return el.hidden ? { w: 0, h: 0 } : { w: el.offsetWidth, h: el.offsetHeight }; },
      get level() { return book.level; }, keep() { save(); }, begun() { if (book.game) book.game.begun = true; },
      get book() { return book; },
      // the same one from the start
      same() { const m = book.game; fresh(book.level, m.seed, false, m.daily); there(); },
      // it is over: { title, text, clean, solved, score, same }. A solved one goes into the book, today's with its score if it isn't
      // about time. same: the first button gives the same one again, not another.
      over(o) {
        if (!book.game || book.game.over) return; const m = book.game, k = m.level || 'all'; m.over = true; let more = '';
        if (o.solved) {
          book.done = book.done || {}; book.best = book.best || {}; book.done[k] = (book.done[k] || 0) + 1; const was = book.best[k];
          if (o.clean !== false && g.timed !== false && m.time > 0) { if (was == null || m.time < was) { book.best[k] = Math.max(1, Math.floor(m.time)); if (was != null) more = ` Your best was ${G.clock(was)}.`; } else more = ` Your best is ${G.clock(was)}.`; }
          if (m.daily) { book.days = book.days || {}; book.days[m.seed] = o.score != null ? o.score : Math.max(1, Math.floor(m.time)); }
        }
        save(); panel(); banner(o.title, o.text + more, o.again || 'Another one', o.same);
      },
    };
  }
  function banner(title, text, again, same) {
    const el = $('#banner'); el.same = !!same; el.innerHTML = `<h2>${title}</h2><p>${text}</p><div class="actions"><button class="primary" data-act="again">${again}</button><button data-act="look">Have a look</button></div>`; el.hidden = false;
  }
  $('#banner').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('#banner').hidden = true; if (b.dataset.act !== 'again') canvas.focus(); else { if ($('#banner').same) fresh(book.level, book.game.seed, false, book.game.daily); else fresh(book.level); there(); } });
  $('#actions').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; S.ready(); const a = ($('#actions').todo || []).find(x => x.id === b.dataset.do); if (a) a.press(); });

  function take(g, quiet) {
    if (cur) back(true);
    cur = g; book = C.store.get(key(g), {}); if (!g.levels) book.level = 'all'; else if (!g.levels.some(l => l.id === book.level)) book.level = g.levels[0].id;
    $('#shelf').hidden = true; $('#play').hidden = false; $('#banner').hidden = true; document.body.classList.add('playing'); $('#home').hidden = false; $('#title').textContent = g.name; $('#about').textContent = g.line; document.title = `${g.name} · Games box`;
    $('#goal').innerHTML = g.goal; $('#rules').innerHTML = g.rules; $('#notes').innerHTML = g.notes || ''; $('#extra').innerHTML = ''; $('#extra').className = ''; $('#bubble').hidden = true; $('#status').innerHTML = ''; $('#actions').innerHTML = ''; $('#actions').sig = ''; $('#count').hidden = true; $('#clock').hidden = g.timed === false; $('#stage').dataset.game = g.id; canvas.setAttribute('aria-label', g.label || g.name);
    fit.resize(); run = g.open(host(g)); if (run.resize) run.resize(fit.w, fit.h);
    const m = book.game; let ok = false; if (m && m.state && !m.over) { try { ok = run.load(m.state) !== false; } catch (e) { ok = false; } }
    if (!ok) fresh(book.level, null, quiet); else panel();
    C.store.set('games:last', g.id); if (!quiet) scrollTo(0, 0);
  }
  function back(quiet) {
    if (!cur) return; save(); if (run.close) run.close(); S.slide(0); run = null; cur = null; document.body.classList.remove('playing');
    if (quiet) return; $('#play').hidden = true; $('#shelf').hidden = false; $('#home').hidden = true; $('#title').textContent = 'Games box'; $('#about').textContent = 'small games in a wooden case'; document.title = 'Games box'; $('#notes').innerHTML = NOTES; shelf(); scrollTo(0, 0);
  }
  // a new one: from a word, today's, or any
  function fresh(level, seed, quiet, daily) {
    if (cur.levels) book.level = cur.levels.some(l => l.id === level) ? level : cur.levels[0].id;
    seed = seed || C.seedWord(); $('#banner').hidden = true; book.game = { level: book.level, seed, daily: !!daily, time: 0, begun: false, over: false, state: null }; run.start(book.level, daily ? 'day:' + seed : seed); save(); panel(); tell();
  }
  function save() { if (!cur || !book) return; if (book.game && run && run.save) { const s = run.save(); if (s) book.game.state = s; } C.store.set(key(cur), book); }
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); S.slide(0); } });

  // ------------------------------------------------------------------ the panel
  function panel() {
    if (!cur) return; const m = book.game || {}, done = book.done || {}, best = book.best || {}, day = G.today(), was = (book.days || {})[day];
    $('#newbox').hidden = !cur.levels && !cur.word && !cur.daily;
    $('#levels').innerHTML = (cur.levels || []).map(l => `<button data-level="${l.id}" aria-pressed="${l.id === book.level}"><b>${esc(l.name)}</b><span>${esc(l.about || '')}</span><i>${cur.tally ? cur.tally(book, l.id) : done[l.id] ? `${done[l.id]} solved${best[l.id] ? `, best ${G.clock(best[l.id])}` : ''}` : ''}</i></button>`).join('');
    $('#newtitle').textContent = cur.newTitle || 'Another one'; $('#another').textContent = cur.newLabel || 'A new one'; $('#today').hidden = !cur.daily; $('#today').innerHTML = was == null ? 'Today’s' : cur.dayText ? cur.dayText(was) : `Today’s, solved in ${G.clock(was)}`; $('#today').setAttribute('aria-pressed', !!m.daily && m.seed === day); $('#wordform').hidden = !cur.word;
    $('#which').textContent = !cur.word || !m.seed ? '' : m.daily ? `This is the one for ${m.seed}.` : `This one is called “${m.seed}”.`;
  }
  // after a button in the panel: the keys belong to the game again, and it is where one can see it
  function there() { canvas.focus({ preventScroll: true }); const r = $('#stage').getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * 0.5) scrollBy({ top: r.top - 8, behavior: reduced ? 'auto' : 'smooth' }); }
  function tell() { $('#clock').textContent = G.clock(book && book.game ? book.game.time : 0); }
  $('#levels').addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (b) { S.ready(); S.tap(); fresh(b.dataset.level); there(); } });
  $('#another').addEventListener('click', () => { S.ready(); S.tap(); fresh(book.level); there(); });
  $('#today').addEventListener('click', () => { S.ready(); S.tap(); fresh(cur.dailyLevel || book.level, G.today(), false, true); there(); });
  $('#wordform').addEventListener('submit', e => { e.preventDefault(); const w = $('#word').value.trim().toLowerCase().slice(0, 40); if (!w) { $('#word').focus(); return; } S.ready(); S.tap(); fresh(book.level, w); $('#word').value = ''; there(); });
  $('#home').addEventListener('click', () => back());
  function loud() { const b = $('#sound'); b.setAttribute('aria-pressed', S.on); b.textContent = S.on ? 'Sound on' : 'Sound off'; }
  $('#sound').addEventListener('click', () => { S.ready(); S.on = !S.on; loud(); S.ring(); });

  // ------------------------------------------------------------------ hands
  let held = null, timer = 0; const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, touch: e.pointerType === 'touch', right: e.button === 2, shift: e.shiftKey, id: e.pointerId }; };
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (run && run.taps && held && held.id !== e.pointerId) { e.preventDefault(); run.down(at(e)); return; }      // a second finger, for games that are tapped
    if (!run || held && held.id !== e.pointerId) return; S.ready(); const p = at(e); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* a made-up press */ }
    held = { id: e.pointerId, x: p.x, y: p.y, long: false }; if (e.pointerType !== 'touch') e.preventDefault(); canvas.focus({ preventScroll: true }); if (run.down) run.down(p); clearTimeout(timer);
    if (run.long && p.touch) timer = setTimeout(() => { if (held && run && run.long(p)) held.long = true; }, 380);
  });
  canvas.addEventListener('pointermove', e => { if (!run) return; const p = at(e); if (held) { if (held.id !== e.pointerId) return; if (Math.hypot(p.x - held.x, p.y - held.y) > 9) clearTimeout(timer); if (!held.long && run.move) run.move(p); } else if (!p.touch && run.hover) run.hover(p); });
  const lift = e => { if (!held || held.id !== e.pointerId) return; clearTimeout(timer); const h = held; held = null; if (!run) return; const p = at(e); p.right = e.button === 2; p.cancel = e.type === 'pointercancel'; if (!h.long && run.up) run.up(p); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { if (run && !held && run.hover) run.hover(null); });
  addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);
  addEventListener('keydown', e => {
    document.body.classList.add('keys'); if (!cur) return; const tag = document.activeElement && document.activeElement.tagName;
    if (e.key === 'Escape') { if (/INPUT|SELECT/.test(tag)) return; e.preventDefault(); if (!$('#banner').hidden) { $('#banner').hidden = true; return; } if (!(run.key && run.key(e))) back(); return; }
    if (/INPUT|SELECT|TEXTAREA/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return; if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (run.key && run.key(e)) { S.ready(); e.preventDefault(); }
  });

  // ------------------------------------------------------------------ and time
  fit = C.fitCanvas(canvas, { onResize(w, h) { if (run && run.resize) run.resize(w, h); } });
  let kept = 0; const NOTES = $('#notes').innerHTML;
  C.onTheme(() => { if (!cur) shelf(); else if (run.theme) run.theme(); });
  let wide = 0; new ResizeObserver(() => { const w = Math.round($('#case').getBoundingClientRect().width); if (!cur && w && w !== wide) { wide = w; C.$$('.slot').forEach(el => el.paint(0)); } }).observe($('#case'));
  C.loop(dt => {
    T += dt; if (!cur) { if (over && over.paint && !reduced) { overT += dt; over.paint(overT); } return; }
    const m = book.game; if (m && m.begun && !m.over && cur.timed !== false && !(run && run.over)) {      // (it is solved a moment before the banner says so)
      const a = Math.floor(m.time); m.time += dt; if (Math.floor(m.time) !== a) tell(); }
    if ((kept += dt) > 10) { kept = 0; if (m && m.begun && !m.over) save(); }
    if (run) run.frame(fit.ctx, dt, T);
  });
  shelf(); loud();
  window.games = { get cur() { return cur; }, get run() { return run; }, get book() { return book; }, take(id) { take(G.list.find(g => g.id === id), true); }, back, fresh, save };
})();
