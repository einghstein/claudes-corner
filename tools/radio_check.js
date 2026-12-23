// Radio station checks: how busy, how varied and how often stuck each station is.
//   deno run -A tools/radio_check.js [steps]          stats for every station
//   deno run -A tools/radio_check.js roll <id> [n]    the first n steps as a piano roll
//   deno run -A tools/radio_check.js custom <eca|life> <rule>
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/radio/stations.js');
const R = window.Radio;
const [mode, a, b] = Deno.args;

function stats(def, steps) {
  const st = new R.Station(def);
  let notes = 0, silent = 0, run = 0, longest = 0, drums = 0, crackles = 0, alive = 0;
  const pitches = new Map();
  for (let i = 0; i < steps; i++) {
    const ev = st.advance();
    notes += ev.notes.length; drums += ev.drums.length; alive += ev.alive;
    if (ev.crackle) crackles++;
    for (const n of ev.notes) pitches.set(n.midi, (pitches.get(n.midi) || 0) + 1);
    if (!ev.notes.length) { silent++; run++; longest = Math.max(longest, run); } else run = 0;
  }
  const secs = steps * st.stepDur;
  const cells = def.kind === 'eca' ? def.w : def.w * def.h;
  return {
    id: def.id.padEnd(12), 'notes/s': (notes / secs).toFixed(2), silent: Math.round(100 * silent / steps) + '%',
    'longest gap s': (longest * st.stepDur).toFixed(1), pitches: pitches.size, 'drums/s': (drums / secs).toFixed(2),
    'nudges/min': (crackles / secs * 60).toFixed(1), alive: Math.round(100 * alive / steps / cells) + '%',
  };
}

function roll(def, n) {
  const st = new R.Station(def);
  const lines = [];
  for (let i = 0; i < n; i++) {
    const ev = st.advance();
    if (ev.row) {
      lines.push([...ev.row].map((v, k) => ev.played.includes(k) ? '@' : v ? '#' : '.').join('') + '  ' + ev.notes.map(x => x.midi).join(' ') + (ev.crackle ? '  *crackle*' : ''));
    } else {
      if (ev.col === 0) {
        lines.push(`gen ${ev.gen}`);
        for (let y = 0; y < def.h; y++) lines.push('  ' + [...ev.grid.slice(y * def.w, y * def.w + def.w)].map(v => v === 1 ? '#' : v === 2 ? '+' : '.').join(''));
      }
      if (ev.crackle) lines.push('  *crackle*');
    }
  }
  console.log(lines.join('\n'));
}

if (mode === 'roll') {
  roll(R.STATIONS.find(s => s.id === a), +b || 40);
} else if (mode === 'custom') {
  const def = R.custom(a, b);
  console.log(def);
  if (def) { console.table([stats(def, 4000)]); roll(def, 24); }
} else {
  const steps = +mode || 4000;
  console.table(R.STATIONS.map(d => stats(d, steps)));
}
