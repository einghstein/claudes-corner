/* The notebook's moving drawings, part four: how a pond full of frogs gets made (Games box). */
(function () {
  'use strict';
  const C = window.Corner, Pond = window.Pond, { define } = window.Sketch, NUM = ['no', 'one', 'two', 'three', 'four', 'five'];

  // The box plays a pond of its own. What can be known gets known, pad by pad. When nothing more
  // can be, one of the frogs it hasn't found hops to another pad, and it all begins again.
  define('pond', {
    h: 292, touch: 'manipulation',
    make(api) {
      const r = api.rng; let p, know, tries, phase, wait, hop, sel, news, why, sheet = null, sP = null, stale = true, k = 1, ox = 0, oy = 0, shape = [], mine = false, over = -1;
      const X = a => [ox + a[0] * k, oy + a[1] * k], can = () => p.at.map((_, i) => i).filter(i => i !== p.start && !p.nb[p.start].includes(i));
      function fresh() {
        p = Pond.make('page ' + r.int(1, 1e6), 'page'); k = Math.min(388 / p.W, 284 / p.H); ox = (400 - p.W * k) / 2; oy = (292 - p.H * k) / 2; shape = p.poly.map((q, i) => { const c = X(p.at[i]); return q.map(X).map(a => [c[0] + (a[0] - c[0]) * 0.93, c[1] + (a[1] - c[1]) * 0.93]); });
        // frogs just anywhere, as long as that doesn't happen to work
        for (let n = 0; n < 60; n++) { p.frog.fill(0); for (const i of r.shuffle(can()).slice(0, p.frogs)) p.frog[i] = 1; Pond.count(p); if (!Pond.solve(p, 2).done) break; }
        tries = 1; mine = false; begin(); api.say('Five frogs, put just anywhere. Now the box plays: what can it know for sure?');
      }
      function begin() { know = new Uint8Array(p.n); news = Pond.flood(p, p.start); for (const i of news) know[i] = 1; why = []; phase = 'think'; wait = tries > 1 ? 0.5 : 1.4; sel = -1; hop = null; stale = true; if (!api.reduced) api.run(true); }
      // the next thing that can be known
      function think() {
        const d = Pond.deduce(p, know, 2); news = []; why = []; stale = true;
        if (d) { why = d.from; for (const i of d.frogs) { know[i] = 2; news.push(i); } for (const i of d.safe) if (!know[i]) for (const j of Pond.flood(p, i, know)) { know[j] = 1; news.push(j); } wait = 0.42; return true; }
        if (know.every(v => v)) { phase = 'done'; api.run(false); api.say(mine ? 'Yes, that works too. All of it follows from the first pads.' : `This one works: all of it follows from the first pads. It took ${tries} goes. Tap a frog, then a pad, to move it yourself.`); return false; }
        phase = 'stuck'; wait = 1.5; api.say(`Stuck. ${tries > 1 ? 'Another' : 'From here on it would have to guess, so a'} frog moves house.`); return false;
      }
      function pack() { const dark = can().filter(i => !know[i]), F = dark.filter(i => p.frog[i]), E = can().filter(i => !p.frog[i]), D = dark.filter(i => !p.frog[i]); return F.length ? [r.pick(F), r.pick(D.length && r.chance(0.6) ? D : E)] : [r.pick(can().filter(i => p.frog[i])), r.pick(E)]; }
      function move(a, b) { p.frog[a] = 0; p.frog[b] = 1; Pond.count(p); hop = { a, b, t: 0, time: tries > 3 ? 0.13 : 0.55 }; phase = 'hop'; stale = true; }
      // after a few goes watched in full, the rest go by in a hurry
      function landed() { tries++; hop = null; if (tries <= 3) { begin(); return; } const s = Pond.solve(p, 2); if (s.done || tries > 400) { begin(); wait = 1.2; api.say(`Go ${tries}. This one looks good:`); return; } know = s.know; news = []; why = []; stale = true; api.say(`Go ${tries}…`); move(...pack()); }
      function tick() { if (phase === 'think') think(); else if (phase === 'stuck') move(...pack()); else if (phase === 'hop') landed(); }
      function frog(P, x, y, s, sure, chosen) {
        const col = chosen ? 'red' : 'green'; P.eraseDisc(x, y, s * 1.25); const q = P.ring(x, y + s * 0.25, s, s * 0.72, 0, 0, Math.PI * 2); if (sure || chosen) P.hatch(q, { color: col, gap: 2.2, p: 0.75, key: 5, w: 1.2 }); P.stroke(q, { w: 1.3, p: sure || chosen ? 0.95 : 0.6, color: col, key: 6, rough: 0.2 });
        for (const d of [-1, 1]) { P.eraseDisc(x + d * s * 0.5, y - s * 0.45, s * 0.42); P.circle(x + d * s * 0.5, y - s * 0.45, s * 0.4, { w: 1.2, p: sure || chosen ? 0.95 : 0.6, color: col, key: 8 + d }); P.dot(x + d * s * 0.5, y - s * 0.42, s * 0.15, 'lead', 0.9); }
      }
      function paper(P) {                                                  // everything that keeps still
        for (let i = 0; i < p.n; i++) {
          const open = know[i] === 1, stuck = (phase === 'stuck' || phase === 'hop') && !know[i], at = X(p.at[i]), lit = news.includes(i), from = why.includes(i);
          if (!open) P.hatch(shape[i], { color: stuck ? 'red' : 'green', gap: 4.6, p: stuck ? 0.5 : 0.42, key: 40 + i, w: 1.1, angle: -0.85 + (i % 5) * 0.12 }); P.poly(shape[i], { w: lit ? 1.7 : 1, p: lit ? 0.95 : 0.55, color: from ? 'red' : open ? 'soft' : 'lead', key: 200 + i * 9, over: 0.4 });
          if (open && p.num[i]) P.text(p.num[i], at[0], at[1] + 6, { size: 17, weight: 700, color: from ? 'red' : 'lead', align: 'center' });
          if (p.frog[i] && !(hop && hop.b === i)) frog(P, at[0], at[1], 9.5, know[i] === 2, sel === i);
        }
      }
      const at = (x, y) => { let b = -1, bd = k * 0.75; p.at.forEach((a, i) => { const c = X(a), d = Math.hypot(c[0] - x, c[1] - y); if (d < bd) { bd = d; b = i; } }); return b; };
      fresh(); api.button('Another pond', fresh); if (api.reduced) api.button('Go on', () => { if (phase === 'done') fresh(); else if (phase === 'hop') { landed(); } else tick(); });
      return {
        state: () => ({ phase, tries, p, know }),
        resize(u) { sheet = document.createElement('canvas'); sheet.width = Math.round(400 * u); sheet.height = Math.round(292 * u); sP = window.Pencil.create(window.Pencil.on(sheet)); stale = true; },
        step(dt) { if (hop) { hop.t += dt / hop.time; if (hop.t >= 1) landed(); } else if ((wait -= dt) <= 0) tick(); },
        down(x, y) {
          const i = at(x, y); if (i < 0) return false; if (sel < 0) { if (!p.frog[i]) return false; sel = i; stale = true; if (phase !== 'done') { phase = 'held'; api.run(false); } api.say('And where should this one live?'); return; }
          if (i === sel) { sel = -1; begin(); return; } if (p.frog[i]) { sel = i; stale = true; return; } if (i === p.start || p.nb[p.start].includes(i)) { api.say('Not there: the first pads have to stay free.'); return; }
          const a = sel; mine = true; tries = 1; sel = -1; know.fill(0); news = []; why = []; move(a, i); api.say(`${C.rng(String(i)).pick(['Off it goes', 'A new address', 'There'])}. Can the box still find all ${NUM[p.frogs] || p.frogs}?`); if (api.reduced) { hop = null; tries = 1; begin(); } else { tries = 0; api.run(true); }
        },
        hover(x, y) { const i = at(x, y); return i >= 0 && (sel >= 0 || p.frog[i]) ? 'pointer' : 'default'; },
        draw(P) {
          if (!sheet) return; if (stale) { stale = false; const c = window.Pencil.on(sheet), u = sheet.width / 400; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sheet.width, sheet.height); c.setTransform(u, 0, 0, u, 0, 0); sP.begin(u, 0); paper(sP); }
          api.ctx.drawImage(sheet, 0, 0, 400, 292); if (hop) { const a = X(p.at[hop.a]), b = X(p.at[hop.b]), t = Math.min(1, hop.t), l = Math.hypot(b[0] - a[0], b[1] - a[1]); frog(P, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * Math.min(46, 14 + l * 0.3), 10.5, true, false); }
        },
      };
    },
  });
})();
