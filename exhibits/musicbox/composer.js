/* Composer — writes short pieces for a paper-strip music box. No DOM; exposes window.Composer.
   A piece is a key, a meter and a form (like A A B A), a chord progression per phrase with a
   cadence at its end, a two-bar motif developed to fit the chords, and an accompaniment in the
   style of the piece. It can only use the teeth its comb has: the scale of the key over three
   octaves (in minor, plus the raised seventh). Time is counted in sixteenth-note steps. */
(function () {
  'use strict';
  const C = window.Corner;

  // ------------------------------------------------------------------ styles
  // cells: rhythms for one bar, in steps (16ths), with weights; cad: rhythms for cadence bars
  const STYLES = {
    waltz: {
      name: 'Waltz', meter: '3/4', bar: 12, beat: 4, strong: [0], weak: [4, 8], bpm: [126, 150], minor: 0.3,
      form: ['A', 'A', 'B', 'A'], acc: 'oompah',
      cells: [[[4, 4, 4], 3], [[6, 2, 4], 3], [[4, 2, 2, 4], 2], [[8, 4], 2], [[2, 2, 4, 4], 1.5], [[6, 2, 2, 2], 1], [[4, 8], 1]],
      cad: [[[8, 4], 1], [[12], 2]],
    },
    lullaby: {
      name: 'Lullaby', meter: '6/8', bar: 12, beat: 6, strong: [0], weak: [6], bpm: [46, 56], minor: 0.15,
      form: ['A', 'A', 'B', 'A'], acc: 'rocking',
      cells: [[[6, 6], 2], [[4, 2, 6], 3], [[4, 2, 4, 2], 2], [[6, 4, 2], 2], [[2, 2, 2, 6], 1.5], [[12], 0.5]],
      cad: [[[6, 6], 1], [[12], 2]],
    },
    air: {
      name: 'Air', meter: '4/4', bar: 16, beat: 4, strong: [0, 8], weak: [4, 12], bpm: [80, 96], minor: 0.25,
      form: ['A', 'A', 'B', 'A'], acc: 'alberti',
      cells: [[[4, 4, 4, 4], 3], [[6, 2, 4, 4], 3], [[4, 2, 2, 8], 2], [[8, 4, 4], 2], [[4, 4, 8], 2], [[2, 2, 2, 2, 4, 4], 1.5], [[6, 2, 6, 2], 1], [[4, 2, 2, 4, 4], 1.5]],
      cad: [[[8, 8], 1], [[12, 4], 0.5], [[16], 2]],
    },
    nocturne: {
      name: 'Nocturne', meter: '4/4', bar: 16, beat: 4, strong: [0, 8], weak: [4, 12], bpm: [58, 68], minor: 0.85,
      form: ['A', 'B', 'A'], acc: 'arpeggio',
      cells: [[[6, 2, 8], 2], [[8, 4, 4], 3], [[4, 4, 8], 2], [[12, 2, 2], 1.5], [[6, 2, 4, 4], 2], [[4, 2, 2, 4, 4], 1], [[16], 0.6]],
      cad: [[[8, 8], 1], [[16], 2]],
    },
    jig: {
      name: 'Jig', meter: '6/8', bar: 12, beat: 6, strong: [0], weak: [6], bpm: [100, 114], minor: 0.3,
      form: ['A', 'A', 'B', 'B'], acc: 'jigbass',
      cells: [[[2, 2, 2, 2, 2, 2], 3], [[4, 2, 4, 2], 3], [[4, 2, 2, 2, 2], 2], [[6, 2, 2, 2], 1.5], [[2, 2, 2, 6], 1.5]],
      cad: [[[4, 2, 6], 1], [[6, 6], 1], [[12], 1]],
    },
  };

  // ------------------------------------------------------------------ keys and names
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
  const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const MAJOR_KEYS = [[0, 3], [7, 3], [2, 2], [5, 2], [9, 1], [10, 1], [3, 1]];       // [tonic pc, weight]
  const MINOR_KEYS = [[9, 3], [2, 2], [4, 2], [7, 1], [0, 1]];
  const FLAT_MAJOR = new Set([5, 10, 3]), FLAT_MINOR = new Set([2, 7, 0]);

  // chord transitions between scale degrees 0..6 (rows: from, columns: to)
  const MARKOV = {
    major: [
      [0, 2, 0.5, 3, 3, 2.5, 0.3],
      [0.3, 0, 0, 0.5, 4, 0.5, 0.8],
      [0.3, 0.5, 0, 2, 0.5, 3, 0],
      [2, 1, 0.3, 0, 3, 0.5, 0.5],
      [4, 0, 0.3, 0.5, 0, 2, 0],
      [0.5, 3, 0.5, 3, 1.5, 0, 0],
      [4, 0, 0.5, 0, 0.5, 1, 0],
    ],
    minor: [
      [0, 0.8, 1.5, 3, 3, 2.5, 1.2],
      [0.3, 0, 0, 0.3, 4, 0.3, 0],
      [0.5, 0.3, 0, 2, 0.8, 2.5, 0.8],
      [2, 0.8, 0.3, 0, 3.5, 0.8, 1],
      [4.5, 0, 0, 0.3, 0, 2, 0],
      [0.5, 2, 0.8, 2.5, 1.5, 0, 0.8],
      [1, 0, 3.5, 0.5, 0.5, 0.8, 0],
    ],
  };
  const ROMAN = { major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], minor: ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'VII'] };

  const TITLE_ADJ = ['Paper', 'Small', 'Sleeping', 'Winter', 'Silver', 'Borrowed', 'Last', 'Quiet', 'Lantern', 'Tin', 'Distant', 'Folded',
    'Patient', 'Morning', 'Velvet', 'Wandering', 'Hidden', 'Little', 'Rainy', 'Golden', 'Faraway', 'Clockwork', 'Lost', 'Summer'];
  const TITLE_NOUN = ['Moon', 'Sparrow', 'Harbour', 'Lighthouse', 'Garden', 'Carousel', 'Attic', 'Snowfall', 'Teacup', 'Balloon', 'Comet',
    'Orchard', 'Lantern', 'Ferry', 'Fox', 'Kite', 'Window', 'Station', 'Whale', 'Owl', 'Bicycle', 'Postcard', 'Tide', 'Swan'];

  function noteName(midi, flats) {
    return (flats ? FLAT : SHARP)[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  // ------------------------------------------------------------------ the composer
  function compose(seed, styleId) {
    const rnd = C.rng('musicbox:' + seed + ':' + styleId);
    const st = STYLES[styleId] || STYLES.waltz;
    const minor = rnd() < st.minor;
    const mode = minor ? 'minor' : 'major';
    const keys = minor ? MINOR_KEYS : MAJOR_KEYS;
    const tonicPc = rnd.weighted(keys.map(k => k[0]), keys.map(k => k[1]));
    const flats = minor ? FLAT_MINOR.has(tonicPc) : FLAT_MAJOR.has(tonicPc);
    const SC = minor ? MINOR : MAJOR;
    const bpm = Math.round(rnd.float(st.bpm[0], st.bpm[1]));

    // tonic of the middle register: between G3 and F#4
    let T = 60 + tonicPc; if (T > 66) T -= 12;
    // diatonic index d (0 = T) -> midi; `raise` lifts a minor seventh to the leading tone
    const midiOf = (d, raise) => {
      const o = Math.floor(d / 7), deg = ((d % 7) + 7) % 7;
      return T + 12 * o + SC[deg] + (raise && minor && deg === 6 ? 1 : 0);
    };

    // the comb: every scale note from the fifth below the tonic to two octaves and a fifth above it
    const dLow = -3, dHigh = 18;
    const combSet = new Set();
    for (let d = dLow; d <= dHigh; d++) { combSet.add(midiOf(d, false)); if (minor && ((d % 7) + 7) % 7 === 6 && d > 0) combSet.add(midiOf(d, true)); }
    const comb = [...combSet].sort((a, b) => a - b);
    const toothOf = m => comb.indexOf(m);

    // ---- harmony
    function progression(len, cadence, start) {
      const M = MARKOV[mode];
      for (let attempt = 0; attempt < 60; attempt++) {
        const ch = new Array(len);
        ch[0] = start;
        if (cadence === 'PAC') { ch[len - 1] = 0; ch[len - 2] = 4; }
        else { ch[len - 1] = 4; ch[len - 2] = rnd.weighted([1, 3, 5, 0], [3, 3, 1, 1]); }
        for (let i = 1; i < len - 2; i++) {
          const w = M[ch[i - 1]].slice();
          w[ch[i - 1]] = 0;
          ch[i] = rnd.weighted([0, 1, 2, 3, 4, 5, 6], w);
        }
        // the chord before the pre-cadence has to lead somewhere sensible
        if (len > 3 && M[ch[len - 3]][ch[len - 2]] < 0.5 && ch[len - 3] !== ch[len - 2]) continue;
        if (len > 3 && ch[len - 3] === ch[len - 2]) continue;
        return ch;
      }
      return cadence === 'PAC' ? [start, 3, 0, 5, 1, 3, 4, 0].slice(0, len) : [start, 5, 3, 0, 1, 5, 1, 4].slice(0, len);
    }
    const chordTones = deg => [deg, deg + 2, deg + 4].map(x => ((x % 7) + 7) % 7);
    const raiseFor = deg => minor && deg === 4;                  // in minor, V gets the leading tone
    function chordName(deg) {
      const root = midiOf(deg, false) % 12;
      const tones = chordTones(deg).map(x => midiOf(x + 7, raiseFor(deg)) % 12);
      const third = ((tones[1] - root) + 12) % 12, fifth = ((tones[2] - root) + 12) % 12;
      const nm = (flats ? FLAT : SHARP)[root];
      if (fifth === 6) return nm + '°';
      return third === 3 ? nm + 'm' : nm;
    }

    // ---- rhythm helpers
    const pickCell = (cells, avoid) => {
      for (let t = 0; t < 8; t++) {
        const c = rnd.weighted(cells.map(x => x[0]), cells.map(x => x[1]));
        if (!avoid || c.join() !== avoid.join()) return c;
      }
      return cells[0][0];
    };
    const onsets = cell => { const out = []; let s = 0; for (const d of cell) { out.push([s, d]); s += d; } return out; };
    const isStrong = s => st.strong.includes(s) || (st.bar === 16 && s === 8);

    // ---- melody: a walk on the scale that likes steps and small leaps, chord tones on strong
    // beats, leaps that recover, no ping-pong, and a pull toward where the phrase wants to be
    const MEL_LO = 7, MEL_HI = 18;          // diatonic range of the melody (C5..G6 in C)
    function chooseNote(st8, chordDeg, strong, target, spread, dir) {
      const { prev, prev2, prevInt } = st8;
      const ct = chordTones(chordDeg);
      let best = prev, bestScore = -1e9;
      for (let d = Math.max(MEL_LO, prev - 5); d <= Math.min(MEL_HI, prev + 5); d++) {
        const deg = ((d % 7) + 7) % 7, iv = d - prev, isCt = ct.includes(deg), a = Math.abs(iv);
        let s = -a * 0.3 - Math.max(0, a - 2) * 0.6;
        if (strong) s += isCt ? 1.6 : -3;
        else if (!isCt && a > 1) s -= 1.6;                          // non-chord tones only by step
        if (iv === 0) s -= 1.2;
        if (d === prev2 && iv !== 0) s -= 0.7;                       // no ping-pong
        if (Math.abs(prevInt) >= 3 && Math.sign(iv) === -Math.sign(prevInt) && a <= 2) s += 1.4;
        if (Math.abs(prevInt) >= 3 && Math.sign(iv) === Math.sign(prevInt)) s -= 1.5;
        if (dir) s += 0.5 * dir * Math.sign(iv);
        if (target != null) s -= Math.abs(d - target) * 0.22;
        s += rnd.normal() * (spread || 0.6);
        if (s > bestScore) { bestScore = s; best = d; }
      }
      return best;
    }

    // one phrase of melody over `chords`; returns { notes: [{step, dur, d, chord}], motif }.
    // `keep` = { notes, bars } reuses the first bars of an earlier phrase (an answering phrase).
    function phraseMelody(chords, cadence, motif, startD, opts, keep) {
      const out = [];
      const nb = chords.length;
      const S = { prev: startD, prev2: startD, prevInt: 0 };
      const push = d => { S.prevInt = d - S.prev; S.prev2 = S.prev; S.prev = d; };
      const place = (bar, cell, notesFor) => {
        onsets(cell).forEach(([s, dur], i) => {
          const d = notesFor(i, s, dur);
          out.push({ step: bar * st.bar + s, dur, d, chord: chords[bar] });
          push(d);
        });
      };
      // the phrase rises toward its middle and settles for the cadence
      const height = rnd.int(2, 5);
      const arch = b => startD + Math.round(height * Math.sin(Math.PI * Math.min(b, nb - 2) / (nb - 1.5)));
      const kept = keep ? keep.bars : 0;
      if (keep) {
        for (const n of keep.notes) if (n.step < kept * st.bar) { out.push(Object.assign({}, n, { chord: chords[Math.floor(n.step / st.bar)] })); push(n.d); }
      }
      // bars 1-2: the motif (invented here if not given)
      let mot = motif;
      if (!mot) {
        const cells = [pickCell(st.cells), null];
        cells[1] = pickCell(st.cells, rnd() < 0.6 ? cells[0] : null);
        const notes = [];
        let dir = rnd.sign();
        for (let b = 0; b < 2; b++) {
          onsets(cells[b]).forEach(([s], i) => {
            const d = chooseNote(S, chords[b], isStrong(s), arch(b) + (opts.lift || 0), 0.9, dir);
            notes.push(d); push(d);
            if (rnd() < 0.3) dir = -dir;
          });
        }
        S.prev = S.prev2 = startD; S.prevInt = 0;
        mot = { cells, offsets: notes.map(n => n - notes[0]), first: notes[0] };
      }
      // states the motif over bars [b0, b0+1], shifted to begin on a chord tone near `aimD`
      const statement = (b0, aimD, vary) => {
        const ct = chordTones(chords[b0]);
        let start = aimD;
        for (let k = 0; k < 4; k++) { if (ct.includes(((start % 7) + 7) % 7)) break; start += (k % 2 ? -k - 1 : k + 1); }
        let idx = 0;
        for (let b = 0; b < 2; b++) {
          const cell = vary && b === 1 ? pickCell(st.cells) : mot.cells[b];
          place(b0 + b, cell, (i, s) => {
            let d = vary && b === 1 ? chooseNote(S, chords[b0 + b], isStrong(s), aimD, 0.6)
              : start + (mot.offsets[idx] ?? 0);
            idx++;
            d = C.clamp(d, MEL_LO, MEL_HI);
            if (isStrong(s)) {   // keep strong beats on chord tones
              const c2 = chordTones(chords[b0 + b]);
              if (!c2.includes(((d % 7) + 7) % 7)) d += c2.includes((((d + 1) % 7) + 7) % 7) ? 1 : -1;
            }
            return C.clamp(d, MEL_LO, MEL_HI);
          });
        }
      };
      if (kept < 2) statement(0, motif ? startD : mot.first, false);
      if (kept < 4 && nb >= 4) statement(2, Math.round((S.prev + arch(2)) / 2) + rnd.pick([1, 2, -1, 2, 1]), rnd() < 0.35);
      // continuation: freer, a little busier, heading for the cadence note
      const goal = cadence === 'PAC' ? 7 + (startD > 11 ? 7 : 0) * 0 : rnd.pick([8, 11, 13]);   // tonic, or the 2nd / 5th / 7th over V
      for (let b = Math.max(4, kept); b < nb - 1; b++) {
        const cell = b === nb - 2 && rnd() < 0.5 ? pickCell(st.cells.filter(c => c[0].length >= 3)) : pickCell(st.cells);
        place(b, cell, (i, s) => chooseNote(S, chords[b], isStrong(s), b < nb - 2 ? arch(b) : (arch(b) + goal) / 2, 0.7));
      }
      // cadence bar: land on the goal on the downbeat. A phrase that closes ends at home: with one long note
      // if the tune steps into it, or by way of the third or the fifth below; one that asks a question may wander on.
      const cad = pickCell(st.cad), before = S.prev, closes = cadence === 'PAC';
      let home = goal;
      while (home - before > 4) home -= 7;
      while (before - home > 4) home += 7;
      if (home < MEL_LO) home += 7; if (home > MEL_HI) home -= 7;
      const aside = before === home || before >= home + 2, bar = closes && cad.length === 2 && !aside ? [st.bar] : cad;
      // (the free walk is always taken, so that a word keeps its tune from here on)
      const free = { prev: home, prev2: before, prevInt: home - before }, walk = [home];
      onsets(cad).slice(1).forEach(([s]) => { const d = chooseNote(free, chords[nb - 1], isStrong(s), goal, 0.3); free.prevInt = d - free.prev; free.prev2 = free.prev; free.prev = d; walk.push(d); });
      place(nb - 1, bar, i => {
        if (!closes) return walk[i];
        if (i === bar.length - 1) return home;
        return i ? (walk[i] > home ? home + 2 : home - 3) : bar.length === 2 ? home + 2 : home;
      });
      return { notes: out, motif: mot };
    }

    // ---- accompaniment patterns: [step within bar, which chord tone, octave offset]
    // chord tone index: 0 root, 1 third, 2 fifth; register base is the comb's low end
    const ACC = {
      oompah: { 12: [[0, 0, 0, 0.62], [4, 1, 1, 0.42], [4, 2, 1, 0.38], [8, 1, 1, 0.42], [8, 2, 1, 0.38]] },
      rocking: { 12: [[0, 0, 0, 0.58], [2, 2, 0, 0.4], [4, 1, 1, 0.42], [6, 2, 0, 0.45], [8, 1, 1, 0.4], [10, 2, 0, 0.38]] },
      alberti: { 16: [[0, 0, 0, 0.55], [2, 2, 0, 0.36], [4, 1, 1, 0.4], [6, 2, 0, 0.36], [8, 0, 0, 0.5], [10, 2, 0, 0.36], [12, 1, 1, 0.4], [14, 2, 0, 0.36]] },
      arpeggio: { 16: [[0, 0, 0, 0.55], [2, 2, 0, 0.38], [4, 0, 1, 0.4], [6, 1, 1, 0.42], [8, 2, 1, 0.4], [10, 0, 1, 0.36], [12, 2, 0, 0.38], [14, 1, 1, 0.34]] },
      jigbass: { 12: [[0, 0, 0, 0.62], [4, 2, 0, 0.36], [6, 2, 0, 0.5], [10, 1, 1, 0.36]] },
    };
    // a chord tone in the accompaniment register: the root as low as the comb allows; with
    // oct 0 other tones sit just above that bass, with oct 1 in the window just under the melody
    function accNote(deg, which, oct) {
      const tones = chordTones(deg);
      let bass = tones[0];
      while (bass - 7 >= dLow) bass -= 7;
      while (bass < dLow) bass += 7;
      let d;
      if (which === 0) d = bass + (oct ? 7 : 0);
      else {
        const lo = oct ? 0 : bass + 1;
        d = tones[which];
        while (d < lo) d += 7;
        while (d - 7 >= lo) d -= 7;
      }
      return midiOf(d, raiseFor(deg));
    }

    // ---- form
    const sections = [];
    const notes = [];               // {step, tooth, vel, voice}
    const chordMarks = [];          // {step, name, roman}
    const PH = 8;
    let barAt = 0, aMotif = null, aMel = null, aChords = null, bMotif = null, bMel = null, bChords = null;
    const form = st.form;
    form.forEach((sec, si) => {
      const isLast = si === form.length - 1;
      let chords, mel;
      if (sec === 'A') {
        const cadence = (form.length === 4 && form[1] === 'A' && si === 0 && form[2] !== 'A') ? 'HC' : 'PAC';
        if (!aChords) {
          aChords = progression(PH, cadence, 0);
          const r = phraseMelody(aChords, cadence, null, rnd.pick([9, 11, 7, 9]), {});
          aMotif = r.motif; aMel = r.notes;
          chords = aChords; mel = aMel;
        } else if (cadence === 'PAC' && aChords[PH - 1] !== 0) {
          // the answering phrase: same opening, a closing cadence
          chords = aChords.slice(0, PH - 2).concat([4, 0]);
          const r = phraseMelody(chords, 'PAC', aMotif, aMotif.first, {}, { notes: aMel, bars: PH - 2 });
          mel = r.notes;
          aChords = chords; aMel = mel;   // later A's repeat the closed version
        } else { chords = aChords; mel = aMel; }
      } else {
        if (!bChords) {
          const start = minor ? rnd.pick([2, 5, 3]) : rnd.pick([3, 5, 1]);
          const cadence = st.form.join('') === 'AABB' ? 'PAC' : 'HC';
          bChords = progression(PH, cadence, start);
          const r = phraseMelody(bChords, cadence, null, rnd.pick([11, 12, 13]), { lift: 1 });
          bMotif = r.motif; bMel = r.notes;
        }
        chords = bChords; mel = bMel;
      }
      sections.push({ name: sec, from: barAt, to: barAt + PH });
      const base = barAt * st.bar;
      for (const n of mel) {
        const m = midiOf(n.d, raiseFor(n.chord));
        const tooth = toothOf(m);
        if (tooth >= 0) notes.push({ step: base + n.step, tooth, vel: isStrong(n.step % st.bar) ? 0.95 : 0.8, voice: 'melody', dur: n.dur });
      }
      const pat = ACC[st.acc][st.bar];
      chords.forEach((deg, b) => {
        chordMarks.push({ step: base + b * st.bar, name: chordName(deg), roman: ROMAN[mode][deg] + (deg === 4 && minor ? '' : '') });
        const lastBar = isLast && b === chords.length - 1;
        for (const [s, which, oct, vel] of pat) {
          if (lastBar && s > 0) continue;
          const m = accNote(deg, which, oct);
          const tooth = toothOf(m);
          if (tooth >= 0) notes.push({ step: base + b * st.bar + s, tooth, vel, voice: 'acc' });
        }
      });
      barAt += PH;
    });
    // the last chord, rolled upward under the final melody note
    const endStep = (barAt - 1) * st.bar;
    [0, 2, 4, 7].forEach((x, i) => {
      const tooth = toothOf(midiOf(x, false));
      if (tooth >= 0) notes.push({ step: endStep + i, tooth, vel: 0.5, voice: 'acc' });
    });

    // tidy: one pin per tooth per step, and the accompaniment gives way to the melody
    const seen = new Map();
    notes.sort((a, b) => a.step - b.step || (a.voice === 'melody' ? -1 : 1));
    const clean = [];
    for (const n of notes) {
      const key = n.step * 64 + n.tooth;
      if (seen.has(key)) continue;
      // a tooth still ringing from the step just before would buzz: skip the softer one
      if (n.voice === 'acc' && (seen.has((n.step - 1) * 64 + n.tooth) || seen.has((n.step + 1) * 64 + n.tooth))) continue;
      seen.set(key, n);
      clean.push(n);
    }

    const keyName = (flats ? FLAT : SHARP)[tonicPc] + (minor ? ' minor' : ' major');
    const title = rnd() < 0.5
      ? `${st.name} for a ${rnd.pick(TITLE_ADJ)} ${rnd.pick(TITLE_NOUN)}`
      : `The ${rnd.pick(TITLE_ADJ)} ${rnd.pick(TITLE_NOUN)}`;
    return {
      seed, style: styleId, styleName: st.name, title, keyName, mode, meter: st.meter, bpm,
      barSteps: st.bar, beatSteps: st.beat, bars: barAt, steps: barAt * st.bar,
      comb, combNames: comb.map(m => noteName(m, flats && !(minor && (m - tonicPc + 1) % 12 === 0))),
      notes: clean, chords: chordMarks, sections, form: form.join(' '),
    };
  }

  window.Composer = { compose, STYLES, noteName };
})();
