// Composes pieces headlessly and prints them: deno run -A tools/musicbox_check.js [seed] [style]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/musicbox/composer.js');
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
