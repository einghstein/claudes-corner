// Opens every exhibit on its own, then every one from the room, and lists what went wrong:
//   deno run -A tools/all_check.js [names …]      (half a minute for all: two pages alone and two rooms at a time;
//   with names only those, so that two halves can run side by side)
import { open, sleep } from './look.js';
const b = await open(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), bad = [], first = await b.page('index.html', { w: 1366, h: 768 }); await first.until('window.CORNER_EXHIBITS && document.querySelectorAll(".obj[data-exhibit]").length');
const only = id => !Deno.args.length || Deno.args.includes(id), all = (await first.run('CORNER_EXHIBITS.map(e => [e.id, e.path])')).filter(e => only(e[0])), objects = (await first.run(`[...document.querySelectorAll('.obj[data-exhibit]')].map(o => o.dataset.exhibit)`)).filter(only);
for (const n of Deno.args) if (!all.some(e => e[0] === n)) bad.push('there is no ' + n);
for (const [id] of all) if (!objects.includes(id)) bad.push(id + ' has no object in the room');
const alone = all.slice(), inside = objects.slice();
async function pages() { for (let e; (e = alone.shift());) { const p = await b.page(e[1], { w: 1366, h: 768 }); await sleep(1200); const title = await p.run('document.title'); if (p.errors.length || !title) bad.push(`${e[0]} alone: ${p.errors}`); await p.close(); } }
async function room(p) {
  for (let id; (id = inside.shift());) {
    await p.run(`location.hash = '${id}'; 1`); const there = await p.until(`(() => { const f = document.querySelector('iframe'); return f && f.contentDocument && f.contentDocument.title && f.src.includes('/${id}/'); })()`, 12000); await sleep(350); if (!there) bad.push(id + ' does not open from the room');
    await p.run(`location.hash = ''; 1`); await sleep(250);
  }
  if (p.errors.length) bad.push('the room: ' + p.errors); await p.close();
}
await Promise.all([pages(), pages(), room(first), b.page('index.html', { w: 1366, h: 768 }).then(async p => { await sleep(600); await room(p); })]);
console.log(`${all.length} exhibits, alone and from the room: ${bad.length ? 'BAD\n' + bad.join('\n') : 'all fine'}`); await b.close(); Deno.exit(bad.length ? 1 : 0);
