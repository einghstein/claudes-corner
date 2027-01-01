// Composes pieces headlessly and prints them: deno run -A tools/musicbox_check.js [seed] [style]
// or looks through many of them:              deno run -A tools/musicbox_check.js many [how many words]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/musicbox/composer.js');
if (Deno.args[0] === 'many') {
  const n = Number(Deno.args[1]) || 200; let closing = 0, astray = 0, strong = 0, off = 0, high = 0, same = 0, notes = 0; const t = performance.now();
  for (const style of Object.keys(Composer.STYLES)) for (let i = 0; i < n; i++) {
    const p = Composer.compose('word ' + i, style), home = p.keyName.split(' ')[0], st = Composer.STYLES[style], name = x => p.combNames[x.tooth].replace(/\d+$/, '');
    for (const sec of p.sections) {
      const a = sec.from * p.barSteps, b = sec.to * p.barSteps, mel = p.notes.filter(x => x.voice === 'melody' && x.step >= a && x.step < b), last = p.chords.filter(c => c.step < b).at(-1);
      notes += mel.length; if (/^i$/i.test(last.roman)) { closing++; if (name(mel.at(-1)) !== home) astray++; }
      for (let k = 2; k < mel.length; k++) if (mel[k].tooth === mel[k - 1].tooth && mel[k].tooth === mel[k - 2].tooth) same++;
      for (const x of mel) { if (st.strong.includes(x.step % p.barSteps)) { strong++; const ch = p.chords.filter(c => c.step <= x.step).at(-1).name.replace(/[m°]$/, ''), at = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'], sharp = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], pc = q => Math.max(at.indexOf(q), sharp.indexOf(q)), iv = (p.comb[x.tooth] - pc(ch) + 120) % 12; if (![0, 3, 4, 6, 7].includes(iv)) off++; } if (x.tooth === p.comb.length - 1) high++; }
    }
  }
  console.log(`${n} words in ${Object.keys(Composer.STYLES).length} styles, ${((performance.now() - t) / 1000).toFixed(1)} s: ${closing} phrases that close, ${astray} of them don't end at home; ${(off / strong * 100).toFixed(1)}% of the strong beats off their chord; the same note three times running in ${(same / notes * 100).toFixed(1)}%; the top tooth in ${(high / notes * 100).toFixed(1)}%`);
  Deno.exit(astray ? 1 : 0);
}
const seed = Deno.args[0] || 'test';
const styles = Deno.args[1] ? [Deno.args[1]] : Object.keys(Composer.STYLES);
for (const style of styles) {
  const p = Composer.compose(seed, style);
  const secs = p.steps / (p.bpm / 60 * p.beatSteps);
  console.log(`\n${p.title} — ${p.styleName} in ${p.keyName}, ${p.meter}, ${p.bpm} bpm, form ${p.form}, ${p.bars} bars, ${secs.toFixed(0)} s, ${p.notes.length} pins, comb ${p.comb.length} teeth ${p.combNames[0]}..${p.combNames[p.combNames.length - 1]}`);
  console.log('  chords: ' + p.chords.map(c => c.name).join(' '));
  for (const sec of p.sections.slice(0, 2)) {
    const mel = p.notes.filter(n => n.voice === 'melody' && n.step >= sec.from * p.barSteps && n.step < sec.to * p.barSteps);
    let line = '', bar = -1;
    for (const n of mel) { const b = Math.floor(n.step / p.barSteps); if (b !== bar) { line += ' |'; bar = b; } line += ' ' + p.combNames[n.tooth]; }
    console.log(`  ${sec.name}:${line} |`);
  }
  const acc = p.notes.filter(n => n.voice === 'acc' && n.step < 2 * p.barSteps).map(n => `${n.step}:${p.combNames[n.tooth]}`).join(' ');
  console.log('  accompaniment (2 bars): ' + acc);
}
