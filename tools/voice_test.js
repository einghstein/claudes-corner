// Can the Globe's voice say everything? All words, names and towns of some worlds: no letter may be left out;
// and of every fourth one the sound is made: nothing broken, too long, too loud or too quiet, no click at the ends.
//   deno run -A tools/voice_test.js [seeds…]       (about ten seconds a world; tools/voice_check.py tells how well it is understood)
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/globe/worldgen.js', 'exhibits/globe/lang.js', 'exhibits/globe/features.js', 'exhibits/globe/tongues.js', 'exhibits/globe/annals.js', 'exhibits/globe/voice.js');
const TG = Tongues, V = Voice; let good = 0; const bad = [], ok = (yes, what) => { if (yes) good++; else { bad.push(what); if (bad.length < 20) console.log('BAD', what); } };
for (const seed of Deno.args.length ? Deno.args : ['salt', 'amber']) {
  const w = await Worldgen.generate(seed, {}, () => {}), lang = Lang.makeLanguage(seed), planet = lang.name('world'), feats = Features.find(w, lang), A = Annals.simulate(w, feats, lang, seed, { planet: planet.name }), all = new Map(), t0 = performance.now();
  const add = (word, c) => { if (word && !all.has(word)) all.set(word, c); };
  add(planet.name, A.cultures[0]); for (const f of feats) add(f.name, A.cultures[0]);
  for (const c of A.cultures) { add(c.autonym, c); for (const t of TG.OLD) add(TG.inherit(c, t), c); for (const e of Object.values(c.words || {}).flat()) if (e && e.form) add(e.form, c); }
  for (const ct of A.cities) for (const n of ct.names) add(n[1], ct.cults[0][1]);
  let secs = 0, n = 0, i = 0, long = 0, spent = 0; const used = {};
  for (const [word, c] of all) {
    const s = V.sounds(word), letters = s.reduce((k, x) => k + (x.x === ' ' ? 0 : x.x.length * x.n), 0); for (const x of s) used[x.x] = (used[x.x] || 0) + 1;
    ok(letters === word.replace(/[ '’-]/g, '').length, `${seed}: ${word} loses a letter (${s.map(x => x.x + x.n).join(' ')})`);
    if (i++ % 4) continue;
    const who = V.of(A.seed, c), t = performance.now(), r = V.render(word, who); spent += performance.now() - t; let top = 0, sum = 0, broken = 0; for (const x of r.data) { if (!Number.isFinite(x)) broken++; const a = Math.abs(x); if (a > top) top = a; sum += x * x; }
    const loud = Math.sqrt(sum / r.data.length), len = r.data.length; n++; secs += r.dur; long = Math.max(long, r.dur);
    ok(!broken, `${seed}: ${word} has broken samples`); ok(top <= 0.901 && loud > 0.045 && loud < 0.25, `${seed}: ${word} is too loud or too quiet (${top.toFixed(2)}, ${loud.toFixed(3)})`); ok(r.dur > 0.2 && r.dur < 0.35 + word.length * 0.16, `${seed}: ${word} takes ${r.dur.toFixed(2)} s`);
    ok(Math.abs(r.data[0]) < 0.01 && Math.abs(r.data[len - 1]) < 0.01, `${seed}: ${word} clicks`); ok(r.marks.every((m, k) => m[2] > m[1] && (!k || m[1] >= r.marks[k - 1][2] - 1e-6)), `${seed}: ${word} has its sounds in disorder`);
  }
  // the same word, the same voice: the same sound; and two voices are not alike
  const [word, c] = [...all][5], a = V.render(word, V.of(A.seed, c)).data, b = V.render(word, V.of(A.seed, c)).data; ok(a.length === b.length && a.every((x, k) => x === b[k]), seed + ': a word sounds the same every time');
  ok(new Set(A.cultures.map(o => V.of(A.seed, o).pitch.toFixed(4))).size === A.cultures.length, seed + ': every language has its own speaker'); ok(A.cultures.every(o => V.of(A.seed, o).stress === V.of(A.seed, TG.rootOf(o)).stress), seed + ': a family keeps its melody');
  console.log(`${seed}: ${all.size} words with ${Object.keys(used).length} sounds (${Object.entries(used).sort((x, y) => x[1] - y[1]).slice(0, 5).map(x => x.join(' ')).join(', ')} the rarest); ${n} said, ${(secs / n).toFixed(2)} s each, the longest ${long.toFixed(1)} s; ${(spent / n).toFixed(0)} ms to make one`);
}
console.log(`${good + bad.length} things checked: ${bad.length ? bad.length + ' wrong' : 'all fine'}`); Deno.exit(bad.length ? 1 : 0);
