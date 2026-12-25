// The languages of generated worlds, headless.
//   deno run -A tools/tongues_check.js show [seed]    prints a world's families, their laws and their words
//   deno run -A tools/tongues_check.js [seeds…]       checks that everything hangs together (about 15 s a world)
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js', 'exhibits/globe/tongues.js', 'exhibits/globe/annals.js', 'exhibits/globe/roads.js');
const TG = Tongues, AN = Annals, C = Corner;
async function world(seed, set = {}) {
  const w = await Worldgen.generate(seed, set, () => {}), lang = Lang.makeLanguage(seed), planet = lang.name('world'), feats = Features.find(w, lang), t0 = performance.now();
  const A = AN.simulate(w, feats, lang, seed, { planet: planet.name }), t1 = performance.now(), net = Roads.build(A), t2 = performance.now();
  TG.tell(A, net);
  return { A, net, planet, ms: [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round) };
}
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'k';

if (Deno.args[0] === 'show') {
  const { A, planet, ms } = await world(Deno.args[1] || 'salt');
  console.log(`${planet.name}: ${A.cultures.length} tongues; history ${ms[0]} ms, roads ${ms[1]} ms, words ${ms[2]} ms\n`);
  const show = (c, d) => {
    const w = t => { const e = TG.word(c, t); return e ? e.form + (e.how === 'taken' ? `<${e.from.autonym}` : e.how === 'own' && c.parent ? '!' : '') : '–'; };
    console.log(`${'  '.repeat(d)}${c.autonym}  ${c.born}${c.ended != null ? '–' + c.ended : ''}  ${fmt(c.voices[300])}  ${(c.rules || []).join(', ')}${c.after ? ' (named after ' + c.after.name + ')' : ''}`);
    console.log(`${'  '.repeat(d)}   ${['water', 'fire', 'sun', 'moon', 'mother', 'king', 'one', 'two', 'three'].map(w).join(' ')} | ${TG.NEW.map(t => w(t)).join(' ')}`);
    for (const k of A.cultures.filter(o => o.parent === c)) show(k, d + 1);
  };
  for (const c of A.cultures) if (!c.parent) show(c, 0);
  console.log('\nfirst words: ' + A.told.coined.map(e => `${e.thing} ${e.form} (${e.by.autonym}, ${e.since}${e.town ? ', in ' + e.town.name : ''})`).join('; '));
  for (const e of A.events) if (e.type === 'hush' || e.type === 'drift') console.log(e.year, e.text);
  Deno.exit(0);
}

let good = 0; const bad = [], T0 = Date.now();
const ok = (yes, what) => { if (yes) good++; else { bad.push(what); if (bad.length < 25) console.log('BAD', what); } };

// the laws by themselves: each leaves a word a word, does nothing twice, and has a sentence and a parallel from Earth
const words = []; { const r = C.rng('words'); for (let i = 0; i < 12; i++) { const L = Lang.makeLanguage('w' + i); for (const t of [...TG.OLD, ...TG.NEW]) words.push(L.coin(t)); } for (let i = 0; i < 200; i++) words.push(r.pick(words) + r.pick(words)); }
for (const l of TG.LAWS) {
  const hit = words.filter(w => TG.apply([l.id], w) !== w);
  ok(hit.length, `${l.id} changes something (${hit.length} of ${words.length})`);
  ok(words.every(w => /^[a-z]{1,}$/.test(TG.apply([l.id], w)) && /[aeiouy]/.test(TG.apply([l.id], w))), l.id + ' leaves words');
  ok(/^[A-Z].*\.$/.test(l.says) && l.here.length > 10 && !/undefined/.test(l.says + l.here), l.id + ' is explained');
  ok(l.not.every(n => TG.LAW[n]), l.id + ' excludes laws that exist');
}
ok(TG.split('shathi').join(' ') === 'sh a th i' && TG.split('yayky').join(' ') === 'y a y k y', 'words come apart into sounds');
ok(TG.distance('kitab', 'kitab') === 0 && TG.distance('kitab', 'kitap') === 1 && TG.similar('kitab', 'kitap') && !TG.similar('water', 'bosuk'), 'and are compared');

const seeds = Deno.args.length ? Deno.args : ['salt', 'quill', 'amber', 'north', 'veralune', 'moss'], sum = { tongues: 0, gone: 0, moved: 0, loans: 0, kings: 0, own: 0, daughters: 0 }, late = {};
for (const seed of seeds) {
  const { A, net, ms } = await world(seed), { cultures: cs, cities, STEP, STEPS, END } = A, at = s => `${seed}: ${s}`, two = await world(seed);
  ok(JSON.stringify(cs.map(c => [c.autonym, c.rules, c.ended, c.words && Object.entries(c.words).map(([t, l]) => [t, l.map(e => [e.form, e.since, e.how])])])) === JSON.stringify(two.A.cultures.map(c => [c.autonym, c.rules, c.ended, Object.entries(c.words).map(([t, l]) => [t, l.map(e => [e.form, e.since, e.how])])])), at('the same again the second time'));
  ok(new Set(cs.map(c => c.autonym)).size === cs.length, at('every language has a name of its own'));
  sum.tongues += cs.length;
  for (const c of cs) {
    const n = at(c.autonym);
    if (c.parent) {
      sum.daughters++;
      ok(c.rules.length >= 1 && c.rules.length <= 4, `${n} has one to four laws (${c.rules})`);
      ok(c.rules.every((id, i) => !i || TG.LAW[c.rules[i - 1]].rank <= TG.LAW[id].rank), `${n}: laws in order`);
      ok(c.rules.every(a => c.rules.every(b => a === b || !TG.LAW[a].not.includes(b))), `${n}: laws that go together (${c.rules})`);
      ok(c.born > c.parent.born && TG.spoken(c.parent, c.born), `${n}: born while its mother was spoken`);
      const pool = [...TG.OLD.map(t => TG.inherit(c.parent, t)), c.parent.autonym.toLowerCase(), ...cities.filter(ct => ct.cults[0][1] === c.parent).map(ct => ct.names[0][1].toLowerCase())];
      for (const id of c.rules) ok(pool.some(w => { const m = TG.apply(c.rules.slice(0, c.rules.indexOf(id)), w); return TG.apply([id], m) !== m; }), `${n}: ${id} can be shown on a word`);
      const k = TG.kept(c.parent, c); ok(k.same < k.of, `${n} differs from its mother (${k.same} of ${k.of} the same)`);
    }
    for (const t of TG.OLD) { const e = TG.word(c, t, c.born); ok(e && /^[a-z]+$/.test(e.form) && e.root === (t === 'king' && c.parent ? TG.word(c.parent, t, c.born).root : TG.rootOf(c)), `${n} says ${t} from the start`); }
    for (const [t, l] of Object.entries(c.words)) l.forEach((e, i) => {
      ok(/^[a-z]+$/.test(e.form) && (!i || e.since >= l[i - 1].since) && e.since >= c.born, `${n}: ${t} ${e.form} ${e.since}`);
      if (e.how === 'taken') {
        sum.loans++; if (t === 'king') sum.kings++;
        const src = TG.word(e.from, t, e.since); ok(src && src.form === e.heard && src.root === e.root && e.from !== c, `${n}: ${t} was heard from ${e.from.autonym} in ${e.since}`);
        ok(TG.spoken(e.from, Math.min(e.since, END - STEP)) || e.since === END, `${n}: ${e.from.autonym} was still spoken in ${e.since}`);
      } else if (e.how === 'old' && c.parent && e.from) ok(TG.apply(c.rules, TG.word(c.parent, t, c.born).form) === e.form, `${n}: ${t} comes from its mother by law`);
      else if (TG.NEW.includes(t)) sum.own++;
    });
    ok(c.voices.every((v, s) => v === 0 || s * STEP >= c.born), `${n}: nobody spoke it before it was born`);
    if (c.ended != null) { sum.gone++; ok(c.voices.slice(c.ended / STEP).every(v => !v) && c.voices[c.ended / STEP - 1] > 0, `${n}: silent from ${c.ended}`); ok(!c.lastTown || A.events.some(e => e.type === 'hush' && e.tongue === c && e.year === c.ended && e.k >= 0 && e.text.length > 20), `${n}: its end is in the chronicle`); }
  }
  for (const ct of cities) {
    const s = ct.speech; if (s.length > 1) sum.moved++;
    ok(s[0][0] === ct.founded && s.every(([y, c], i) => (!i || (y > s[i - 1][0] && c !== s[i - 1][1])) && c.born <= y), at(`${ct.name} speaks one language at a time (${s.map(x => x[0] + ' ' + x[1].autonym)})`));
    for (let i = 1; i < s.length; i++) if (s[i][1].parent !== s[i - 1][1]) ok(s[i][0] - ct.founded >= TG.FORGET - STEP, at(`${ct.name} doesn't forget its speech too soon`));
  }
  // everyone speaks something: the speakers add up to the people
  for (const y of [500, 1500, 2500, 3000]) { const s = AN.at(A, y), people = s.cities.reduce((a, c) => a + c.pop, 0), voices = cs.reduce((a, c) => a + c.voices[y / STEP], 0); ok(Math.abs(people - voices) < people * 0.01 + 1000, at(`${Math.round(voices)} speakers, ${Math.round(people)} people in ${y}`)); }
  // goods reach a town only after a neighbour has them
  for (const [g, G] of Object.entries(A.told.goods)) cities.forEach(ct => { const u = G.via[ct.id]; ok(G.at[ct.id] === Infinity ? u < 0 : u < 0 ? G.first.includes(ct) : G.at[u] < G.at[ct.id], at(`${g} came to ${ct.name} from a town that had it`)); });
  for (const t of TG.NEW) { const f = Math.min(...A.told.coined.filter(e => e.thing === t).map(e => e.since)), n = new Set(cs.filter(c => TG.spoken(c, END) && c.words[t]).map(c => TG.word(c, t).root)).size; if (isFinite(f)) (late[t] = late[t] || []).push([f, n]); }
  console.log(`${seed}: ${cs.length} languages, ${cs.filter(c => c.ended != null).length} gone; history ${ms[0]} ms, words ${ms[2]} ms`);
}
const mean = (l, i) => l.reduce((a, x) => a + x[i], 0) / l.length;
console.log(`in all ${sum.tongues} languages (${sum.daughters} daughters, ${sum.gone} fell silent), ${sum.moved} towns changed their speech, ${sum.own} new words coined, ${sum.loans} borrowed, ${sum.kings} of them “king”`);
console.log('how many words there are for a thing in year 3000, by when it was first made: ' + Object.entries(late).sort((a, b) => mean(a[1], 0) - mean(b[1], 0)).map(([t, l]) => `${t} ${Math.round(mean(l, 0))}: ${mean(l, 1).toFixed(1)}`).join(', '));
console.log(`${good + bad.length} things checked in ${Math.round((Date.now() - T0) / 1000)} s: ${bad.length ? bad.length + ' wrong' : 'all fine'}`); Deno.exit(bad.length ? 1 : 0);
