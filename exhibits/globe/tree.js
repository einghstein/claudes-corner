/* Tree — the family tree of a world's languages, drawn in place of the planet. Time runs from left
   to right; a line is a language, as thick as its speakers are many; it forks where a daughter was
   born and stops where the last town gave it up. Choose a word and the lines show who had one, by
   where it came from. Beside it, a panel tells about the language or the word you picked.
   window.TongueTree(host) → { on, open, close, year, resize, choose, word, … }; the host is app.js. */
(function () {
  'use strict';
  const C = window.Corner, TG = window.Tongues, AN = window.Annals, V = window.Voice, $ = C.$, esc = C.esc;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const andList = xs => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const numWord = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);
  const CHIPS = [['water', 'moon', 'mother', 'king', 'three'], ['letter', 'ship', 'iron', 'book', 'telescope'], ['horse', 'cat', 'tea', 'pepper']];
  const DID = { letter: 'to write letters', bronze: 'to make bronze', ship: 'to build seagoing ships', iron: 'to work iron', road: 'to pave roads', book: 'to print books', telescope: 'to build telescopes' };
  const GOT = { horse: 'tamed the horse', cat: 'kept cats', tea: 'brewed tea', pepper: 'grew pepper' };
  const HARD = [['kh', 'the ch of <i>loch</i>'], ['dh', 'the th of <i>mother</i>'], ['zh', 'the s of <i>measure</i>'], ['q', 'a k made far down the throat'], ['y', 'as a vowel, the u of French <i>lune</i>']];

  // ---------------------------------------------------------------- colours
  // Every family keeps the hue of its first speakers; its members differ in how light they are.
  const lab = ([r, g, b]) => {
    const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, [x, y, z] = [f(r), f(g), f(b)];
    const l = Math.cbrt(0.4122 * x + 0.5363 * y + 0.0815 * z), m = Math.cbrt(0.2119 * x + 0.6807 * y + 0.1074 * z), s = Math.cbrt(0.0883 * x + 0.2817 * y + 0.63 * z);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8087 * s];
  };
  function paints(A) {
    if (A.painted) return;
    A.painted = true;
    const tones = [[64, 60], [54, 48], [74, 71], [46, 66], [70, 53], [50, 78], [60, 65], [66, 44]];
    for (const c of A.cultures) {
      const kin = A.cultures.filter(o => o.id < c.id && TG.rootOf(o) === TG.rootOf(c));
      let best = null, top = -1;
      for (const [s, l] of c.parent ? tones : tones.slice(0, 1)) for (const dh of c.parent ? [0, -9, 9] : [0]) {
        const hsl = [(c.hue + dh + 360) % 360, s, l], q = lab(AN.hslRgb(...hsl));
        let d = 1e9;
        for (const o of kin) d = Math.min(d, Math.hypot(q[0] - o.lab[0], q[1] - o.lab[1], q[2] - o.lab[2]) * (o === c.parent ? 0.7 : 1));
        if (d > top) { top = d; best = { hsl, q }; }
      }
      c.hsl = best.hsl; c.lab = best.q; c.css = `hsl(${best.hsl[0].toFixed(0)} ${best.hsl[1]}% ${best.hsl[2]}%)`;
    }
  }
  const NONE = '#3b4454';

  window.TongueTree = function (host) {
    const el = $('#tree'), svg = $('#tree-svg'), axis = $('#tree-axis'), scroller = $('#tree-scroll'), tip = $('#tree-tip'), bar = $('#tree-bar'), panel = $('#t-panel'), sec = $('#t-sec'), say = $('#t-say');
    const ink = document.createElement('canvas').getContext('2d');
    const T = { on: false, picked: null, thing: '', hot: null, game: null };         // game: the stranger at the gate, while someone is asking (stranger.js)
    let A = null, rows = [], geo = null, sized = '', at = 3000;

    const speakers = (c, y) => c.voices[C.clamp(Math.floor(y / A.STEP), 0, A.STEPS)];
    const living = y => A.cultures.filter(c => TG.spoken(c, y));
    const word = (c, y, thing) => TG.word(c, thing || T.thing, y);
    const daughters = c => A.cultures.filter(o => o.parent === c);
    const line = c => { const out = []; for (; c; c = c.parent) out.unshift(c); return out; };
    const townsOf = (c, y) => A.cities.filter(ct => ct.founded <= y && (ct.ended == null || ct.ended > y) && TG.speechAt(ct, y) === c).sort((a, b) => popAt(b, y) - popAt(a, y));
    const popAt = (ct, y) => ct.pops[(y / A.STEP) | 0] || 0;
    const nameAt = (ct, y) => AN.nameAt(ct, y)[1];
    const num = n => C.fmt(n);

    // ---------------------------------------------------------------- where everything goes
    // A mother stands among her daughters, the youngest nearest to her, so that no fork crosses a line.
    function arrange() {
      const place = c => {
        const up = [], down = [];
        let nu = 0, nd = 0;
        for (const k of daughters(c).sort((a, b) => a.born - b.born || a.id - b.id)) { const r = place(k); if (nu <= nd) { up.push(r); nu += r.length; } else { down.push(r); nd += r.length; } }
        return [...up.flat(), c, ...down.reverse().flat()];
      };
      rows = A.cultures.filter(c => !c.parent).sort((a, b) => a.born - b.born || a.id - b.id).map(place);
    }
    function measure() {
      const W = scroller.clientWidth, H = scroller.clientHeight, slim = W < 620, flow = getComputedStyle(scroller).overflowY === 'visible';
      const n = rows.flat().length, gap = slim ? 9 : 12;
      const most = Math.max(...A.cultures.map(c => Math.max(...c.voices))), thick = slim ? 11 : 16, w = v => (v > 0 ? Math.max(1.3, thick * Math.sqrt(v / most)) : 0);
      const need = c => w(Math.max(...c.voices)) + 4, room = flow ? 0 : H - 14 - rows.length * gap, extra = p => rows.flat().reduce((s, c) => s + Math.max(p, need(c)), 0);
      let pitch = slim ? 17 : 14;
      while (pitch < 27 && extra(pitch + 0.25) < room) pitch += 0.25;
      const size = slim ? 12 : C.clamp(pitch - 2, 12.5, 14);
      ink.font = `650 ${size}px Recursive, ui-sans-serif, system-ui, sans-serif`;
      const wide = s => ink.measureText(s).width;
      let lab = 0;
      for (const c of A.cultures) for (const s of [c.autonym + '  21.4M', ...(T.thing ? [((word(c) || {}).form || '') + '  ' + c.autonym] : [])]) lab = Math.max(lab, wide(s));
      lab = Math.min(lab + 22, slim ? W * 0.46 : 260);
      const x0 = 14, x1 = W - lab, X = y => x0 + (x1 - x0) * y / A.END, Y = new Map();
      let y = 6;
      const fams = rows.map(r => { const top = y; for (const c of r) { const h = Math.max(pitch, need(c)); Y.set(c, y + h / 2); y += h; } const f = { root: r.find(c => !c.parent), top, h: y - top }; y += gap; return f; });
      return { W, H: Math.max(flow ? 0 : H, y + 4), X, Y, w, x0, x1, pitch, size, wide, slim, flow, fams, bend: C.clamp(X(95) - X(0), 11, 30), n };
    }

    // a stretch of a language's line, from one year to another
    function ribbon(c, a, b) {
      const { X, Y, w } = geo, y = Y.get(c), up = [], dn = [];
      const put = t => { const s = t / A.STEP, i = Math.floor(s), v = c.voices[i] + ((c.voices[Math.min(A.STEPS, i + 1)] || c.voices[i]) - c.voices[i]) * (s - i), h = w(v || c.voices[Math.max(0, i - 1)]) / 2, x = X(t).toFixed(1); up.push(`${x} ${(y - h).toFixed(1)}`); dn.push(`${x} ${(y + h).toFixed(1)}`); };
      put(a);
      for (let t = Math.ceil((a + 1) / 40) * 40; t < b; t += 40) put(t);
      put(b);
      return `M${up.join('L')}L${dn.reverse().join('L')}Z`;
    }
    const fork = (x0, y0, x1, y1) => `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + (x1 - x0) * 0.62).toFixed(1)} ${y0.toFixed(1)} ${(x0 + (x1 - x0) * 0.38).toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    const endOf = c => (c.ended == null ? A.END : c.ended);
    // the pieces of a line that differ in colour: all one by name; by word, one for each word it has had
    function pieces(c) {
      if (!T.thing) return [[c.born, endOf(c), c.css]];
      const list = c.words[T.thing] || [{ since: c.born, root: TG.rootOf(c) }], out = [];
      if (list[0].since > c.born) out.push([c.born, list[0].since, NONE]);
      list.forEach((e, i) => { const b = Math.min(endOf(c), i + 1 < list.length ? list[i + 1].since : A.END); if (b > e.since || b === A.END) out.push([e.since, b, e.root.css]); });
      return out;
    }

    function draw() {
      if (!T.on || !A || !scroller.clientWidth) return;
      if (!A.cultures.length) { svg.innerHTML = axis.innerHTML = ''; svg.setAttribute('height', 0); geo = null; return; }
      geo = measure();
      const { W, H, X, Y, w, fams, bend } = geo, all = rows.flat();
      sized = scroller.clientWidth + 'x' + scroller.clientHeight;
      svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const every = geo.slim ? 1000 : 500, marks = []; for (let y = 0; y <= A.END; y += every) marks.push(y);
      axis.setAttribute('width', W); axis.setAttribute('height', 22); axis.setAttribute('viewBox', `0 0 ${W} 22`);
      axis.innerHTML = marks.map((y, i) => `<text x="${X(y).toFixed(1)}" y="15" text-anchor="${i ? 'middle' : 'start'}">${y}</text>`).join('');
      let defs = '', lines = '', threads = '', tips = '';
      const deep = c => line(c).length;
      for (const c of all.slice().sort((a, b) => deep(b) - deep(a) || b.born - a.born)) {
        const ps = pieces(c), y = Y.get(c);
        let g = '';
        if (c.parent) {
          const x1 = X(c.born), x0 = x1 - bend, from = pieces(c.parent).find(p => p[1] >= c.born) || pieces(c.parent)[0], w0 = Math.max(1.3, w(c.voices[c.born / A.STEP]));
          if (from[2] === ps[0][2]) g += `<path class="fork" d="${fork(x0, Y.get(c.parent), x1 + 0.6, y)}" stroke="${ps[0][2]}" stroke-width="${w0.toFixed(1)}"/>`;
          else {
            defs += `<linearGradient id="tg${c.id}" gradientUnits="userSpaceOnUse" x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="0" y2="0"><stop offset=".25" stop-color="${from[2]}"/><stop offset=".95" stop-color="${ps[0][2]}"/></linearGradient>`;
            g += `<path class="fork" d="${fork(x0, Y.get(c.parent), x1 + 0.6, y)}" stroke="url(#tg${c.id})" stroke-width="${w0.toFixed(1)}"/>`;
          }
        }
        for (const [a, b, col] of ps) g += `<path d="${ribbon(c, a, Math.max(b, a + 6))}" fill="${col}"/>`;
        if (c.ended != null) g += `<circle class="end" cx="${X(c.ended).toFixed(1)}" cy="${y.toFixed(1)}" r="2.4"/>`;
        lines += `<g class="b" data-b="${c.id}">${g}</g>`;
      }
      if (T.thing) for (const c of all) for (const e of c.words[T.thing] || []) {
        const x = X(e.since), y = Y.get(c);
        if (e.how === 'taken') {
          const x0 = x - bend * 0.8, col = e.root.css;
          threads += `<g class="b" data-b="${c.id}" data-f="${e.from.id}"><path class="thread" d="${fork(x0, Y.get(e.from), x, y)}" stroke="${col}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${col}"/></g>`;
        } else if (e.how === 'own' && TG.NEW.includes(T.thing)) threads += `<g class="b" data-b="${c.id}"><circle class="coin" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" stroke="${e.root.css}"/></g>`;
      }
      for (const c of all) tips += `<g class="tip b" data-b="${c.id}" transform="translate(${c.ended != null ? (X(c.ended) - X(0)).toFixed(1) : 0} ${Y.get(c).toFixed(1)})"><rect class="hit" x="-4" y="${(-geo.pitch / 2).toFixed(1)}" width="10" height="${geo.pitch}" rx="4"/><text class="nm" dy=".34em"></text><text class="sub" dy=".34em"></text></g>`;
      svg.innerHTML = `<defs>${defs}<clipPath id="tree-clip"><rect x="0" y="0" height="${H}"/></clipPath></defs>` +
        marks.map(y => `<path class="mark" d="M${X(y).toFixed(1)} 0V${H}"/>`).join('') +
        fams.map((f, i) => (i ? `<path class="split" d="M0 ${(f.top - (geo.slim ? 4.5 : 6.5)).toFixed(1)}H${W}"/>` : '')).join('') +
        `<path class="now"/><g clip-path="url(#tree-clip)"><g>${lines}</g><g>${threads}</g></g><g class="tips">${tips}</g>`;
      geo.clip = svg.querySelector('#tree-clip rect'); geo.now = svg.querySelector('.now'); geo.tips = svg.querySelector('.tips');
      geo.nodes = new Map([...geo.tips.children].map(g => [A.cultures[g.dataset.b], { g, hit: g.children[0], nm: g.children[1], sub: g.children[2], key: '' }]));
      svg.style.setProperty('--fs', geo.size + 'px');
      showYear(); light();
    }

    // the year: how far the lines have grown, and what stands at their tips
    function showYear() {
      if (!geo) return;
      const { X, H, nodes, wide } = geo, x = X(at);
      geo.clip.setAttribute('width', (x + 0.5).toFixed(1));
      geo.now.setAttribute('d', `M${x.toFixed(1)} 0V${H}`);
      geo.tips.setAttribute('transform', `translate(${(x + 9).toFixed(1)} 0)`);
      nodes.forEach((n, c) => {
        const here = c.born <= at, dead = here && c.ended != null && c.ended <= at;
        n.g.style.display = here ? '' : 'none';
        if (!here) return;
        if (c.ended != null) n.g.setAttribute('transform', `translate(${dead ? (X(c.ended) - x).toFixed(1) : 0} ${geo.Y.get(c).toFixed(1)})`);
        const e = T.thing ? word(c, dead ? c.ended : at) : null, main = T.thing ? (e ? e.form : '–') : c.autonym, sub = T.game ? T.game.note(c) : T.thing ? c.autonym : dead ? '' : host.short(speakers(c, at));
        const key = main + '|' + sub + dead;
        if (key === n.key) return;
        n.key = key;
        n.nm.textContent = main; n.sub.textContent = sub;
        const w0 = wide(main);
        n.sub.setAttribute('x', (w0 + 7).toFixed(1));
        n.hit.setAttribute('width', (w0 + (sub ? 7 + wide(sub) * 0.93 : 0) + 8).toFixed(0));
        n.g.classList.toggle('dead', dead); n.g.classList.toggle('none', !!T.thing && !e);
      });
    }

    // what is lit: the language under the pointer or the one picked, with its mothers before it, or
    // with a word chosen, with everyone the word passed through on its way there
    function light() {
      const c = T.hot || T.picked, up = new Set(line(c)), hops = c && T.thing ? trail(c, T.thing, Math.min(at, endOf(c))) : [], way = hops.length ? new Set(hops.map(h => h.c)) : up;
      svg.classList.toggle('dim', !!c);
      for (const g of svg.querySelectorAll('.b')) {
        const o = A.cultures[g.dataset.b], tip = g.classList.contains('tip'), src = g.dataset.f, lit = !!c && (o === c || (way.has(o) && !tip && (src == null || way.has(A.cultures[src]))));
        g.classList.toggle('lit', lit);
        g.classList.toggle('kin', !!c && !lit && (o.parent === c || up.has(o) || way.has(o)));
        g.classList.toggle('sel', tip && o === T.picked);
        g.classList.toggle('out', !!T.game && T.game.out(o));
      }
    }

    // ---------------------------------------------------------------- the pointer
    function under(e) {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = geo.pitch * 0.62;
      geo.Y.forEach((cy, c) => {
        if (c.born > at || x < geo.X(c.born) - geo.bend - 4) return;
        if (c.ended != null && c.ended <= at && x > geo.X(c.ended) + 14 + geo.wide(c.autonym)) return;
        const d = Math.abs(y - cy);
        if (d < bd) { bd = d; best = c; }
      });
      return { c: best, x, y, year: C.clamp(Math.round((x - geo.x0) / (geo.x1 - geo.x0) * A.END / A.STEP) * A.STEP, 0, at) };
    }
    function hover(e) {
      if (e.pointerType === 'touch') return;
      const u = under(e);
      if (u.c !== T.hot) { T.hot = u.c; light(); }
      svg.style.cursor = u.c ? 'pointer' : '';
      tip.hidden = !u.c;
      if (!u.c) return;
      const c = u.c, y = C.clamp(u.year, c.born, Math.min(at, endOf(c))), e2 = T.thing ? word(c, y) : null, n = speakers(c, Math.min(y, endOf(c) - (c.ended != null ? A.STEP : 0)));
      tip.innerHTML = T.game ? T.game.tip(c) : `<b>${esc(c.autonym)}</b> in ${y}<br>${n ? host.people(n) + ' speakers' : 'hardly anyone'}` + (T.thing ? `<br>${esc(T.thing)}: ${e2 ? `<b>${esc(e2.form)}</b>${e2.how === 'taken' ? ', from ' + esc(e2.from.autonym) : ''}` : 'no word yet'}` : '');
      const W = el.clientWidth, r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = C.clamp(px + 14, 6, W - tw - 6) + 'px';
      tip.style.top = (py + 18 + th > el.clientHeight ? py - th - 12 : py + 18) + 'px';
    }
    svg.addEventListener('pointermove', hover);
    svg.addEventListener('pointerleave', () => { T.hot = null; tip.hidden = true; if (T.on && geo) light(); });
    svg.addEventListener('click', e => { const u = under(e), again = u.c && u.c === T.picked; if (again && T.game && T.game.can(u.c)) T.game.ask(u.c); else T.choose(again ? null : u.c); });
    scroller.addEventListener('keydown', e => {
      if (e.key === 'Enter' && T.game && T.picked) { T.game.ask(T.picked); e.preventDefault(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = rows.flat().filter(c => c.born <= at), i = list.indexOf(T.picked), d = e.key === 'ArrowDown' ? 1 : -1;
      if (!list.length) return;
      T.choose(list[i < 0 ? (d > 0 ? 0 : list.length - 1) : C.clamp(i + d, 0, list.length - 1)]);
      e.preventDefault(); e.stopPropagation();
    });

    // ---------------------------------------------------------------- the panel
    const sw = col => `<span class="sw" style="background:${col}"></span>`;
    const link = c => `<button type="button" class="link" data-c="${c.id}">${esc(c.autonym)}</button>`;
    const wordLink = t => `<button type="button" class="link" data-w="${t}">${t}</button>`;
    // a word that is said aloud when it's clicked, by a speaker of that language (no language: by the stranger)
    const utter = (form, c, html) => `<button type="button" class="utter" tabindex="-1" data-say="${esc(form)}" data-by="${c ? c.id : ''}">${html || esc(form)}</button>`;
    // a small loudspeaker that says all the words of a list, one after another
    const hear = (list, label) => `<button type="button" class="hear" data-hear="${list}" aria-label="${esc(label)}" title="${esc(label)}">${V.ICON}</button>`;
    const mouth = id => (id === '' ? T.game.voice() : V.of(A.seed, A.cultures[id]));
    let button = null;
    function aloud(words, by) {
      const list = [], from = [], glow = b => { for (const w of words) w.classList.toggle('saying', w === b); if (by) by.classList.toggle('saying', !!b); };
      for (const b of words) { const who = b.dataset.by.split('|'); b.dataset.say.split('|').forEach((w, i) => { list.push([w, mouth(who[i])]); from.push(b); }); }
      V.stop(); button = by || null;
      V.say(list, {
        on(i) { glow(from[i]); const r = from[i].closest('tr[data-i]'); if (r && T.game) T.game.over(+r.dataset.i); if (words.length > 1 && from[i].isConnected) from[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); },
        done() { glow(null); if (T.game) T.game.rest(); },
      });
    }
    const li = (c, main, meta) => `<li><button type="button" data-c="${c.id}" aria-pressed="${c === T.picked}">${sw(c.css)}<span class="nm">${main}</span><span class="meta">${meta}</span></button></li>`;

    // for a thing that had to be learned or brought: every word that was ever thought up for it, and who says it now
    function origins(thing, y) {
      const by = new Map();
      for (const e of A.told.coined) if (e.thing === thing && e.since <= y) { const o = by.get(e.root); if (!o) by.set(e.root, { root: e.root, first: e, n: 0, voices: 0 }); }
      for (const c of living(y)) { const e = word(c, y, thing), o = e && by.get(e.root); if (o) { o.n++; o.voices += speakers(c, y); } }
      return [...by.values()].sort((a, b) => b.voices - a.voices || a.first.since - b.first.since);
    }
    function overview() {
      if (!A.cultures.length) return `<h2 id="t-name" tabindex="-1">Languages of ${esc(host.planet)}</h2><p>Nobody has ever lived here, so nobody has ever talked.</p>`;
      const now = living(at).sort((a, b) => speakers(b, at) - speakers(a, at)), roots = A.cultures.filter(c => !c.parent && c.born <= at), gone = A.cultures.filter(c => c.ended != null && c.ended <= at);
      const things = [...TG.NEW].map(t => { const o = origins(t, at); return { t, first: o.length ? Math.min(...o.map(x => x.first.since)) : null, words: o.filter(x => x.n).length, n: o.reduce((s, x) => s + x.n, 0) }; }).filter(x => x.first != null).sort((a, b) => a.first - b.first);
      const skills = things.filter(x => !TG.GOODS.includes(x.t)), early = skills[0], late = skills[skills.length - 1];
      return `<h2 id="t-name" tabindex="-1">Languages of ${esc(host.planet)}</h2>
        <p>${roots.length === 1 ? 'One people, with a language of its own.' : cap(numWord(roots.length)) + ' peoples, each with a language of its own to begin with.'} A line is a language, thicker the more people speak it. It forks where people far from home had come to speak differently, and it stops where the last town gave it up.</p>
        <div class="stats"><div class="stat"><b>${now.length}</b><span>spoken in ${at}</span></div><div class="stat"><b>${new Set(now.map(TG.rootOf)).size}</b><span>families</span></div><div class="stat"><b>${gone.length}</b><span>fallen silent</span></div></div>
        ${G.door()}
        ${now.length ? `<h3>Most spoken</h3><ol class="states">${now.slice(0, 6).map(c => li(c, esc(c.autonym), host.short(speakers(c, at)))).join('')}</ol>` : ''}
        ${things.length ? `<h3>Words that travelled</h3><p class="muted">When people learned something from strangers, or bought it, they mostly took the word as well.</p>
        <table class="went"><thead><tr><th>Word for</th><th>since</th><th>words</th><th>languages</th></tr></thead><tbody>${things.map(x => `<tr><td>${wordLink(x.t)}</td><td>${x.first}</td><td>${x.words}</td><td>${x.n}</td></tr>`).join('')}</tbody></table>
        ${early && late && early !== late && early.words >= 3 && late.words < early.words && late.n > 5 ? `<p class="muted">The later something was made, the fewer words there are for it: ${numWord(early.words)} for a ${early.t}, but ${late.words === 1 ? 'a single one' : numWord(late.words)} for a telescope. By then the roads and ships reached almost everyone.</p>` : ''}` : ''}`;
    }

    function wordStory() {
      const t = T.thing, y = at, now = living(y).filter(c => word(c, y));
      if (!TG.NEW.includes(t)) {
        const fams = A.cultures.filter(c => !c.parent && c.born <= y).map(r => { const kin = now.filter(c => TG.rootOf(c) === r); const forms = new Map(); for (const c of kin) { const e = word(c, y); if (e.root === r && !forms.has(e.form)) forms.set(e.form, c); } return { r, own: TG.word(r, t, r.born).form, forms }; });
        const taken = now.filter(c => { const e = word(c, y); return e.how === 'taken' && TG.rootOf(c) !== e.root; });
        return `<h2 id="t-name" tabindex="-1">${cap(t)}</h2>
          <p>${cap(numWord(fams.length))} ${fams.length === 1 ? 'people' : 'peoples'}, ${numWord(fams.length)} old ${fams.length === 1 ? 'word' : 'words'} for ${t === 'one' || t === 'two' || t === 'three' ? 'the number ' + t : t}. In every family the daughters say their mother’s word, worn down by the way they talk. Click one to hear it.</p>
          <ul class="forms">${fams.map(f => `<li>${sw(f.r.css)}<div><b>${utter(f.own, f.r)}</b> <span class="muted">in ${link(f.r)}</span>${[...f.forms.keys()].some(x => x !== f.own) ? `<br><span class="var">${[...f.forms].filter(([x]) => x !== f.own).map(([x, c]) => utter(x, c)).join(', ')}</span>` : ''}</div></li>`).join('')}</ul>
          <p class="acts"><button type="button" data-map>Write it on the map</button></p>
          ${taken.length ? `<p>${taken.slice(0, 3).map(c => { const e = word(c, y); return `The speakers of ${link(c)} gave up their own <b>${utter(e.lost || '', c)}</b> for <b>${utter(e.form, c)}</b> around ${e.since}, after more than a century under rulers who spoke ${link(e.from)}.`; }).join(' ')}</p>` : ''}`;
      }
      const o = origins(t, y), good = TG.GOODS.includes(t);
      if (!o.length) {
        const all = origins(t, A.END), first = all.length ? Math.min(...all.map(x => x.first.since)) : null;
        return `<h2 id="t-name" tabindex="-1">${cap(t)}</h2><p>${first == null ? `Nobody on ${esc(host.planet)} ever finds out about this.` : `Nobody has a word for it in year ${y}. The first will come in ${first}.`}</p>`;
      }
      const first = o.slice().sort((a, b) => a.first.since - b.first.since)[0].first, who = first.by;
      const place = first.town ? nameAt(first.town, first.since) : null;
      // the word that has passed through the most mouths
      let far = null;
      for (const c of now) { const hops = trail(c, t, y), n = hops.filter(h => h.how === 'taken').length; if (!far || n > far.n || (n === far.n && hops.length > far.hops.length)) far = { c, hops, n }; }
      return `<h2 id="t-name" tabindex="-1">${cap(t)}</h2>
        <p>${good ? `The first who ${GOT[t]} were people in ${esc(place)}, around ${first.since}. In their language, ${link(who)},` : `The speakers of ${link(who)} were the first to learn ${DID[t]}, in ${first.since}.`} ${good ? 'it was' : 'Their word was'} <b>${utter(first.form, who)}</b>. ${good ? 'The word went along the roads and sea lanes together with the thing.' : 'Whoever learned it from them took the word too.'}</p>
        <h3>${o.length === 1 ? 'One word for it' : cap(numWord(o.length)) + ' words for it'}</h3>
        <ul class="states">${o.map(x => li(x.first.by, `${esc(x.first.form)} <span class="muted">${esc(x.first.by.autonym)}, ${x.first.since}</span>`, x.n ? `${x.n} ${x.n === 1 ? 'language' : 'languages'}` : 'forgotten')).join('')}</ul>
        <p class="acts"><button type="button" data-map>Write it on the map</button></p>
        ${far && far.n > 1 ? `<h3>The longest way ${hear('.path .utter', 'Hear the word on its way')}</h3><p>To reach ${link(far.c)}, the word was borrowed ${numWord(far.n)} times:</p>${path(far.hops)}` : ''}`;
    }
    // how a language came by its word: every form on the way, from whoever said it first
    function trail(c, thing, y) {
      const out = [];
      for (let e = TG.word(c, thing, y), n = 0; e && n < 30; n++) { out.unshift({ c, form: e.form, how: e.how, since: e.since }); if (!e.from) break; const d = e.from; e = TG.word(d, thing, e.since); c = d; }
      return out;
    }
    const path = hops => `<ol class="path">${hops.map((h, i) => `<li><i>${i ? (h.how === 'taken' ? 'borrowed ' : 'inherited ') + h.since : h.how === 'own' ? 'coined ' + h.since : 'at first'}</i><span><b>${utter(h.form, h.c)}</b> ${link(h.c)}</span></li>`).join('')}</ol>`;

    // the letters of a word that differ from its mother's
    function marked(from, to) {
      const a = TG.split(from), b = TG.split(to), n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      let out = '', i = 0, j = 0;
      while (j < m) { if (i < n && a[i] === b[j]) { out += b[j]; i++; j++; } else if (i < n && L[i + 1][j] >= L[i][j + 1]) i++; else out += `<mark>${b[j++]}</mark>`; }
      return out.replace(/<\/mark><mark>/g, '');
    }
    // a word that shows one of the laws at work: the law's own effect, not another's
    function example(c, id, used) {
      const i = c.rules.indexOf(id), before = c.rules.slice(0, i);
      const pool = [...TG.OLD.map(t => [t, TG.inherit(c.parent, t)]), [null, c.parent.autonym.toLowerCase()], ...A.cities.filter(ct => ct.cults[0][1] === c.parent).slice(0, 60).map(ct => ['', ct.names[0][1].toLowerCase()])];
      const hit = pool.filter(([, w]) => { const m = TG.apply(before, w); return TG.apply([id], m) !== m; }), pick = hit.find(x => !used.has(x[1])) || hit[0];
      if (!pick) return '';
      used.add(pick[1]);
      const to = TG.apply(c.rules, pick[1]), what = pick[0] ? pick[0] + ': ' : pick[0] === null ? 'their own name: ' : 'a town: ';
      return `<span class="eg">${what}<button type="button" class="utter" tabindex="-1" data-say="${esc(pick[1])}|${esc(to)}" data-by="${c.parent.id}|${c.id}">${esc(pick[1])} → <b>${marked(pick[1], to)}</b></button></span>`;
    }
    function card(c) {
      const y = Math.min(at, c.ended != null ? c.ended - A.STEP : at), dead = c.ended != null && c.ended <= at, n = speakers(c, y), towns = townsOf(c, y), up = line(c), kids = daughters(c).filter(k => k.born <= at), used = new Set();
      const sib = up.length > 1 ? daughters(c.parent).filter(k => k !== c && k.born <= at) : [];
      const cols = up.slice(-3), words = t => TG.word(c, t, y), k = c.parent ? TG.kept(c.parent, c, y) : null;
      const loans = TG.NEW.concat('king').map(t => [t, words(t)]).filter(x => x[1]).sort((a, b) => a[1].since - b[1].since);
      const relics = dead ? A.cities.filter(ct => ct.founded <= at && (ct.ended == null || ct.ended > at) && ct.names.some((q, i) => q[1] === nameAt(ct, at) && (i ? AN.cultureAt(AN.ownerAt(A, ct, q[0]), q[0]) : ct.cults[0][1]) === c)) : [];
      const sounds = new Set(TG.OLD.flatMap(t => { const s = TG.split(words(t).form); return s.map((x, i) => (x === 'y' && !('aeiou'.includes(s[i + 1] || '.')) ? 'y' : x === 'y' ? '' : x)); })), hard = HARD.filter(h => sounds.has(h[0]));
      const cell = (o, t, prev) => { const e = TG.word(o, t, Math.min(at, o.ended != null ? o.ended : at)); if (!e) return '<td class="muted">–</td>'; const p = prev && TG.word(prev, t, Math.min(at, prev.ended != null ? prev.ended : at)); return `<td>${utter(e.form, o, p && e.how === 'old' ? marked(p.form, e.form) : '')}</td>`; };
      return `<button type="button" class="x" data-x aria-label="Close">×</button>
        <h2 id="t-name" tabindex="-1">${sw(c.css)}${esc(c.autonym)} <button type="button" class="hear" data-say="${esc(c.autonym)}" data-by="${c.id}" aria-label="Hear the name" title="Hear the name">${V.ICON}</button></h2>
        <p class="muted">${c.parent ? `A daughter of ${link(c.parent)}, a language of its own since about ${c.born}.` : `One of the ${numWord(A.cultures.filter(o => !o.parent).length)} first languages of ${esc(host.planet)}, spoken since year ${c.born}.`}${c.id === 0 ? ' The seas, rivers and mountains on the map have their names from it.' : ''}${c.after ? ` It’s named after the town of ${esc(c.after.name)}.` : ''}</p>
        ${T.thing ? told(c, T.thing) : ''}
        ${dead ? `<p>${c.lastTown && c.heir && c.heir !== c ? `The last town that spoke it was ${esc(nameAt(c.lastTown, c.ended))}. Around ${c.ended} the children there grew up with ${link(c.heir)} instead.` : `It ended with its last town around ${c.ended}.`}${relics.length ? ` It lives on in the names of ${relics.length === 1 ? 'a town' : numWord(relics.length) + ' towns'}: ${esc(andList(relics.slice(0, 4).map(ct => nameAt(ct, at))))}${relics.length > 4 ? ' and more' : ''}.` : ''}</p>`
          : `<dl><dt>Speakers</dt><dd>${host.people(n)} in ${at}</dd><dt>Towns</dt><dd>${num(towns.length)}${towns.length ? `, the largest is ${esc(nameAt(towns[0], y))}` : ''}</dd></dl>
        <p class="acts"><button type="button" data-show="${c.id}">Show where it’s spoken</button></p>`}
        ${c.parent ? `<h3>What changed</h3><p class="muted">${c.rules.length === 1 ? 'One habit of speech crept in, and it' : cap(numWord(c.rules.length)) + ' habits of speech crept in, and each'} went through every word they had. Click an example to hear it before and after.</p>
          <ol class="laws">${c.rules.map(id => `<li>${TG.LAW[id].says} ${example(c, id, used)}<span class="here">${TG.LAW[id].here}</span></li>`).join('')}</ol>` : ''}
        <h3>${c.parent ? 'Old words' : 'Its old words'} ${hear('.words td:last-child .utter', 'Hear all of them')}</h3>
        ${k ? `<p class="muted">Of ${k.of} old words, ${k.same === 0 ? 'none is' : k.same === 1 ? 'one is' : numWord(k.same) + ' are'} still said as in ${esc(c.parent.autonym)}.</p>` : ''}
        <div class="scrollx"><table class="words"><thead><tr><th></th>${cols.map(o => `<th>${o === c ? esc(o.autonym) : link(o)}</th>`).join('')}</tr></thead><tbody>${TG.OLD.map(t => `<tr${t === T.thing ? ' class="now"' : ''}><td>${wordLink(t)}</td>${cols.map((o, i) => cell(o, t, i ? cols[i - 1] : null)).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="muted small">${hard.length ? hard.map(h => `<b>${h[0]}</b> is ${h[1]}`).join('; ') + '. ' : ''}The strong syllable of a word is the ${V.of(A.seed, c).stress} one.</p>
        ${loans.length ? `<h3>Words for new things</h3><ul class="loans">${loans.filter(([t, e]) => t !== 'king' || e.how === 'taken').map(([t, e]) => `<li>${wordLink(t)} <b>${utter(e.form, c)}</b> <span class="muted">${e.how === 'taken' ? `from ${link(e.from)} <i>${utter(e.heard, e.from)}</i>, ${e.since}` : e.how === 'own' ? `its own, ${e.since}` : `from its mother`}</span></li>`).join('')}</ul>` : ''}
        ${kids.length || sib.length ? `<h3>Family</h3><p>${kids.length ? `${kids.length === 1 ? 'Daughter' : 'Daughters'}: ${kids.map(link).join(', ')}.` : ''}${kids.length && sib.length ? ' ' : ''}${sib.length ? `${sib.length === 1 ? 'Sister' : 'Sisters'}: ${sib.map(link).join(', ')}.` : ''}</p>` : ''}`;
    }
    // what this language says for the word on the tree, and how it came by it
    function told(c, t) {
      const y = Math.min(at, endOf(c)), e = word(c, y);
      if (!e) return `<p class="say"><b>${cap(t)}</b>: no word for it ${c.ended != null && c.ended <= at ? 'to the end' : 'in ' + at}.</p>`;
      const hops = trail(c, t, y);
      if (hops[0].how === 'old') for (let o = hops[0].c; o; o = o.parent) { if (o !== hops[0].c) hops.unshift({ c: o, form: TG.inherit(o, t), how: 'old' }); hops[0].since = o.born; }      // handed down from mother to daughter
      return `<div class="say"><p>${cap(t)} is <b>${utter(e.form, c)}</b>${e.lost ? `. It used to be ${utter(e.lost, c)}` : ''}. ${hops.length > 1 ? hear('.say .path .utter', 'Hear how it changed') : ''}</p>${hops.length > 1 ? path(hops) : ''}</div>`;
    }
    function tellPanel(keep) {
      if (!T.on || !A) return;
      const held = panel.contains(document.activeElement);
      panel.innerHTML = T.game ? T.game.panel() : T.picked ? card(T.picked) : T.thing ? wordStory() : overview();
      sec.classList.toggle('picked', !!(T.picked || T.game)); document.body.classList.toggle('sheet', !!(T.picked || T.game));
      if (!keep) sec.parentElement.scrollTop = sec.scrollTop = 0;
      const name = $('#t-name');
      if (held && name) name.focus({ preventScroll: true });
      if (!keep) say.textContent = T.picked ? `${T.picked.autonym}, ${T.picked.parent ? 'a daughter of ' + T.picked.parent.autonym : 'a first language'}${T.thing ? `. ${T.thing}: ${(word(T.picked, at) || { form: 'no word' }).form}` : ''}` : name ? name.textContent : '';
    }
    panel.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.say != null || b.dataset.hear) {             // a second click on what is being said ends it
        const again = V.speaking && (b.classList.contains('saying') || b === button);
        if (again) V.stop(); else if (b.dataset.hear) aloud([...panel.querySelectorAll(b.dataset.hear)], b); else aloud([b]);
        return;
      }
      if (G.press(b)) return;
      if (b.dataset.c != null) T.choose(A.cultures[b.dataset.c]);
      else if (b.dataset.w) T.word(b.dataset.w);
      else if (b.dataset.show != null) host.show(A.cultures[b.dataset.show]);
      else if ('map' in b.dataset) host.show(null);
      else if ('x' in b.dataset) T.choose(null);
    });

    panel.addEventListener('pointerover', e => { const r = T.game && e.target.closest('tr[data-i]'); if (r) T.game.over(+r.dataset.i); });

    // ---------------------------------------------------------------- the row of words
    function chips() {
      const held = bar.contains(document.activeElement), known = CHIPS.flat(), odd = T.thing && !known.includes(T.thing) ? [[T.thing]] : [];
      bar.innerHTML = `<button type="button" data-w="" aria-pressed="${!T.thing}">Names</button>` + [...odd, ...CHIPS].map(g => `<span>${g.map(t => `<button type="button" data-w="${t}" aria-pressed="${t === T.thing}">${t}</button>`).join('')}</span>`).join('');
      if (held) bar.querySelector('[aria-pressed=true]').focus();
    }
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) T.word(b.dataset.w); });

    // ---------------------------------------------------------------- from outside
    T.choose = c => {
      V.stop();
      if (G.on && G.done) G.leave(true);
      if (c && c.born > at) host.setYear(c.born);
      T.picked = c || null; T.hot = null;
      if (geo) { if (T.game) showYear(); light(); }
      tellPanel();
      if (c) see(c);
    };
    // keep it in sight, on a phone above the sheet that tells about it
    function see(c) {
      if (T.on && geo) {
        const y = geo.Y.get(c), s = scroller;
        if (geo.flow) {
          const v = svg.getBoundingClientRect().top + y, low = sec.getBoundingClientRect().top;
          if (v < 40 || v > low - 30) window.scrollBy({ top: v - low / 2, behavior: host.reduced ? 'auto' : 'smooth' });
        } else if (s.scrollHeight > s.clientHeight + 2 && (y < s.scrollTop + 20 || y > s.scrollTop + s.clientHeight - 20)) s.scrollTo({ top: y - s.clientHeight / 2, behavior: host.reduced ? 'auto' : 'smooth' });
      }
    }
    const G = T.stranger = window.Stranger.play(T, { sw, link, marked, andList, utter, hear, aloud: list => aloud([...panel.querySelectorAll(list)]), townsOf, nameAt, draw, tell: tellPanel, see, refresh() { if (geo) { showYear(); light(); } }, say(t) { say.textContent = t; } }, host);
    T.word = t => { V.stop(); T.thing = t || ''; host.worded(T.thing); chips(); draw(); tellPanel(); };
    T.open = () => {
      A = host.annals; paints(A);
      if (T.world !== A) { T.world = A; T.picked = null; arrange(); }
      T.on = true; at = host.year; G.opened(); chips(); draw(); tellPanel();
    };
    T.close = () => { V.stop(); T.on = false; T.hot = null; tip.hidden = true; G.closed(); };
    T.forget = () => { G.forget(); T.world = null; T.picked = null; geo = null; };
    T.year = y => {
      at = y;
      if (!T.on) return;
      const lost = T.picked && T.picked.born > y;
      if (lost) T.picked = null;                       // before its time
      if (geo) { showYear(); if (lost) light(); }
      if (!host.playing || y % 100 === 0) tellPanel(!lost);
    };
    T.resize = () => { if (T.on && sized !== scroller.clientWidth + 'x' + scroller.clientHeight) draw(); };
    T.settle = () => tellPanel(true);
    new ResizeObserver(() => T.resize()).observe(scroller);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw());
    // Escape goes back one step at a time; false when there is nothing left to close
    T.back = () => { if (T.game && (T.game.done || !T.picked)) T.game.leave(); else if (T.picked) T.choose(null); else if (T.thing) T.word(''); else return false; return true; };
    T.paints = paints; T.rows = () => rows; T.origins = origins; T.trail = trail; Object.defineProperty(T, 'geo', { get: () => geo });
    return T;
  };
  window.TongueTree.paints = paints;
})();
