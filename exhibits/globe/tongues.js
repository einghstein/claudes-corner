/* Tongues — how the speech of a world changes. A daughter tongue takes its mother's words through
   a few regular changes; a town long under strangers takes up its rulers' speech, so a tongue can
   die; and a word travels with the thing it names, from people to people, bent a little by every
   mouth on the way. The laws and choose() serve annals.js while it runs a history; settle() and
   tell() work out the rest from a finished one, without changing it.
   No DOM; exposes window.Tongues. */
(function () {
  'use strict';
  const C = window.Corner;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ------------------------------------------------------------------ the laws
  // Each is a change that some tongue on Earth has really made. They stand in the order in which
  // they are applied, so that a chain (o to u, a to o) moves every sound one step and merges none.
  const lone = (x, y) => [new RegExp(`(^|[^aeiou])${x}(?![aeiou])`, 'g'), `$1${y}`];       // a vowel by itself, not half of "ai"
  const LAWS = [
    { id: 'taps', on: [[/ts/g, 's'], [/ch/g, 'sh'], [/j/g, 'zh']], not: 'sibil', says: 'Every ts, ch and j lost its hard first half: s, sh, zh.',
      here: 'English <i>chief</i> and <i>chef</i> are the same French word, borrowed before and after this change.' },
    { id: 'sibil', on: [[/sh/g, 's'], [/zh/g, 'z'], [/ch/g, 'k']], not: 'palatal', says: 'Every sh, zh and ch turned into s, z and k.',
      here: 'In the Bible it gave strangers away: they said <i>sibboleth</i> for <i>shibboleth</i>.' },
    { id: 'palatal', on: [[/k(?=[ie])/g, 'ch'], [/s(?=[ie])/g, 'sh'], [/t(?=i)/g, 'ch']], says: 'Before i and e, k turned into ch and s into sh. Before i, t turned into ch too.',
      here: 'Latin <i>centum</i>, a hundred, began with a hard k. Its child, Italian <i>cento</i>, begins with ch.' },
    { id: 'umlaut', on: [[/a(?=[^aeiouy]{1,2}i)/g, 'e'], [/o(?=[^aeiouy]{1,2}i)/g, 'e']], says: 'Every a and o turned into e where an i followed in the next syllable.',
      here: 'English <i>foot</i> and <i>feet</i> came apart like this. The i has gone since.' },
    { id: 'hloss', on: [[/^h(?=[aeiou])/g, ''], [/([aeiou])h(?=[aeiou])/g, '$1']], says: 'The h fell silent at the start of a word and between vowels.',
      here: 'Latin <i>hora</i> became Italian <i>ora</i>, an hour. English still writes the h and doesn’t say it.' },
    { id: 'f>h', on: [[/^f(?=[aeiou])/g, 'h']], says: 'At the start of a word, f faded to h.', here: 'Latin <i>filius</i>, a son, became Spanish <i>hijo</i>.' },
    { id: 'ploss', on: [[/^p(?=[aeiou])/g, '']], not: 'grimm', says: 'At the start of a word, p was dropped.', here: 'Latin says <i>pater</i> for father, and Irish <i>athair</i>.' },
    { id: 'fricloss', on: [[/th/g, 't'], [/dh/g, 'd'], [/kh/g, 'k']], not: 'grimm lenition spirant', says: 'Every th, dh and kh hardened to t, d and k.', here: 'English <i>three</i> is Swedish <i>tre</i>.' },
    { id: 'grimm', on: [[/^p(?=[aeiouylr])/g, 'f'], [/^t(?=[aeiouylrw])/g, 'th'], [/^k(?=[aeiouylrw])/g, 'h']], says: 'At the start of a word, p, t and k became f, th and h.',
      here: 'This is how English <i>father</i> and Latin <i>pater</i> came apart.' },
    { id: 's>h', on: [[/^s(?=[aeiou])/g, 'h']], says: 'At the start of a word, s faded to h.', here: 'Latin <i>septem</i>, seven, is <i>hepta</i> in Greek.' },
    { id: 'spirant', on: [[/([aeiou])b(?=[aeiou])/g, '$1v'], [/([aeiou])d(?=[aeiou])/g, '$1dh']], says: 'Between vowels, b and d loosened to v and dh.',
      here: 'Latin <i>habere</i>, to have, became Italian <i>avere</i>.' },
    { id: 'hard', on: [[/b/g, 'p'], [/d(?!h)/g, 't'], [/g/g, 'k']], not: 'voicing', says: 'Every b, d and g lost its voice and became p, t or k.',
      here: 'English <i>day</i> and <i>door</i> are German <i>Tag</i> and <i>Tür</i>.' },
    { id: 'voicing', on: [[/([aeiou])p(?=[aeiou])/g, '$1b'], [/([aeiou])t(?=[aeiou])/g, '$1d'], [/([aeiou])k(?=[aeiou])/g, '$1g']], not: 'lenition', says: 'Between vowels, p, t and k turned into b, d and g.',
      here: 'Latin <i>vita</i>, life, became Spanish <i>vida</i>.' },
    { id: 'lenition', on: [[/([aeiou])p(?=[aeiou])/g, '$1f'], [/([aeiou])t(?=[aeiou])/g, '$1th'], [/([aeiou])k(?=[aeiou])/g, '$1h']], says: 'Between vowels, p, t and k softened to f, th and h.',
      here: 'In Florence <i>la casa</i>, the house, is said <i>la hasa</i>.' },
    { id: 'lvoc', on: [[/([aeo])l(?![aeiouyl])/g, '$1u']], says: 'After a, e or o, l melted into u, unless a vowel followed.', here: 'French has one <i>cheval</i> but two <i>chevaux</i>, one horse and two horses.' },
    { id: 'r>l', on: [[/r/g, 'l']], not: 'l>r', says: 'Every r turned into l.', here: 'Latin <i>peregrinus</i>, a traveller, became English <i>pilgrim</i>.' },
    { id: 'l>r', on: [[/l/g, 'r']], says: 'Every l turned into r.', here: 'Latin <i>placere</i>, to please, became Portuguese <i>prazer</i>.' },
    { id: 'rhota', on: [[/([aeiou])[sz](?=[aeiou])/g, '$1r']], says: 'Between vowels, s and z turned into r.', here: 'English <i>was</i> and <i>were</i> still show it.' },
    { id: 'k>q', on: [[/k(?=[aou])/g, 'q']], says: 'Before a, o and u, k slid down the throat and became q.', here: 'Arabic has both and needs them: <i>kalb</i> is a dog, <i>qalb</i> is a heart.' },
    { id: 'w>gw', on: [[/^w(?=[aeiou])/g, 'gw']], not: 'w>v', says: 'At the start of a word, w gained a g.', here: 'French did this. English took words from both sides of it: <i>warden</i> and <i>guardian</i>.' },
    { id: 'w>v', on: [[/w/g, 'v']], says: 'Every w turned into v.', here: 'English <i>water</i> is German <i>Wasser</i>, said with a v.' },
    { id: 'nloss', on: [[/([aeiou])n(?=s|z|f|v|th)/g, '$1']], says: 'Before s, z, f, v and th, n was swallowed.', here: 'English <i>goose</i> is German <i>Gans</i>, and <i>five</i> is <i>fünf</i>.' },
    { id: 'assim', on: [[/[pk]t(?!h)/g, 'tt'], [/[pt]k(?!h)/g, 'kk'], [/[tk]p/g, 'pp']], says: 'Two hard sounds in a row became one long one, so that kt turned into tt.',
      here: 'Latin <i>nocte</i>, night, became Italian <i>notte</i>.' },
    { id: 'breaking', on: [[/^([^aeiou]*)e(?![aeiou])/, '$1ie'], [/^([^aeiou]*)o(?![aeiou])/, '$1uo']], says: 'In the first syllable, e and o broke in two: ie, uo.',
      here: 'Latin <i>novus</i>, new, became Italian <i>nuovo</i>.' },
    { id: 'i>e', on: [lone('i', 'e')], not: 'e>i', says: 'Every i opened to e, except beside another vowel.', here: 'Latin <i>pilus</i>, a hair, became Italian <i>pelo</i>.' },
    { id: 'e>i', on: [lone('e', 'i')], says: 'Every e closed to i, except beside another vowel.', here: 'English <i>feet</i> was once said with the vowel of <i>fate</i>.' },
    { id: 'u>y', on: [lone('u', 'y')], not: 'u>o', says: 'Every u moved to the front of the mouth and became y, except beside another vowel.', here: 'It’s the u of French <i>lune</i>, the moon. Latin <i>luna</i> still had the old one.' },
    { id: 'o>u', on: [lone('o', 'u')], not: 'u>o', says: 'Every o closed to u, except beside another vowel.', here: 'English <i>moon</i> was once said with a long o, as German <i>Mond</i> still is.' },
    { id: 'u>o', on: [lone('u', 'o')], not: 'a>o', says: 'Every u opened to o, except beside another vowel.', here: 'Latin <i>gula</i>, the throat, became Italian <i>gola</i>.' },
    { id: 'a>o', on: [lone('a', 'o')], says: 'Every a turned into o, except beside another vowel.', here: 'Arabic <i>salam</i> and Hebrew <i>shalom</i> are one old word for peace.' },
    { id: 'monoph', on: [[/ai/g, 'e'], [/au/g, 'o'], [/ou/g, 'u'], [/ei/g, 'i'], [/ae/g, 'e']], says: 'The pairs ai, au, ei and ou flattened to e, o, i and u.', here: 'Latin <i>aurum</i>, gold, became Spanish <i>oro</i>.' },
    { id: 'syncope', on: [[/^(.*?[aeiou][bdfgklmnprstvz])[aeiou]([bdfgklmnprstvz][aeiou].*)$/, '$1$2']], says: 'Longer words swallowed a vowel in the middle.',
      here: 'Latin <i>tabula</i>, a board, became French <i>table</i>.' },
    { id: 'apocope', on: [[/^(\w{3,}?[^aeiouy])[aeiou]$/, '$1']], not: 'nfinal afinal', says: 'Longer words lost the vowel at their end.', here: 'English <i>name</i> had two syllables once: <i>nama</i>.' },
    { id: 'nfinal', on: [[/([aeiou])$/, '$1n']], not: 'afinal', says: 'Words that ended in a vowel gained an n.', here: 'Greek does it to keep two vowels apart: <i>esti</i>, it is, can also be <i>estin</i>.' },
    { id: 'afinal', on: [[/([^aeiouy])$/, '$1a']], says: 'Words that ended in a consonant gained an a.', here: 'Italian did it with an e: Latin <i>cor</i>, the heart, became <i>cuore</i>.' },
  ];
  // the same in short, for lists
  const BRIEF = {
    taps: 'ts, ch, j → s, sh, zh', sibil: 'sh, zh, ch → s, z, k', palatal: 'k, s → ch, sh before i and e; t → ch before i', umlaut: 'a, o → e if the next syllable has an i', hloss: 'h falls silent', 'f>h': 'f → h at the start',
    ploss: 'p is dropped at the start', fricloss: 'th, dh, kh → t, d, k', grimm: 'p, t, k → f, th, h at the start', 's>h': 's → h at the start', spirant: 'b, d → v, dh between vowels', hard: 'b, d, g → p, t, k',
    voicing: 'p, t, k → b, d, g between vowels', lenition: 'p, t, k → f, th, h between vowels', lvoc: 'al, el, ol → au, eu, ou', 'r>l': 'r → l', 'l>r': 'l → r', rhota: 's, z → r between vowels', 'k>q': 'k → q before a, o, u',
    'w>gw': 'w → gw at the start', 'w>v': 'w → v', nloss: 'n is swallowed before s, z, f, v, th', assim: 'kt → tt, tk → kk, kp → pp', breaking: 'e, o → ie, uo in the first syllable', 'i>e': 'i → e', 'e>i': 'e → i', 'u>y': 'u → y', 'o>u': 'o → u',
    'u>o': 'u → o', 'a>o': 'a → o', monoph: 'ai, au, ei, ou → e, o, i, u', syncope: 'a vowel in the middle is swallowed', apocope: 'the last vowel is lost', nfinal: 'n is added after a last vowel', afinal: 'a is added after a last consonant',
  };
  const LAW = {};
  LAWS.forEach((l, i) => { l.rank = i; l.brief = BRIEF[l.id]; l.not = (l.not || '').split(' ').filter(Boolean); LAW[l.id] = l; });
  const clash = (a, b) => LAW[a].not.includes(b) || LAW[b].not.includes(a);

  // one word in small letters
  function bend(laws, word) {
    let w = word;
    for (const id of laws) for (const [re, rep] of LAW[id].on) w = w.replace(re, rep);
    if (w === word) return w;
    w = w.replace(/(.)\1\1+/g, '$1$1').replace(/^(.)\1/, '$1');
    return w.length < 2 || !/[aeiouy]/.test(w) ? word : w;                     // too little would be left of it
  }
  function apply(laws, str) {
    return str.split(/([ -])/).map((part, i) => {
      if (i % 2 || !part) return part;
      const w = bend(laws, part.toLowerCase());
      return part[0] === part[0].toLowerCase() ? w : cap(w);
    }).join('');
  }

  // The laws of a new daughter: two to four that visibly touch her mother's words, that her sisters
  // don't already have, and that leave her with a name of her own.
  // o: { name, words, taken: Set of names, heard: laws in the family already }
  function choose(rnd, o) {
    const words = [...new Set(o.words.flatMap(w => w.toLowerCase().split(/[ -]/)).filter(Boolean))];
    const live = LAWS.map(l => [l.id, words.filter(w => bend([l.id], w) !== w).length / words.length * (l.id === 'nfinal' || l.id === 'afinal' ? 0.25 : 1)]).filter(x => x[1] >= 0.05);
    let best = null, top = -1e9;
    for (let t = 0; t < 20; t++) {
      const pool = live.map(([id, s]) => [id, Math.sqrt(s) * Math.pow(0.4, o.heard.filter(h => h === id).length)]), laws = [], n = rnd.int(2, 4);
      while (laws.length < n && pool.length) {
        let r = rnd() * pool.reduce((s, x) => s + x[1], 0), i = 0;
        while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++;
        const [id] = pool.splice(i, 1)[0];
        if (!laws.some(l => clash(l, id))) laws.push(id);
      }
      laws.sort((a, b) => LAW[a].rank - LAW[b].rank);
      const name = apply(laws, o.name), own = name !== o.name && !o.taken.has(name), now = words.map(w => bend(laws, w));
      let near = 3;
      for (const other of o.taken) if (Math.abs(other.length - name.length) < 3) near = Math.min(near, distance(name, other));
      const score = (own ? 1 : 0) + Math.min(0.8, now.filter((w, i) => w !== words[i]).length / words.length) + 0.12 * near - 0.1 * Math.max(0, name.length - o.name.length - 1)
        - 0.8 * (1 - new Set(now).size / words.length) - (laws.length < 2 ? 0.5 : 0);
      if (score > top) { top = score; best = { laws, name, own }; }
    }
    return best;
  }

  // ------------------------------------------------------------------ sounds
  // a word as its sounds: "shathi" is sh a th i
  const SOUND = /sh|ch|th|kh|zh|ts|dh|y(?=[aeiou])|[aeiouy]|[a-z]/g;
  const split = w => w.toLowerCase().match(SOUND) || [];
  const isV = (s, next) => 'aeiou'.includes(s) || (s === 'y' && !(next && 'aeiou'.includes(next)));
  // what a mouth without a sound says instead, nearest first
  const NEAR = {
    p: 'b f v', b: 'p v m', t: 'd th ts s', d: 't dh z n', k: 'g q kh h', g: 'k q kh', q: 'k g kh h', m: 'n b', n: 'm l', f: 'v p h', v: 'f w b', s: 'sh ts z th', z: 's zh dh',
    h: 'kh k f', l: 'r n', r: 'l d', w: 'v b', y: 'j zh l', j: 'zh ch y d', sh: 's ch zh', ch: 'sh ts t', th: 't s f', kh: 'k h q', zh: 'sh z j', ts: 's t ch', dh: 'd z th',
    a: 'o e', e: 'i a', i: 'e y', o: 'u a', u: 'o y', Y: 'i u e',
  };
  for (const k in NEAR) NEAR[k] = NEAR[k].split(' ');

  function distance(a, b, soft) {                       // steps from one word to the other; a near sound counts half when soft
    const x = split(a), y = split(b), d = [];
    for (let j = 0; j <= y.length; j++) d[j] = j;
    for (let i = 1; i <= x.length; i++) {
      let diag = d[0]; d[0] = i;
      for (let j = 1; j <= y.length; j++) {
        const s = x[i - 1], t = y[j - 1], swap = s === t ? 0 : soft && ((NEAR[s] || []).includes(t) || (NEAR[t] || []).includes(s) || (isV(s) && isV(t))) ? 0.5 : 1;
        const v = Math.min(diag + swap, d[j] + 1, d[j - 1] + 1);
        diag = d[j]; d[j] = v;
      }
    }
    return d[y.length];
  }
  // would someone who knows the one word recognise the other?
  const similar = (a, b) => a === b || distance(a, b, true) / Math.max(split(a).length, split(b).length) <= 0.42;

  // What a tongue's own words are made of: its sounds, and where it allows them to stand.
  function habits(words) {
    const h = { sounds: new Set(), pairs: new Set(), ends: new Map(), n: 0, last: new Map() };
    for (const w of words) for (const part of w.split(/[ -]/)) {
      const s = split(part);
      if (!s.length) continue;
      h.n++;
      s.forEach((x, i) => {
        h.sounds.add(x);
        const next = s[i + 1];
        if (next && isV(x, next) === isV(next, s[i + 2])) h.pairs.add((i ? '' : '^') + x + ' ' + next);
      });
      const z = s[s.length - 1], m = isV(z) ? h.last : h.ends;
      m.set(z, (m.get(z) || 0) + 1);
    }
    h.closed = [...h.ends.values()].reduce((a, b) => a + b, 0) / Math.max(1, h.n);
    h.vowel = [...h.last].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0])[0] || 'a';
    return h;
  }
  // A borrowed word is bent until it fits: sounds the borrowers lack give way to the nearest they
  // have, and clusters and endings foreign to them are opened with a vowel.
  function adapt(word, h) {
    const s = split(word), out = [];
    const say = (x, v) => { if (h.sounds.has(x)) return x; const alt = (NEAR[x === 'y' && v ? 'Y' : x] || []).find(y => h.sounds.has(y)); return alt || (v ? 'a' : ''); };
    s.forEach((x, i) => {
      const v = isV(x, s[i + 1]), y = say(x, v), last = out[out.length - 1];
      if (!y || (last && last.x === y)) return;
      if (last && last.v === v) {
        const at = (out.length === 1 ? '^' : '') + last.x + ' ' + y;
        if (v) { if (!h.pairs.has(at) && !h.pairs.has(last.x + ' ' + y)) return; }                      // two vowels they don't join: the first will do
        else if (!h.pairs.has(at) && !(out.length > 1 && h.closed > 0.25 && h.ends.has(last.x))) {
          const echo = [...out].reverse().find(o => o.v) || { x: say(s.find((q, j) => isV(q, s[j + 1])) || 'a', true) };
          out.push({ x: echo.x, v: true });
        }
      }
      out.push({ x: y, v });
    });
    const end = out[out.length - 1];
    if (end && !end.v && !h.ends.has(end.x) && !(h.closed > 0.35 && h.ends.size > 3)) out.push({ x: h.vowel, v: true });
    const w = out.map(o => o.x).join('').replace(/(.)\1\1+/g, '$1$1');
    return w.length > 1 && out.some(o => o.v) ? w : word;
  }

  // ------------------------------------------------------------------ words
  // Things every people has had a word for since the beginning, and things that had to be learned
  // from someone or brought from somewhere.
  const OLD = ['water', 'fire', 'sun', 'moon', 'star', 'rain', 'wind', 'stone', 'tree', 'fish', 'bird', 'wolf', 'mother', 'father', 'child', 'king', 'eye', 'hand', 'tooth', 'bread', 'salt', 'night', 'one', 'two', 'three'];
  const SKILL = { writing: 'letter', bronze: 'bronze', sail: 'ship', iron: 'iron', roads: 'road', print: 'book', lens: 'telescope' };
  const GOODS = ['horse', 'cat', 'tea', 'pepper'];
  const NEW = [...Object.values(SKILL), ...GOODS];
  const rootOf = c => { while (c.parent) c = c.parent; return c; };
  // a word of the first speakers' tongue, worn down by every law between them and c
  const inherit = (c, thing) => (c.parent ? apply(c.rules, inherit(c.parent, thing)) : c.lang.coin(thing));

  // The word a tongue has for a thing in a year, as { form, since, how, from, root }; null if it has none.
  // how: 'old' (from its mother), 'own' (they were the first they knew of), 'taken' (from the tongue in .from)
  function word(c, thing, year) {
    const list = c.words && c.words[thing];
    if (!list) return OLD.includes(thing) || !c.words ? { form: inherit(c, thing), since: c.born, how: c.parent ? 'old' : 'own', root: rootOf(c), from: null } : null;
    let e = null;
    for (const x of list) if (year == null || x.since <= year) e = x; else break;
    return e;
  }

  // ------------------------------------------------------------------ who speaks what
  // A town keeps its founders' speech. When the realm that holds it comes to speak a daughter of
  // that tongue, so does the town; and after two hundred years under rulers with another tongue its
  // children grow up speaking theirs. Sets ct.speech, and c.voices (speakers in each decade), c.ended.
  const FORGET = 200;
  function settle(A) {
    const { cities, cultures, polities, STEP, STEPS, END } = A;
    const turns = polities.map(p => new Map(p.cults.slice(1)));               // the year a realm's speech became a daughter's
    for (const ct of cities) {
      const from = ct.from >= 0 ? cities[ct.from] : null, end = ct.ended == null ? END : ct.ended - STEP;
      let now = from ? speechAt(from, ct.founded) : ct.cults[0][1], under = 0, i = 0;
      ct.speech = [[ct.founded, now]];
      for (let y = ct.founded; y <= end; y += STEP) {
        while (i + 1 < ct.own.length && ct.own[i + 1][0] <= y) i++;
        const p = polities[ct.own[i][1]], d = turns[p.id].get(y);
        let next = now;
        if (d && (now === d.parent || ct === cities[capitalIn(p, y)])) next = d;
        const court = tongueIn(p, y);
        if (court === next) under = 0;
        else if ((under += STEP) >= FORGET) { next = court; under = 0; }
        if (next !== now) { now = next; if (ct.speech[ct.speech.length - 1][0] === y) ct.speech.pop(); ct.speech.push([y, now]); }
      }
    }
    for (const c of cultures) { c.voices = new Float32Array(STEPS + 1); c.ended = null; c.lastTown = null; }
    for (const ct of cities) {
      let j = 0;
      for (let s = Math.ceil(ct.founded / STEP); s <= STEPS; s++) {
        const y = s * STEP;
        if (ct.ended != null && ct.ended <= y) break;
        while (j + 1 < ct.speech.length && ct.speech[j + 1][0] <= y) j++;
        ct.speech[j][1].voices[s] += ct.pops[s] || ct.pops[Math.max(0, s - 1)] || 300;
      }
    }
    for (const c of cultures) {
      let s = STEPS;
      while (s >= 0 && !c.voices[s]) s--;
      if (s === STEPS) continue;
      c.ended = Math.max(c.born, (s + 1) * STEP);
      // the last town to speak it: the one that gave it up in that very year
      c.lastTown = cities.find(ct => ct.speech.some(([y, t], k) => t === c && ((ct.speech[k + 1] ? ct.speech[k + 1][0] : ct.ended) === c.ended))) || null;
      c.heir = c.lastTown ? speechAt(c.lastTown, c.ended) : null;
    }
  }
  const lastAt = (list, y) => { let v = list[0]; for (const x of list) if (x[0] <= y) v = x; else break; return v; };
  const tongueIn = (p, y) => lastAt(p.cults, y)[1];
  const capitalIn = (p, y) => lastAt(p.caps, y)[1];
  function speechAt(ct, y) { return ct.speech ? lastAt(ct.speech, y)[1] : lastAt(ct.cults, y)[1]; }
  const spoken = (c, y) => c.born <= y && (c.ended == null || c.ended > y);

  // ------------------------------------------------------------------ goods
  // Something first grown or tamed in one place goes from town to town along the roads and sea
  // lanes. Returns when each town first had it and from which town: { at, via, first: [towns] }
  const HOME = {
    horse: (w, k, B) => [B.grassland, B.steppe, B.savanna].includes(w.biome[k]),
    cat: (w, k, B, s) => [B.desert, B.shrub, B.colddesert].includes(w.biome[k]) && s.river > 0.3,
    tea: (w, k, B) => w.precip[k] > 900 && w.temp[k] > 9 && w.temp[k] < 26 && w.elev[k] > 0.09,
    pepper: (w, k, B) => [B.jungle, B.seasonal].includes(w.biome[k]) && w.temp[k] > 21,
  };
  function carry(A, net, good) {
    const { cities, sites, world, END } = A, B = window.Worldgen.B, rnd = C.rng('goods:' + A.seed + '/' + good);
    const homes = cities.filter(ct => ct.founded < 2400 && HOME[good](world, ct.k, B, sites[ct.site])).map(ct => ({ ct, y: ct.founded + 60 + Math.round(rnd() * rnd() * 90) * 10 }))
      .filter(h => h.y < END - 200 && (h.ct.ended == null || h.ct.ended > h.y)).sort((a, b) => a.y - b.y || a.ct.id - b.ct.id);
    const at = new Float64Array(cities.length).fill(Infinity), via = new Int32Array(cities.length).fill(-1), first = [];
    if (!homes.length) return { at, via, first };
    const start = homes[Math.min(homes.length - 1, Math.floor(rnd() * rnd() * Math.min(12, homes.length)))];
    const flow = (ct, y) => {
      const queue = [[y, ct.id, -1]];
      while (queue.length) {
        let b = 0;
        for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[b][0]) b = i;
        const [t, id, from] = queue.splice(b, 1)[0];
        if (t >= at[id]) continue;
        at[id] = t; via[id] = from;
        for (const e of net.adj[id]) {
          const o = e.a.id === id ? e.b : e.a, go = Math.max(t, e.since, o.founded), paved = e.paved != null && e.paved <= go;
          const n = go + (e.sea ? 16 : paved ? 9 : 20);
          if (n < at[o.id] && n <= END && (o.ended == null || o.ended > n) && (cities[id].ended == null || cities[id].ended > go)) queue.push([n, o.id, id]);
        }
      }
    };
    first.push(start.ct); flow(start.ct, start.y);
    // far away, others may come upon the same thing by themselves before any trader brings it
    for (const h of homes) if (first.length < 3 && at[h.ct.id] > h.y + 700 && rnd() < 0.3) { first.push(h.ct); flow(h.ct, h.y); }
    return { at, via, first };
  }

  // ------------------------------------------------------------------ the telling
  // Every tongue's words for the things that had to be learned or brought, year by year, from the
  // skills in the history and the goods on its roads. Sets c.words[thing] = [entries in order].
  function tell(A, net) {
    if (A.told) return A.told;
    const { cultures, cities, events, polities, STEP, STEPS } = A, queue = [];
    const T = A.told = { goods: {}, coined: [] };
    for (const c of cultures) c.words = {};
    const names = new Map(cultures.map(c => [c, [c.autonym]]));
    for (const ct of cities) { const l = names.get(ct.cults[0][1]); if (l.length < 40) l.push(ct.names[0][1]); }
    const ways = new Map(), habit = c => { let h = ways.get(c); if (!h) ways.set(c, (h = habits([...OLD.map(w => inherit(c, w)), ...names.get(c)]))); return h; };
    const put = (c, thing, e) => { (c.words[thing] = c.words[thing] || []).push(e); return e; };
    const own = (c, thing, year) => { T.coined.push(put(c, thing, { form: inherit(c, thing), since: year, how: 'own', from: null, root: rootOf(c), by: c, thing })); };
    const take = (c, thing, year, d) => {
      const w = word(d, thing, year), had = word(c, thing, year);
      if (!w || (had && had.root === w.root && had.how === 'taken')) return false;
      const e = put(c, thing, { form: adapt(w.form, habit(c)), since: year, how: 'taken', from: d, heard: w.form, root: w.root });
      if (had) e.lost = had.form;
      return true;
    };
    const has = (c, thing) => !!c.words[thing];
    // skills, as the history tells them, and the birth of each daughter with her mother's words
    events.forEach((e, i) => {
      if (e.type === 'tech') queue.push([e.year, 0, i, () => { const thing = SKILL[e.tech]; if (!has(e.culture, thing) && !(e.from && has(e.from, thing) && take(e.culture, thing, e.year, e.from))) own(e.culture, thing, e.year); }]);
      if (e.type === 'drift') queue.push([e.year, 3, i, () => {
        for (const thing in e.from.words) { const w = word(e.from, thing, e.year); if (w) put(e.to, thing, { form: apply(e.to.rules, w.form), since: e.year, how: 'old', from: e.from, root: w.root }); }
      }]);
    });
    // goods, when the first town of a tongue has them
    if (net) GOODS.forEach((good, g) => {
      const G = T.goods[good] = carry(A, net, good);
      cities.filter(ct => G.at[ct.id] < Infinity).sort((a, b) => G.at[a.id] - G.at[b.id] || a.id - b.id).forEach((ct, i) => {
        const y = Math.ceil(G.at[ct.id] / STEP) * STEP, c = speechAt(ct, y), u = G.via[ct.id] >= 0 ? cities[G.via[ct.id]] : null;
        queue.push([y, 1, g * 1e4 + i, () => { if (has(c, good)) return; const d = u ? speechAt(u, y) : null; if (!(d && d !== c && has(d, good) && take(c, good, y, d))) own(c, good, y); if (!u) T.coined[T.coined.length - 1].town = ct; }]);
      });
    });
    // and the word for a king, from strangers who have ruled most of a people for over a century
    const held = cultures.map(() => new Map());
    for (const ct of cities) {
      let j = 0, i = 0;
      for (let s = Math.ceil(ct.founded / STEP); s <= STEPS; s++) {
        const y = s * STEP;
        if (ct.ended != null && ct.ended <= y) break;
        while (j + 1 < ct.speech.length && ct.speech[j + 1][0] <= y) j++;
        while (i + 1 < ct.own.length && ct.own[i + 1][0] <= y) i++;
        const c = ct.speech[j][1], r = tongueIn(polities[ct.own[i][1]], y);
        if (r === c) continue;
        const m = held[c.id]; let a = m.get(r); if (!a) m.set(r, (a = new Float32Array(STEPS + 1)));
        a[s] += ct.pops[s] || 0;
      }
    }
    cultures.forEach(c => held[c.id].forEach((a, r) => {
      let run = 0;
      for (let s = 0; s <= STEPS; s++) { run = c.voices[s] && a[s] > 0.55 * c.voices[s] ? run + 1 : 0; if (run === 11) { queue.push([s * STEP, 2, c.id * 1000 + r.id, () => {
        if (!c.words.king) put(c, 'king', { ...word(c, 'king'), since: c.born });
        take(c, 'king', s * STEP, r);
      }]); break; } }
    }));
    queue.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const q of queue) q[3]();
    return T;
  }

  // the old words two tongues share: how many are still the same, and how many you would know if you heard them
  function kept(a, b, year) {
    let same = 0, near = 0;
    for (const w of OLD) { const x = word(a, w, year).form, y = word(b, w, year).form; if (x === y) same++; else if (similar(x, y)) near++; }
    return { same, near, of: OLD.length };
  }

  window.Tongues = { LAWS, LAW, apply, choose, split, habits, adapt, distance, similar, OLD, SKILL, GOODS, NEW, inherit, word, rootOf, settle, speechAt, spoken, carry, tell, kept, FORGET };
})();
