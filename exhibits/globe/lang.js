/* Lang — a small generated language for naming places.
   Each language picks its own sounds, syllable shapes, word order and a little lexicon,
   so every name it makes also means something ("the white teeth", "old water"). */
(function () {
  'use strict';
  const C = window.Corner;

  const CONS = [['p', 1], ['t', 1.2], ['k', 1.1], ['b', 0.8], ['d', 0.8], ['g', 0.6], ['m', 1.1], ['n', 1.2],
    ['s', 1], ['z', 0.35], ['f', 0.5], ['v', 0.5], ['h', 0.5], ['l', 1], ['r', 1], ['w', 0.35], ['y', 0.35],
    ['sh', 0.5], ['ch', 0.35], ['th', 0.4], ['kh', 0.3], ['zh', 0.15], ['ts', 0.15], ['q', 0.15], ['j', 0.25], ['dh', 0.15]];
  const VOWS = [['a', 1.4], ['e', 1.1], ['i', 1], ['o', 1], ['u', 0.8], ['ae', 0.08], ['ei', 0.1], ['ou', 0.08],
    ['ai', 0.12], ['y', 0.1], ['aa', 0.06], ['ia', 0.08], ['uu', 0.04]];
  const SHAPES = [
    ['CV'], ['CV', 'CVC'], ['CVC', 'CV', 'V'], ['CV', 'CCV', 'CVC'], ['CVC'], ['CV', 'VC', 'CVC'], ['CVV', 'CV'],
  ];

  // concepts the lexicon can express, with their English glosses
  const ADJ = ['great', 'old', 'high', 'deep', 'white', 'black', 'red', 'green', 'golden', 'grey', 'dark', 'bright',
    'cold', 'warm', 'silent', 'broken', 'far', 'first', 'last', 'long', 'shining', 'stony', 'windy', 'quiet', 'hidden', 'sacred'];
  const NOUN = {
    land: ['land', 'country', 'shore', 'realm', 'home', 'field'],
    sea: ['water', 'sea', 'tide', 'deep', 'waves', 'mirror'],
    mount: ['peaks', 'teeth', 'crowns', 'spine', 'walls', 'horns', 'stones'],
    river: ['river', 'flow', 'stream', 'serpent', 'road', 'vein'],
    lake: ['pool', 'mirror', 'eye', 'bowl', 'lake'],
    desert: ['sands', 'dust', 'waste', 'thirst', 'salt'],
    island: ['isle', 'rock', 'stone', 'shell', 'pearl'],
    peak: ['tooth', 'crown', 'throne', 'needle', 'horn', 'watcher'],
    world: ['world', 'earth', 'home', 'ground', 'cradle'],
    town: ['town', 'hall', 'gate', 'fort', 'market', 'hearth', 'tower', 'garden', 'wall', 'well'],
    port: ['harbour', 'haven', 'quay', 'landing', 'beacon', 'anchorage'],
    ford: ['ford', 'bridge', 'crossing', 'mill', 'weir'],
  };
  const EXTRA = ['sun', 'moon', 'star', 'fire', 'ice', 'wind', 'dawn', 'dusk', 'storm', 'bird', 'wolf', 'bear', 'whale', 'mother', 'king', 'ghost', 'iron', 'salt', 'bone', 'rain'];

  function weightedPick(rnd, list) { return rnd.weighted(list.map(x => x[0]), list.map(x => x[1])); }
  function sampleSet(rnd, list, n) {
    const pool = list.slice(), out = [];
    while (out.length < n && pool.length) {
      const total = pool.reduce((s, x) => s + x[1], 0);
      let r = rnd() * total, i = 0;
      while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++;
      out.push(pool[i][0]); pool.splice(i, 1);
    }
    return out;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function makeLanguage(seed) {
    const rnd = C.rng('lang:' + seed);
    const cons = sampleSet(rnd, CONS, rnd.int(7, 14));
    const vows = sampleSet(rnd, VOWS.slice(0, 5), rnd.int(3, 5)).concat(sampleSet(rnd, VOWS.slice(5), rnd.int(0, 1)));
    if (!vows.includes('a')) vows[0] = 'a';
    const liquids = cons.filter(c => c === 'l' || c === 'r' || c === 'w' || c === 'y');
    const stops = cons.filter(c => 'ptkbdg'.includes(c) && c.length === 1);
    const finals = cons.filter(c => 'mnlrsthk'.includes(c[0]) && rnd() < 0.7);
    if (!finals.length) finals.push(cons[0]);
    const shape = rnd.pick(SHAPES);
    const minSyl = rnd.int(1, 2), maxSyl = minSyl + rnd.int(1, 2);
    const adjFirst = rnd() < 0.5;
    const joiner = rnd.pick(['', '', '', '', '', '-', ' ']);
    const genitive = rnd() < 0.35 ? rnd.pick(vows) + (rnd() < 0.5 ? rnd.pick(finals) : '') : '';
    const used = new Set();
    let dice = rnd;

    function syllable() {
      const s = dice.pick(shape);
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === 'V') out += dice.pick(vows);
        else if (ch === 'C') {
          if (i > 0 && s[i - 1] === 'C' && liquids.length) out += dice.pick(liquids);
          else if (s[i + 1] === 'C' && stops.length) out += dice.pick(stops);
          else if (i === s.length - 1) out += dice.pick(finals);
          else out += dice.pick(cons);
        }
      }
      return out;
    }
    function tidy(w) {
      return w.replace(/(.)\1\1+/g, '$1$1').replace(/([aeiouy])\1([aeiouy])/g, '$1$2').replace(/^(.)\1/, '$1');
    }
    function word(min, max) {
      for (let t = 0; t < 30; t++) {
        const n = dice.int(min == null ? minSyl : min, max == null ? maxSyl : max);
        let w = '';
        for (let i = 0; i < n; i++) w += syllable();
        w = tidy(w);
        if (w.length < 2 || w.length > 12 || used.has(w)) continue;
        used.add(w);
        return w;
      }
      return word(min, (max || maxSyl) + 1);
    }

    // a small lexicon: short roots for each concept
    const lex = {};
    const root = concept => lex[concept] || (lex[concept] = word(1, rnd() < 0.75 ? 1 : 2));

    // a word for a plain thing, thrown with dice of its own so that asking for it disturbs nothing else
    function coin(concept) {
      if (lex[concept]) return lex[concept];
      dice = C.rng('word:' + seed + '/' + concept);
      lex[concept] = word(dice() < 0.35 ? 1 : 2, 2);
      dice = rnd;
      return lex[concept];
    }

    const names = new Set();
    // name(kind) -> { name, gloss }
    function name(kind) {
      for (let t = 0; t < 40; t++) {
        let n, gloss;
        const roll = rnd();
        if (roll < 0.15) {
          n = word(2, 3); gloss = null;                       // a name whose meaning is lost
        } else {
          const nounKey = NOUN[kind] ? kind : 'land';
          const noun = rnd.pick(NOUN[nounKey]);
          const adj = roll < 0.7 ? rnd.pick(ADJ) : rnd.pick(EXTRA);
          if (adj === noun) continue;                          // no "the deep deep"
          const a = root(adj), b = root(noun);
          if (roll < 0.7) { n = adjFirst ? a + joiner + b : b + joiner + a; gloss = `the ${adj} ${noun}`; }
          else { n = adjFirst ? a + genitive + joiner + b : b + joiner + genitive + a; gloss = `the ${noun} of the ${adj}`; }
        }
        n = tidy(n).split(/([ -])/).map((p, i) => (i % 2 ? p : cap(p))).join('');
        if (n.replace(/[^a-z]/gi, '').length < 3 || n.length > 16 || names.has(n)) continue;
        names.add(n);
        return { name: n, gloss };
      }
      const n = cap(word(2, 3));
      names.add(n);
      return { name: n, gloss: null };
    }

    const self = word(2, 2);
    return {
      autonym: cap(self),
      sounds: { consonants: cons, vowels: vows, shape },
      word, name, lex, coin,
    };
  }

  window.Lang = { makeLanguage };
})();
