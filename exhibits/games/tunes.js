/* Songbird: what the bird sings. A tune is a phrase out of the piece the Music box writes for a word, the one that
   comes home at its end: all eight bars of it, or the first two and the last two. The comb has just the teeth
   it needs, as a real one would, and a spare or two if the tune uses too few. No drawing in here.
   Exposes window.Tunes { LEVELS, make(seed, level), FIVE } */
(function () {
  'use strict';
  const C = window.Corner;
  const WORDS = 'heron moth lantern willow pebble thimble acorn marble velvet saffron juniper paper candle harbour meadow kettle feather copper walnut ribbon button saddle cricket barley lilac pepper amber cobalt linen cherry hazel pigeon otter badger poppy clover ginger quartz lemon turnip'.split(' ');
  // teeth; which bars of the phrase; how many notes; the shortest time between two, in seconds; how many new ones at a time; the least step between two teeth
  const LEVELS = {
    five: { teeth: 5, bars: [0, 1, 6, 7], notes: [9, 13], quick: 0.3, more: 3, first: 2, step: 1, long: 9 },
    eight: { teeth: 8, bars: [0, 1, 2, 3, 4, 5, 6, 7], notes: [17, 26], quick: 0.26, more: 4, first: 3, step: 1, long: 15 },
    ear: { teeth: 5, bars: [0, 1, 7], notes: [6, 10], quick: 0.4, more: 2, first: 2, step: 2, long: 9 },
  };

  // a tune from one word in one style, or why not
  function cut(word, style, L) {
    const p = window.Composer.compose(word, style), B = p.barSteps, sec = p.sections.find((s, i) => s.name === 'A' && (i > 0 || p.sections[1].name !== 'A')), from = sec.from * B;
    const at = s => { const k = L.bars.indexOf(Math.floor((s - from) / B)); return k < 0 ? -1 : k * B + (s - from) % B; };
    const mel = p.notes.filter(n => n.voice === 'melody' && n.step >= from && n.step < from + 8 * B && at(n.step) >= 0).map(n => ({ t: at(n.step), midi: p.comb[n.tooth], vel: n.vel, dur: n.dur })).sort((a, b) => a.t - b.t);
    if (mel.length < L.notes[0] || mel.length > L.notes[1]) return 'length';
    const used = [...new Set(mel.map(n => n.midi))].sort((a, b) => a - b); if (used.length > L.teeth || used.length < L.teeth - 2) return 'teeth';
    for (let i = 2; i < mel.length; i++) if (mel[i].midi === mel[i - 1].midi && mel[i].midi === mel[i - 2].midi) return 'same';
    for (let i = 1; i < mel.length; i++) if (Math.abs(mel[i].midi - mel[i - 1].midi) > 12) return 'leap';
    if (L.step > 1) for (let i = 1; i < used.length; i++) if (used[i] - used[i - 1] < L.step) return 'close';
    // spare teeth: notes of the scale next to those it has
    const r = C.rng('spare:' + word + ':' + style), comb = used.slice();
    while (comb.length < L.teeth) { const free = p.comb.filter(m => !comb.includes(m) && m > comb[0] - 5 && m < comb[comb.length - 1] + 5 && comb.every(c => Math.abs(c - m) >= L.step)); if (!free.length) return 'teeth'; comb.push(r.pick(free)); comb.sort((a, b) => a - b); }
    // how fast: as written, but not too quick to follow and not so slow that it drags
    const steps = L.bars.length * B, gaps = mel.slice(1).map((n, i) => n.t - mel[i].t), least = Math.min(...gaps), slow = L.quick / least; let sp = Math.max(60 / (p.bpm * p.beatSteps), slow); if (sp * steps > L.long) sp = Math.max(slow, L.long / steps);
    const acc = p.notes.filter(n => n.voice === 'acc' && n.step >= from && n.step < from + 8 * B && at(n.step) >= 0).map(n => ({ t: at(n.step), midi: p.comb[n.tooth], vel: n.vel }));
    // the last bar of a piece has a rolled chord; give the phrase one too, so that it sounds finished
    return { word, style, styleName: p.styleName, title: p.title, keyName: p.keyName, meter: p.meter, bar: B, bars: L.bars.length, steps, sp, comb, acc, whole: L.bars.length === 8, notes: mel.map(n => ({ t: n.t, dur: n.dur, vel: n.vel, tooth: comb.indexOf(n.midi) })) };
  }

  // how much is new each time: bar by bar, long bars in two halves, a single note together with its neighbours
  function bits(tune, L) {
    const groups = []; for (let b = 0; b < tune.bars; b++) { const a = tune.notes.filter(n => Math.floor(n.t / tune.bar) === b); if (a.length > L.more) { const half = Math.ceil(a.length / 2); groups.push(half, a.length - half); } else if (a.length) groups.push(a.length); }
    for (let i = 0; i < groups.length - 1;) { const a = groups[i], b = groups[i + 1]; if (i === 0 && a < L.first || (a === 1 || b === 1) && a + b <= L.more) { groups.splice(i, 2, a + b); } else i++; }
    // what's still too much for one time is halved
    const out = []; let n = 0; for (const k of groups) { const parts = k > L.more ? Math.ceil(k / L.more) : 1; for (let j = 0, left = k; j < parts; j++) { const m = Math.ceil(left / (parts - j)); left -= m; n += m; out.push(n); } }
    return out;
  }

  function make(seed, level) {
    const L = LEVELS[level], r = C.rng('songbird:' + seed + ':' + level), styles = r.shuffle(Object.keys(window.Composer.STYLES)), day = /^day:/.test(seed), base = day ? r.pick(WORDS) : seed;
    for (let t = 0; t < 400; t++) { const k = Math.floor(t / styles.length), word = k ? `${base} ${k + 1}` : base, tune = cut(word, styles[t % styles.length], L); if (typeof tune === 'string') continue; tune.bits = bits(tune, L); tune.tries = t + 1; return tune; }
    return null;
  }
  // for two players, who make the tune up themselves: five notes that go with each other, and the first one again above
  const FIVE = [72, 74, 76, 79, 81, 84];
  window.Tunes = { LEVELS, make, cut, FIVE };
})();
