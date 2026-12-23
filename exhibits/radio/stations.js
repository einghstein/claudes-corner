/* Radio: the stations. Each is a cellular automaton read out as music.
   A row automaton (rules 0-255) is read like a piano roll: each generation is one step of time,
   and a note sounds where a cell is born, higher cells higher notes.
   A grid automaton is read like a music-box cylinder: a playhead sweeps its columns, live cells
   in the column sound, higher rows higher notes, and the grid moves on a generation each sweep.
   Pure logic, shared with tools/radio_check.js. */
(function () {
  'use strict';
  const C = window.Corner;

  const SCALES = {
    majPent: { name: 'major pentatonic', steps: [0, 2, 4, 7, 9], chords: [0, 3, 4, 1] },
    minPent: { name: 'minor pentatonic', steps: [0, 3, 5, 7, 10], chords: [0, 2, 3, 4] },
    dorian: { name: 'Dorian mode', steps: [0, 2, 3, 5, 7, 9, 10], chords: [0, 3, 4, 6] },
    mixolydian: { name: 'Mixolydian mode', steps: [0, 2, 4, 5, 7, 9, 10], chords: [0, 3, 6, 4] },
    aeolian: { name: 'natural minor', steps: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 3, 6] },
    insen: { name: 'in scale', steps: [0, 1, 5, 7, 10], chords: [0, 2, 3, 2] },
    lydian: { name: 'Lydian mode', steps: [0, 2, 4, 6, 7, 9, 11], chords: [0, 1, 4, 5] },
  };
  const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const LEADS = { bell: 'a struck bell', glass: 'glass chimes', marimba: 'a marimba', pluck: 'a plucked string', wood: 'wood blocks' };

  // midi note of scale degree d (d may be negative or run past an octave)
  function degree(root, scale, d) {
    const st = SCALES[scale].steps, L = st.length;
    const o = Math.floor(d / L), k = d - o * L;
    return root + st[k] + 12 * o;
  }

  // ------------------------------------------------------------------ the automata
  function ecaStep(row, rule) {
    const w = row.length, out = new Uint8Array(w);
    for (let i = 0; i < w; i++) {
      const l = row[(i + w - 1) % w], c = row[i], r = row[(i + 1) % w];
      out[i] = (rule >> ((l << 2) | (c << 1) | r)) & 1;
    }
    return out;
  }

  // "B3/S23" -> { born, survive } as bit sets, or null
  function parseLife(rule) {
    const m = /^B([0-8]*)\/S([0-8]*)$/i.exec(String(rule).replace(/\s+/g, ''));
    if (!m) return null;
    let born = 0, survive = 0;
    for (const ch of m[1]) born |= 1 << +ch;
    for (const ch of m[2]) survive |= 1 << +ch;
    return { born, survive };
  }
  function lifeName(rule) {
    const p = parseLife(rule);
    if (!p) return null;
    const ds = bits => [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(k => (bits >> k) & 1).join('');
    return 'B' + ds(p.born) + '/S' + ds(p.survive);
  }

  function lifeStep(g, w, h, rule) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && g[((y + dy + h) % h) * w + ((x + dx + w) % w)] === 1) n++;
        }
        out[y * w + x] = g[y * w + x] ? ((rule.survive >> n) & 1) : ((rule.born >> n) & 1);
      }
    }
    return out;
  }

  // Brian's Brain: a lit cell (1) starts dying (2), a dying cell goes dark, a dark cell lights with exactly two lit neighbours
  function brainStep(g, w, h) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = g[y * w + x];
        if (c === 1) { out[y * w + x] = 2; continue; }
        if (c === 2) continue;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && g[((y + dy + h) % h) * w + ((x + dx + w) % w)] === 1) n++;
        }
        if (n === 2) out[y * w + x] = 1;
      }
    }
    return out;
  }

  const live = a => { let n = 0; for (const v of a) if (v === 1) n++; return n; };

  // ------------------------------------------------------------------ the dial (medium wave, kHz)
  const STATIONS = [
    { id: 'thirty', mix: 1.05, freq: 560, label: '30', name: 'Rule 30', show: 'The chaos hour', kind: 'eca', rule: 30, w: 13, seed: 'single', gate: 6,
      scale: 'minPent', root: 57, tempo: 84, lead: 'bell', maxNotes: 2, bass: true, pad: true, drums: 0,
      note: 'Rule 30 looks so random that it has been used as a random number generator. Here its centre column, the most random part, decides when a note is allowed to sound.' },
    { id: 'sierpinski', mix: 1.3, freq: 670, label: '90', name: 'Rule 90', show: 'Sierpiński', kind: 'eca', rule: 90, w: 15, seed: 'single',
      scale: 'majPent', root: 60, tempo: 96, lead: 'glass', maxNotes: 2, offNotes: 1, bass: false, pad: true, drums: 0,
      note: 'Each cell becomes the exclusive or of its two neighbours. From a single live cell that draws Sierpiński triangles, so the tune keeps folding into copies of itself.' },
    { id: 'gliders', mix: 0.8, freq: 780, label: 'Life', name: 'Life', show: 'Gliders', kind: 'life', rule: 'B3/S23', w: 10, h: 7, seed: 'gliders',
      scale: 'dorian', root: 50, tempo: 108, lead: 'marimba', maxNotes: 3, bass: true, pad: false, drums: 1,
      note: 'Conway\'s Game of Life with two gliders let loose on a grid that wraps round. They soon crash into each other or into the debris; when everything settles, a new glider is sent in.' },
    { id: 'universal', mix: 0.7, freq: 880, label: '110', name: 'Rule 110', show: 'Universal', kind: 'eca', rule: 110, w: 14, seed: 'random', gate: 3,
      scale: 'mixolydian', root: 55, tempo: 104, lead: 'pluck', maxNotes: 2, bass: true, pad: false, drums: 2,
      note: 'Rule 110 has been proved able to carry out any computation at all, given room and time. Its gliders travel through a regular background, so listen for riffs that drift against the beat.' },
    { id: 'replicators', mix: 2, freq: 990, label: 'High', name: 'HighLife', show: 'Replicators', kind: 'life', rule: 'B36/S23', w: 9, h: 7, seed: 'random',
      scale: 'insen', root: 52, tempo: 72, lead: 'glass', maxNotes: 2, bass: false, pad: true, drums: 0,
      note: 'Like Life, except that a cell is also born with six neighbours. That one change lets a small pattern build copies of itself.' },
    { id: 'brainwaves', mix: 0.82, freq: 1090, label: 'Brain', name: 'Brian\'s Brain', show: 'Brainwaves', kind: 'brain', w: 8, h: 6, seed: 'random',
      scale: 'minPent', root: 54, tempo: 116, lead: 'wood', maxNotes: 3, bass: true, pad: false, drums: 2,
      note: 'Every lit cell fires once and then rests, so nothing can stand still: the grid is all travelling sparks, the busiest station on the dial.' },
    { id: 'parity', mix: 1.3, freq: 1200, label: '150', name: 'Rule 150', show: 'Parity', kind: 'eca', rule: 150, w: 11, seed: 'single',
      scale: 'majPent', root: 62, tempo: 88, lead: 'bell', maxNotes: 2, offNotes: 1, bass: false, pad: true, drums: 0,
      note: 'Each cell becomes the exclusive or of itself and both neighbours. Like Rule 90 it makes copies of copies from one cell, but denser, with gaps of every size.' },
    { id: 'nightshift', mix: 1.05, freq: 1310, label: 'D&N', name: 'Day & Night', show: 'Night shift', kind: 'life', rule: 'B3678/S34678', w: 10, h: 8, seed: 'random', minority: true,
      scale: 'aeolian', root: 57, tempo: 80, lead: 'pluck', maxNotes: 2, bass: true, pad: true, drums: 0,
      note: 'Day & Night treats live and dead cells alike: swap them and the rule stays the same. Islands of one kind wander in a sea of the other and slowly merge, and whichever kind is rarer plays the tune.' },
    { id: 'fiftyfour', mix: 0.72, freq: 1420, label: '54', name: 'Rule 54', show: 'Fifty-four', kind: 'eca', rule: 54, w: 16, seed: 'random', gate: 0,
      scale: 'minPent', root: 48, tempo: 112, lead: 'marimba', maxNotes: 2, bass: true, pad: false, drums: 1,
      note: 'Rule 54 has its own zoo of particles that travel, bounce and annihilate in regular ways, which keeps this station busy and oddly tidy.' },
    { id: 'sparks', mix: 1.5, freq: 1530, label: 'Seeds', name: 'Seeds', show: 'Sparks', kind: 'life', rule: 'B2/S', w: 9, h: 6, seed: 'sparse',
      scale: 'lydian', root: 64, tempo: 66, lead: 'glass', maxNotes: 2, bass: false, pad: true, drums: 0,
      note: 'In Seeds a cell is born with exactly two neighbours and never survives a step. Almost any start explodes, so this grid is seeded thinly and left to crackle.' },
  ];
  const BAND = [530, 1610];
  const CUSTOM_FREQ = 1600;
  const WIDTH = 14; // kHz: how far either side of a station you can still hear it

  // how strongly a station at freq comes through with the needle at f (0..1)
  function strength(freq, f) { const d = (f - freq) / WIDTH; return Math.exp(-d * d); }

  // A station of your own, made from a rule. Everything but the rule is drawn from the rule itself.
  function custom(kind, rule) {
    const def = { id: 'yours', freq: CUSTOM_FREQ, label: 'yours', custom: true, show: 'Your station' };
    if (kind === 'eca') {
      if (!/^\s*\d{1,3}\s*$/.test(String(rule))) return null;
      const n = +rule;
      if (n > 255) return null;
      const r = C.rng('radio:yours:eca:' + n);
      Object.assign(def, { kind: 'eca', rule: n, name: 'Rule ' + n, w: r.int(11, 16), seed: r.chance(0.5) ? 'single' : 'random' });
      if (r.chance(0.35)) def.gate = r.int(0, def.w - 1);
      Object.assign(def, voice(r));
    } else {
      const name = lifeName(rule);
      if (!name) return null;
      const r = C.rng('radio:yours:life:' + name);
      Object.assign(def, { kind: 'life', rule: name, name, w: r.int(8, 10), h: r.int(6, 7), seed: r.chance(0.3) ? 'sparse' : 'random' });
      Object.assign(def, voice(r));
    }
    return def;
  }
  function voice(r) {
    const v = {
      scale: r.pick(Object.keys(SCALES)), root: r.int(50, 62), tempo: r.int(14, 24) * 5, lead: r.pick(Object.keys(LEADS)),
      maxNotes: r.int(2, 3), bass: r.chance(0.6), pad: r.chance(0.6), drums: r.pick([0, 0, 1, 2]),
    };
    v.mix = v.drums ? 0.75 : v.bass ? 1 : 1.3; // keep stations with drums from shouting over the rest
    return v;
  }

  // ------------------------------------------------------------------ a station on the air
  class Station {
    constructor(def) {
      this.def = def;
      this.r = C.rng('radio:' + def.id + ':' + (def.rule === undefined ? def.kind : def.rule));
      if (def.kind === 'life') this.rule = parseLife(def.rule) || parseLife('B3/S23');
      this.step = 0;
      this.nudges = 0;
      this.reset();
    }

    get grid2d() { return this.def.kind !== 'eca'; }
    // seconds per step: eighth notes for rows, triplet eighths for grids
    get stepDur() { return 60 / this.def.tempo / (this.grid2d ? 3 : 2); }
    // steps in a bar: a row station's bar is four beats, a grid's is one sweep
    get bar() { return this.grid2d ? this.def.w : 8; }

    reset() {
      const d = this.def, r = this.r;
      this.stuck = 0; this.seen = new Map();
      if (!this.grid2d) {
        this.row = new Uint8Array(d.w);
        if (d.seed === 'single') this.row[d.w >> 1] = 1;
        else for (let i = 0; i < d.w; i++) this.row[i] = r() < 0.4 ? 1 : 0;
        this.prev = new Uint8Array(d.w);
      } else {
        const n = d.w * d.h;
        this.grid = new Uint8Array(n);
        if (d.seed === 'gliders') {
          this.glider(0, 0, 0); this.glider(r.int(4, d.w - 3), r.int(3, d.h - 3), 1);
        } else {
          const p = d.seed === 'sparse' ? 0.12 : d.kind === 'brain' ? 0.3 : d.minority ? 0.5 : 0.38;
          for (let i = 0; i < n; i++) this.grid[i] = r() < p ? 1 : 0;
        }
        this.gen = 0;
      }
    }

    glider(x, y, turn) {
      const d = this.def, pts = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
      for (const [a0, b] of pts) {
        const a = turn & 1 ? 2 - a0 : a0;
        this.grid[((y + b) % d.h) * d.w + ((x + a) % d.w)] = 1;
      }
    }

    // When an automaton dies out, or keeps repeating itself for too long, give it a nudge:
    // a few cells flipped at random, like a crackle on the line.
    watch(state) {
      const k = state.join(''), last = this.seen.get(k);
      this.seen.set(k, this.step);
      if (this.seen.size > 80) this.seen.delete(this.seen.keys().next().value);
      const n = live(state), quiet = this.def.minority ? Math.min(n, state.length - n) : n;
      if (quiet === 0) this.stuck += 8;
      else if (last !== undefined) this.stuck += 1;
      else this.stuck = Math.max(0, this.stuck - 1);
      if (this.stuck > (this.grid2d ? 6 : 40)) {
        this.stuck = 0; this.seen.clear(); this.nudges++;
        return true;
      }
      return false;
    }

    // One step. Returns what to play and what to show:
    // { notes: [{ midi, vel }], drums: [], bass, chord, bar, crackle, alive, row/born/played or grid/col/played }
    advance() {
      const d = this.def, s = this.step++, ev = { notes: [], drums: [], bass: null, chord: null, played: [] };
      const L = SCALES[d.scale].steps.length;
      let alive;
      if (!this.grid2d) {
        const row = this.row, w = d.w;
        alive = live(row);
        ev.row = row;
        const born = [];
        for (let i = 0; i < w; i++) if (row[i] && !this.prev[i]) born.push(i);
        ev.born = born;
        let play = [];
        if (d.gate === undefined || row[d.gate]) {
          play = born.slice();
          // a long stretch with nothing new: let one standing cell sound on the beat
          if (!play.length && s % 4 === 0) for (let i = 0; i < w; i++) if (row[i]) { play.push(i); break; }
        }
        // take notes in turn from a point that walks round the row, so a crowded row doesn't always sound the same pair
        const start = (s * 5) % w;
        play.sort((a, b) => ((a - start + w) % w) - ((b - start + w) % w));
        const span = Math.min(w, L * 2 + 2);
        const cap = d.offNotes !== undefined && s % 4 !== 0 ? d.offNotes : d.maxNotes;
        for (const i of play.slice(0, cap)) {
          const deg = Math.round((i / Math.max(1, w - 1)) * (span - 1));
          ev.notes.push({ midi: degree(d.root, d.scale, deg), vel: s % 4 === 0 ? 0.85 : 0.58 + 0.08 * ((i * 7 + s) % 3) });
          ev.played.push(i);
        }
        if (d.drums) {
          if (s % 4 === 0 && (row[0] || s % 8 === 0)) ev.drums.push('kick');
          if (d.drums > 1 && s % 2 === 1 && row[w - 1]) ev.drums.push('hat');
          if (d.drums > 1 && s % 8 === 4 && alive > w / 2) ev.drums.push('snare');
          if (d.drums === 1 && s % 4 === 2 && row[1]) ev.drums.push('hat');
        }
        this.prev = row;
        this.row = ecaStep(row, d.rule);
        if (this.watch(this.row)) {
          const a = this.r.int(0, w - 1);
          this.row[a] ^= 1; this.row[(a + 3) % w] ^= 1;
          ev.crackle = true;
        }
      } else {
        const w = d.w, h = d.h, col = s % w, g = this.grid;
        alive = live(g);
        ev.grid = g; ev.col = col; ev.gen = this.gen;
        // Day & Night plays whichever kind of cell is rarer, live or dead
        const sound = d.minority && alive * 2 > w * h ? 0 : 1;
        ev.sound = sound;
        const rows = [];
        for (let y = 0; y < h; y++) if ((g[y * w + col] === 1 ? 1 : 0) === sound) rows.push(y);
        // a crowded column keeps its outer voices (and the middle one, if there is room)
        let pick = rows;
        if (rows.length > d.maxNotes) {
          pick = [rows[0], rows[rows.length - 1]];
          if (d.maxNotes > 2) pick.splice(1, 0, rows[rows.length >> 1]);
        }
        const lift = d.kind === 'brain' ? 0 : Math.floor(L / 2);
        for (const y of pick) {
          ev.notes.push({ midi: degree(d.root, d.scale, (h - 1 - y) + lift), vel: col === 0 ? 0.85 : rows.length === 1 ? 0.8 : 0.62 });
          ev.played.push(y);
        }
        if (d.drums) {
          if (col % 4 === 0) ev.drums.push('kick');
          if (d.drums > 1 && rows.length >= 3) ev.drums.push('hat');
          if (d.drums > 1 && col % 8 === 4 && alive > (w * h) / 4) ev.drums.push('snare');
          if (d.drums === 1 && col % 2 === 1 && rows.length) ev.drums.push('hat');
        }
        if (col === w - 1) {
          this.grid = d.kind === 'brain' ? brainStep(g, w, h) : lifeStep(g, w, h, this.rule);
          this.gen++;
          if (this.watch(this.grid)) {
            if (d.seed === 'gliders') this.glider(this.r.int(0, w - 1), this.r.int(0, h - 1), this.r.int(0, 1));
            else if (d.minority) {
              // drop a ragged island of the other kind into the sea
              const cx = this.r.int(0, w - 1), cy = this.r.int(0, h - 1), rx = this.r.float(1.6, w / 3), ry = this.r.float(1.4, h / 3);
              for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const dx = Math.min(Math.abs(x - cx), w - Math.abs(x - cx)) / rx, dy = Math.min(Math.abs(y - cy), h - Math.abs(y - cy)) / ry;
                if (dx * dx + dy * dy < 1 + this.r.float(-0.3, 0.3)) this.grid[y * w + x] ^= 1;
              }
            } else for (let i = 0; i < Math.max(3, (w * h) >> 3); i++) this.grid[this.r.int(0, w * h - 1)] = 1;
            ev.crackle = true;
          }
        }
      }
      // harmony: each bar the bass moves to a chord chosen by how many cells are alive
      const bar = this.bar;
      if (s % bar === 0) {
        const ch = SCALES[d.scale].chords[(alive + Math.floor(s / bar)) % 4];
        this.chordDeg = ch;
        ev.bar = true;
        if (d.bass) ev.bass = degree(d.root - 12, d.scale, ch);
        if (d.pad && Math.floor(s / bar) % 2 === 0) ev.chord = [0, 2, 4].map(k => degree(d.root - 12, d.scale, ch + k));
      } else if (d.bass && d.drums && s % bar === bar >> 1) {
        ev.bass = degree(d.root - 12, d.scale, (this.chordDeg || 0) + (alive % 2 ? 0 : 2));
      }
      ev.alive = alive;
      return ev;
    }

    describe() {
      const d = this.def, sc = SCALES[d.scale];
      let what;
      if (d.kind === 'eca') {
        what = `Rule ${d.rule}, a row of ${d.w} cells joined in a ring. Each cell looks at itself and its two neighbours, and the rule says what it becomes. Each generation is half a beat; a note sounds where a cell is born, and the higher up the row, the higher the note.`;
        if (d.gate !== undefined) what += ` Notes may only sound while cell ${d.gate + 1} is alive.`;
      } else if (d.kind === 'life') {
        const [b, s] = d.rule.slice(1).split('/S');
        const born = b ? `is born with ${digits(b)} neighbours` : 'is never born';
        const lives = s ? `lives on with ${digits(s)}` : 'never lives past one step';
        what = `${d.name === d.rule ? 'The rule ' + d.rule : d.name + ' (' + d.rule + ')'} on a ${d.w} by ${d.h} grid that wraps round. A cell ${born} and ${lives}. A playhead sweeps the columns like a music-box cylinder, higher rows higher notes, and the grid moves on a generation each sweep.`;
      } else {
        what = `Brian's Brain on a ${d.w} by ${d.h} grid that wraps round. A dark cell lights up when exactly two of its neighbours are lit; a lit cell fades for one step and goes dark. A playhead sweeps the columns, higher rows higher notes.`;
      }
      const parts = [];
      if (d.bass) parts.push('a bass line');
      if (d.pad) parts.push('soft chords');
      if (d.drums) parts.push('drums');
      const music = `Played on ${LEADS[d.lead]} in ${NOTE_NAMES[d.root % 12]} ${sc.name} at ${d.tempo} beats a minute${parts.length ? ', with ' + list(parts, 'and') : ''}. The chords follow how many cells are alive.`;
      return { title: d.show, sub: `${d.freq} kHz · ${d.name}`, what, music, note: d.note || '' };
    }
  }

  function digits(s) {
    const words = ['nought', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
    return list(String(s).split('').map(k => words[+k]), 'or');
  }
  function list(a, join) { return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' ' + join + ' ' + a[a.length - 1]; }

  window.Radio = { SCALES, NOTE_NAMES, LEADS, STATIONS, BAND, CUSTOM_FREQ, WIDTH, Station, strength, custom, degree, ecaStep, lifeStep, brainStep, parseLife, lifeName };
})();
