/* A stranger at the gate: a guessing game on the family tree of the languages. Someone comes to a
   town where nobody understands them, points at five things and says what they are; you find out
   where they are from by asking in one language after the other. The names of a people's towns show
   what its words look like, and the habits of a daughter tell how she bends her mother's.
   window.Stranger: meet() picks who comes and which five words give them away; play() is the game
   in the panel beside the tree (tree.js hands it the panel while it is on). */
(function () {
  'use strict';
  const C = window.Corner, TG = window.Tongues, V = window.Voice;
  // things one can point at
  const POINT = ['water', 'fire', 'sun', 'moon', 'star', 'rain', 'stone', 'tree', 'fish', 'bird', 'eye', 'hand', 'tooth', 'bread', 'salt', 'one', 'two', 'three'];
  const line = c => { const out = []; for (; c; c = c.parent) out.unshift(c); return out; };
  const alive = (ct, y) => ct.founded <= y && (ct.ended == null || ct.ended > y);
  const popAt = (A, ct, y) => ct.pops[(y / A.STEP) | 0] || 0;
  const say = (c, thing, y) => TG.word(c, thing, y).form;

  // how a word came down to a language: one step for each mother, with the laws that can be heard in it
  function descent(c, thing) {
    const steps = [];
    let w = null;
    for (const o of line(c)) {
      const from = w, laws = [];
      if (o.parent) o.rules.forEach((id, i) => { if (TG.apply(o.rules.slice(0, i), from) !== TG.apply(o.rules.slice(0, i + 1), from)) laws.push(id); });
      w = TG.inherit(o, thing);
      steps.push({ c: o, form: w, laws });
    }
    return steps;
  }

  // Who comes, in a year, and what they say: { gate, here, home, from, days, things, forms }, or null
  // while too few languages are spoken. days(ct) gives the days of travel from that town to all others.
  // kind: someone whose language has a mother that is still spoken, for a first meeting.
  function meet(A, y, key, days, kind) {
    const rnd = C.rng('stranger:' + key), live = A.cultures.filter(c => TG.spoken(c, y));
    if (live.length < 4) return null;
    const towns = A.cities.filter(ct => alive(ct, y)).sort((a, b) => popAt(A, b, y) - popAt(A, a, y));
    // one of the great towns, if there is a way to it from somewhere else
    for (const gate of rnd.shuffle(towns.slice(0, 6))) { const q = arrive(A, y, live, towns, gate, days(gate), rnd, kind); if (q) return q; }
    return null;
  }
  function arrive(A, y, live, towns, gate, far, rnd, kind) {
    const here = TG.speechAt(gate, y);
    // people who could have walked or sailed here; a daughter among sisters makes the best riddle
    const kin = c => live.filter(o => TG.rootOf(o) === TG.rootOf(c)).length, pool = [];
    for (const c of live) {
      if (c === here) continue;
      const from = towns.find(ct => TG.speechAt(ct, y) === c && isFinite(far[ct.id]));
      if (from) pool.push({ c, from, w: c.parent ? 1 : kin(c) > 1 ? 0.5 : 0.25 });
    }
    if (kind && pool.some(p => p.c.parent && live.includes(p.c.parent))) for (const p of pool) if (!p.c.parent || !live.includes(p.c.parent)) p.w = 1e-6;
    while (pool.length) {
      let r = rnd() * pool.reduce((s, p) => s + p.w, 0), i = 0;
      while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
      const { c, from } = pool.splice(i, 1)[0], things = tellTale(A, y, c, live, rnd);
      if (things) return { key: `${A.seed}/${y}/${from.id}/${gate.id}`, gate, here, home: c, from, days: far[from.id], things, forms: things.map(t => say(c, t, y)) };
    }
    return null;
  }
  // Five words that nobody else says all alike, and in which the habits of this language can be heard.
  function tellTale(A, y, c, live, rnd) {
    const others = live.filter(o => o !== c), forms = new Map(POINT.map(t => [t, say(c, t, y)])), laws = new Map(POINT.map(t => [t, descent(c, t).flatMap(s => s.laws.map(id => s.c.id + id))]));
    const differs = others.map(o => new Set(POINT.filter(t => say(o, t, y) !== forms.get(t)))), near = others.map(o => (TG.rootOf(o) === TG.rootOf(c) ? 1 : 0.1));
    let best = null, top = -1;
    for (let k = 0; k < 90; k++) {
      const pick = rnd.shuffle(POINT.slice()).slice(0, 5);
      if (new Set(pick.map(t => forms.get(t))).size < 5) continue;                        // two things with one name would only confuse
      let score = 3 * new Set(pick.flatMap(t => laws.get(t))).size, ok = true;
      differs.forEach((d, i) => { const n = pick.filter(t => d.has(t)).length; if (!n) ok = false; score += near[i] * Math.min(2, n); });
      if (ok && score > top) { top = score; best = pick; }
    }
    return best && best.sort((a, b) => POINT.indexOf(a) - POINT.indexOf(b));
  }

  // ------------------------------------------------------------------ the picture at the top of the panel
  // the things they point at, each in a box of 24 by 24
  const PIC = {
    water: '<path d="M2 9q2.5-3 5 0t5 0 5 0 5 0M2 15q2.5-3 5 0t5 0 5 0 5 0"/>', fire: '<path d="M12 2.5c1 4.5 6 6.5 6 12a6 6 0 0 1-12 0c0-3 2-4.5 2.4-7.5 1.8.8 2.6 2 2.8 3.600C12.4 8.5 12.8 5.5 12 2.500z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', moon: '<path d="M15.5 3.500a9 9 0 1 0 5 12.500A8 8 0 0 1 15.5 3.500z"/>',
    star: '<path d="M12 2.500l2.8 6.2 6.7.7-5 4.5 1.5 6.6-6-3.5-6 3.5 1.5-6.6-5-4.5 6.7-.7z"/>', rain: '<path d="M7 12.500a4 4 0 0 1 .4-8 5.2 5.2 0 0 1 9.8 1.4 3.4 3.4 0 0 1-.2 6.600zM8 16l-1.2 4M12.5 16l-1.2 4M17 16l-1.2 4"/>',
    stone: '<path d="M3 19c-1-5 2-11 8-11.500S21 13 21 19zM9 12l3 2 4-1"/>', tree: '<path d="M12 22v-8M12 18l3-2.500M7.5 14a5.5 5.5 0 0 1-.7-8.5 5.5 5.5 0 0 1 10.4 0A5.5 5.5 0 0 1 16.5 14z"/>',
    fish: '<path d="M2 12c4-6.5 11.5-6.5 15 0-3.5 6.5-11 6.5-15 0zM17 12l5-4v8zM6.5 11h.1"/>', bird: '<path d="M2 11.500c4-4.5 7.5-4 10 2 2.5-6 6-6.5 10-2"/>', eye: '<path d="M2 12c5-7 15-7 20 0-5 7-15 7-20 0z"/><circle cx="12" cy="12" r="3"/>',
    hand: '<path d="M7.5 13V6.500a1.5 1.5 0 0 1 3 0V11 4.500a1.5 1.5 0 0 1 3 0V11 5.500a1.5 1.5 0 0 1 3 0V12 8.500a1.5 1.5 0 0 1 3 0V15c0 4-2.8 6.5-6.5 6.5-3.2 0-5-1.6-6.3-4.200L4 13.500a1.5 1.5 0 0 1 2.6-1.400z"/>',
    tooth: '<path d="M7 3.500c2-.8 3 .8 5 .8s3-1.6 5-.8c3 1.2 3 5 2 8-1 2.6-1 9-3 9s-1-6.5-4-6.5-2 6.5-4 6.5-2-6.4-3-9c-1-3-1-6.8 2-8z"/>', bread: '<path d="M4.5 19.500v-7.200C2 10.5 3 6 7 6h10c4 0 5 4.5 2.5 6.300v7.200zM9 10l1.5 3M13.5 10l1.5 3"/>',
    salt: '<path d="M2.5 19c4-1 6-9.5 9.5-9.500s5.5 8.5 9.5 9.500zM11 14h.1M13.5 16h.1M9.5 16.500h.1"/>', one: '<circle cx="12" cy="12" r="3.6"/>', two: '<circle cx="6.8" cy="12" r="3.6"/><circle cx="17.2" cy="12" r="3.6"/>',
    three: '<circle cx="12" cy="6.8" r="3.6"/><circle cx="6.5" cy="16.5" r="3.6"/><circle cx="17.5" cy="16.5" r="3.6"/>',
  };
  const bubble = (thing, form) => `<svg x="243" y="15" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#10141d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PIC[thing]}</svg><text x="261" y="75" text-anchor="middle">${C.esc(form)}</text>`;
  // the town's gate with a guard in its light, and the stranger, whose cloak is grey until you know their people
  const scene = (thing, form, cloak, cls) => `<svg class="gate${cls || ''}" viewBox="0 0 328 124" role="img" aria-label="A stranger with a staff, in front of a town’s gate">
    <path fill="#1a2231" d="M0 28h14v10h12V28h14v10h12V28h14v10h12V28h14v10h12V28h12v80H0z"/><path fill="#eeb25e" d="M36 108V72a22 22 0 0 1 44 0v36z"/><path fill="#fff" opacity=".16" d="M36 108V72a22 22 0 0 1 44 0l-8 36z"/>
    <path fill="#0d121c" d="M48 108c0-15 3-23 10-23s10 8 10 23z"/><circle cx="58" cy="78" r="6.3" fill="#0d121c"/><path stroke="#0d121c" stroke-width="2" d="M73 62v46"/><path fill="#0d121c" d="M73 55l3 9h-6z"/>
    <circle cx="96" cy="62" r="9" fill="#eeb25e" opacity=".2"/><circle cx="96" cy="62" r="3.2" fill="#eeb25e"/><path fill="#141b28" d="M0 107h328v17H0z"/><path fill="#eeb25e" opacity=".13" d="M36 107h44l26 17H24z"/>
    <path stroke="#8d6f4b" stroke-width="2.8" stroke-linecap="round" d="M183 60l2 48"/><circle cx="148" cy="86" r="8" fill="#5d4c39"/><path class="cloak" fill="${cloak || '#7d899c'}" d="M145 109c0-22 5-34 17-34s17 12 17 34z"/><path class="cloak" fill="${cloak || '#7d899c'}" d="M170 82l15-3 1 6-13 7z"/>
    <circle cx="163" cy="69" r="6.5" fill="#d3a781"/><path fill="#4a3d2f" d="M148 66c4-2 7-3 8-9 1-4 12-4 14 0 1 6 4 7 8 9-6 3-24 3-30 0z"/>
    <path fill="#e7ebf1" d="M213 6h96a13 13 0 0 1 13 13v54a13 13 0 0 1-13 13h-96a13 13 0 0 1-13-13v-1l-19 1 19-12V19a13 13 0 0 1 13-13z"/><g id="g-bubble">${bubble(thing, form)}</g></svg>`;

  // ------------------------------------------------------------------ the game
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = n => NUM[n] || C.fmt(n), cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const REC = () => Object.assign({ met: 0, home: 0, asked: 0, quiet: false }, C.store.get('globe:strangers', {}));

  function play(T, kit, host) {
    const { esc } = C, { sw, link, marked, andList, utter, hear } = kit, G = { on: false, q: null, asked: [], done: '' };
    let A = null, y = 0, live = [], timer = 0, at = 0;
    const same = c => G.q.things.filter((t, i) => say(c, t, y) === G.q.forms[i]).length, family = c => TG.rootOf(c) === TG.rootOf(G.q.home), alike = c => G.q.things.filter((t, i) => TG.similar(say(c, t, y), G.q.forms[i])).length;
    const spoken = c => TG.spoken(c, y), known = c => c === G.q.here || G.asked.includes(c), count = () => G.asked.length;

    // ---- starting, asking, ending
    let next = null;                                     // who comes next, found out only once
    const peek = () => { const A = host.annals, n = REC().met; if (!A) return null; if (!next || next.A !== A || next.y !== host.year || next.n !== n) next = { A, y: host.year, n, q: meet(A, host.year, `${A.seed}/${host.year}/${n}`, host.days, n < 2) }; return next.q; };
    G.waiting = () => !!G.q && !G.done && G.A === host.annals && y === host.year;
    function show(on) { G.on = on; T.game = on ? G : null; document.body.classList.toggle('guessing', on && T.on); }
    G.start = () => {
      const q = peek();
      if (!q) return false;
      G.q = q; A = G.A = host.annals; y = host.year;
      G.asked = []; G.done = ''; at = 0; live = A.cultures.filter(spoken);
      enter(); greet(); return true;
    };
    // their voice is their own, but they talk the way their family does: which syllable is strong, how it rises and falls
    G.voice = () => V.who('stranger ' + G.q.key, `${A.seed}/${TG.rootOf(G.q.home).id}`);
    const loud = () => !REC().quiet, greet = () => { if (loud()) kit.aloud('.said td:nth-child(2) .utter'); };
    function enter() { show(true); T.picked = null; host.still(); if (T.thing) T.word(''); else { kit.draw(); kit.tell(); } }
    G.resume = () => { if (G.waiting()) enter(); else G.start(); };
    G.leave = keep => { if (!G.on) return; V.stop(); show(false); clearInterval(timer); if (G.done) G.q = null; if (!keep) T.picked = null; kit.draw(); kit.tell(); };
    G.forget = () => { if (G.on) { V.stop(); show(false); } clearInterval(timer); G.q = null; G.done = ''; };
    G.can = c => !G.done && spoken(c) && !known(c);
    G.ask = c => {
      if (!G.can(c)) return;
      G.asked.unshift(c); T.picked = c;
      if (c === G.q.home) return finish('found');
      kit.refresh(); kit.tell(true); kit.say(`${c.autonym}: ${result(c, true)}`);
      if (loud()) kit.aloud('.said td:nth-child(3) .utter');
    };
    function finish(how) {
      const r = REC(); r.met++; if (how === 'found') { r.home++; r.asked += count(); } C.store.set('globe:strangers', r);
      G.done = how; T.picked = G.q.home; kit.refresh(); kit.tell(); kit.see(G.q.home); if (loud()) kit.aloud('#t-name .utter'); else V.stop();
    }

    // ---- on the tree: how close each one came, and the families that are out
    G.note = c => (!spoken(c) ? '' : known(c) || G.done && c === G.q.home ? `${same(c)} of 5` : c === T.picked ? 'ask?' : '');
    G.out = c => !G.done && !family(c) && [G.q.here, ...G.asked].some(o => TG.rootOf(o) === TG.rootOf(c));
    // names that its own people gave their towns
    const places = c => kit.townsOf(c, y).filter(ct => ct.names.length === 1 && TG.rootOf(ct.cults[0][1]) === TG.rootOf(c)).map(ct => ct.names[0][1]);
    G.tip = c => { const n = places(c).slice(0, 3); return `<b>${esc(c.autonym)}</b>${!spoken(c) ? `<br>silent since ${c.ended}` : n.length ? `<br>towns like ${esc(andList(n))}` : ''}`; };

    // ---- the panel
    function result(c, plain) {
      const n = same(c), k = alike(c) - n, b = plain ? t => t : t => `<b>${t}</b>`;
      if (!family(c)) return b('Nothing alike.') + ' It’s a different family, so all of it is out.';
      return b(n ? `${cap(word(n))} of five the same` : 'None the same') + (k > 0 ? `, but ${word(k)} ${n ? 'more ' : ''}${k === 1 ? 'sounds' : 'sound'} alike.` : '.') + ' It’s the right family.';
    }
    const bends = c => c.rules.map(id => TG.LAW[id].brief).join('; ');
    function table() {
      const q = G.q, cols = [...G.asked, q.here].filter((c, i) => !i || family(c));             // what other families say is no use any more
      return `<div class="scrollx"><table class="words said"><thead><tr><th></th><th>the stranger ${hear('.said td:nth-child(2) .utter', 'Hear the stranger’s words')}</th>${cols.map((c, i) => `<th>${link(c)} ${hear(`.said td:nth-child(${i + 3}) .utter`, `Hear the words of ${c.autonym}`)}</th>`).join('')}</tr></thead><tbody>${q.things.map((t, i) => `<tr data-i="${i}"><td>${t}</td><td>${utter(q.forms[i])}</td>${cols.map(c => {
        const f = say(c, t, y); return f === q.forms[i] ? `<td class="hit">${utter(f, c)}</td>` : `<td>${utter(f, c, family(c) ? marked(q.forms[i], f) : '')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    function who(c) {
      const n = places(c), towns = kit.townsOf(c, y).length, kids = A.cultures.filter(o => o.parent === c && o.born <= y);
      return `<div class="who"><div class="head"><h3>${sw(c.css)}${esc(c.autonym)}</h3>${G.can(c) ? `<button type="button" class="primary" data-ask aria-label="Ask in ${esc(c.autonym)}">Ask them</button>` : ''}</div>
        <p>${c.parent ? `A daughter of ${link(c.parent)}. ` : 'One of the first languages, with no mother. '}${!spoken(c) ? `Nobody has spoken it since ${c.ended}, so there is nobody to ask.` : `Spoken in ${towns === 1 ? 'one town' : word(towns) + ' towns'}${n.length ? `, with names like ${andList(n.slice(0, 3).map(t => utter(t, c)))}` : ''}.`}</p>
        ${c.parent ? `<p>Its people took ${esc(c.parent.autonym)} and bent it: ${bends(c)}.</p>` : ''}
        ${spoken(c) && !G.can(c) ? `<p>${c === G.q.here ? 'They speak it here at the gate. ' : ''}${result(c)}</p>` : ''}
        ${kids.length ? `<h4>How its daughters bend it</h4><ul class="bends">${kids.map(k => `<li>${link(k)} ${bends(k)}${spoken(k) ? '' : ' <i>(silent)</i>'}</li>`).join('')}</ul>` : ''}</div>`;
    }
    const asks = () => (count() === 1 ? 'one question' : word(count()) + ' questions');
    function ending() {
      const q = G.q, c = q.home, up = line(c), cols = up.slice(-3), r = REC(), pop = q.from.pops[(y / A.STEP) | 0] || 0;
      return `<h2 id="t-name" tabindex="-1"><span>${G.done === 'found' ? 'They’re' : 'They were'} from ${utter(kit.nameAt(q.from, y))}</span></h2>${scene(q.things[at], q.forms[at], c.css)}
        <p>${G.done === 'found' ? `You found it with ${asks()}. ` : ''}It’s a town of ${host.people(pop)}, ${C.fmt(Math.round(q.days))} days from here, and what they speak is <b>${esc(c.autonym)}</b>.</p>
        <p class="acts"><button type="button" class="primary" data-home>Take them home</button> <button type="button" data-next>Another stranger</button></p>
        ${c.parent ? `<h3>How the words got like this ${hear('.words .utter', 'Hear each word on its way')}</h3><p>${up.slice(1).map(o => `${link(o)} bent ${esc(o.parent.autonym)}: ${bends(o)}.`).join(' ')}</p>
        <div class="scrollx"><table class="words"><thead><tr><th></th>${cols.map(o => `<th>${esc(o.autonym)}</th>`).join('')}</tr></thead><tbody>${q.things.map((t, i) => `<tr data-i="${i}"><td>${t}</td>${cols.map((o, j) => `<td>${utter(TG.inherit(o, t), o, j ? marked(TG.inherit(cols[j - 1], t), TG.inherit(o, t)) : '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p>It’s one of the first languages, so its words are as old as the people.</p>'}
        ${r.home ? `<p class="muted">${r.home === 1 ? 'That’s the first stranger you’ve helped.' : `You’ve helped ${word(r.home)} strangers, with ${(r.asked / r.home).toFixed(1)} questions each on average.`}</p>` : ''}`;
    }
    G.panel = () => {
      const q = G.q, c = T.picked, x = '<button type="button" class="x" data-leave aria-label="Leave the game">×</button>';
      G.rest();
      if (G.done) return x + ending();
      return `${x}<h2 id="t-name" tabindex="-1">A stranger at the gate</h2>${scene(q.things[at], q.forms[at], '', c || count() ? ' later' : '')}
        ${c || count() ? '' : `<p>They’ve come to <b>${esc(kit.nameAt(q.gate, y))}</b>, where people speak ${esc(q.here.autonym)}, and nobody understands them. So they point at five things and say what they are. Where are they from?</p>`}
        ${table()}
        ${c ? who(c) : count() ? `<p>${result(G.asked[0])}</p>` : '<p>Pick a language on the tree. The names of its towns show what its words look like, and once you know a mother’s words, the habits of her daughters lead you on.</p>'}
        <p class="acts quiet"><button type="button" data-tell>Tell me</button> <button type="button" data-sound aria-pressed="${loud()}" title="The stranger and the people you ask speak aloud">Sound</button>${count() ? ` <span class="muted">${cap(asks())} so far</span>` : ''}</p>`;
    };
    // what the overview says while nobody is playing
    G.door = () => (!peek() ? '' : `<div class="knock">${G.waiting() ? '<p><b>The stranger is still at the gate.</b></p>' : '<p><b>There’s a stranger at the gate.</b> They say five words, and nobody can tell where they’re from. Can you?</p>'}<p class="acts"><button type="button" class="primary" data-stranger>${G.waiting() ? 'Go back to them' : 'Listen to them'}</button></p></div>`);
    // a button in the panel; false if it isn't one of the game's
    G.press = b => {
      const d = b.dataset;
      if ('stranger' in d) G.resume(); else if (!G.on) return false;
      else if ('ask' in d) G.ask(T.picked); else if ('tell' in d) finish('told'); else if ('next' in d) { G.start(); } else if ('leave' in d) G.leave(); else if ('sound' in d) { const r = REC(); r.quiet = !r.quiet; C.store.set('globe:strangers', r); b.setAttribute('aria-pressed', String(!r.quiet)); if (r.quiet) V.stop(); else greet(); } else if ('home' in d) host.travel(G.q.gate, G.q.from); else return false;
      return true;
    };
    function point(i) { at = i; const g = C.$('#g-bubble'); if (!g) return clearInterval(timer); g.innerHTML = bubble(G.q.things[i], G.q.forms[i]); }
    const turn = () => { if (G.on && T.on && !document.hidden) point((at + 1) % 5); };
    G.over = i => { clearInterval(timer); point(i); };
    G.rest = () => { clearInterval(timer); if (!host.reduced && G.on && T.on) timer = setInterval(turn, 2600); };
    G.opened = () => { if (G.on && (G.A !== host.annals || y !== host.year)) G.forget(); document.body.classList.toggle('guessing', G.on); };
    G.closed = () => { V.stop(); clearInterval(timer); document.body.classList.remove('guessing'); };
    return G;
  }

  window.Stranger = { POINT, PIC, meet, descent, line, say, play, scene };
})();
