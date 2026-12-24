// Uses the Globe the way a visitor would, in a private browser: deno run -A tools/globe_use.js [night roads sizes plain]
// (about a minute for everything; tools/globe_check.js, annals_check.js and roads_check.js look at the worlds themselves)
import { open, sleep } from './look.js';
const want = Deno.args.length ? Deno.args : ['night', 'roads', 'sizes', 'plain'], t0 = Date.now();
let good = 0; const bad = [];
const ok = (yes, what) => { if (yes) good++; else { bad.push(what); console.log('BAD', what); } };
const keep = o => Object.entries(o).map(([k, v]) => `if (!localStorage.getItem('corner:${k}')) localStorage.setItem('corner:${k}', ${JSON.stringify(JSON.stringify(v))});`).join('');
const P = o => ({ view: 'globe', history: false, spin: false, clouds: true, labels: true, layer: 'terrain', night: false, roads: true, ...o });
const b = await open(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), bare = want.includes('plain') ? await open(['--disable-gpu', '--disable-software-rasterizer']) : null;
const settled = `window.globeApp && globeApp.world && document.querySelector('#veil').classList.contains('hidden') && (!globeApp.prefs.history || (globeApp.annals && (!globeApp.prefs.roads || globeApp.net))) && (!globeApp.prefs.night || globeApp.annals)`;
async function world(prefs, o = {}, seed = 'amber', br = b) { const p = await br.page(null, { w: 1366, h: 768, ...o, before: keep({ 'globe:seed': seed, 'globe:prefs': P(prefs) }) }); await p.go('exhibits/globe/index.html'); ok(await p.until(settled, 50000), `a world appears (${JSON.stringify(prefs)})`); await sleep(500); return p; }
// how much of the globe's picture is lamplight (warm and bright beside its surroundings), and how bright it is on the whole
const look = p => p.run(`(() => { const v = globeApp.prefs.view === 'map' ? '#map' : '#gl', g = document.querySelector(v), c = document.createElement('canvas'), w = c.width = 503, h = c.height = 352, x = c.getContext('2d', { willReadFrequently: true }); globeApp.frame(); x.drawImage(g, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; let lamps = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { sum += d[i] + d[i + 1] + d[i + 2]; if (d[i] > 120 && d[i] > d[i + 2] * 1.9) lamps++; } return { lamps, light: Math.round(sum / d.length * 4 / 3) }; })()`);
const jobs = {
  async night() {
    const p = await world({}, { w: 900, h: 620 }), day = await look(p);
    const press = id => p.run(`document.querySelector('${id}').click(); 1`);
    await press('#t-night'); ok(await p.until('globeApp.night === 1 && globeApp.annals && document.querySelector("#veil").classList.contains("hidden")', 25000), 'the sun goes round'); await sleep(500);
    const dark = await look(p); ok(dark.light < day.light * 0.7, `night is darker than day (${dark.light} and ${day.light})`); ok(dark.lamps > 60, `towns are lit without History (${dark.lamps})`);
    await p.run(`globeApp.setLayer('biomes')`); await p.until('globeApp.night === 0', 9000); ok(await p.run('globeApp.night') === 0, 'the measured layers are read by daylight');
    await p.run(`globeApp.setLayer('terrain')`); ok(await p.until('globeApp.night === 1', 9000), 'and the night comes back with the terrain');
    await p.go('exhibits/globe/index.html'); await p.until(settled, 50000); await sleep(400); ok(await p.run('globeApp.night') === 1 && await p.run(`document.querySelector('#t-night').getAttribute('aria-pressed')`) === 'true', 'night is remembered');
    await p.run(`document.querySelector('#v-map').click(); 1`); await sleep(500); const map = await look(p); ok(map.lamps > 200, `lamps on the flat map (${map.lamps})`);
    await press('#t-hist'); await p.until(settled, 20000); await p.run('globeApp.setYear(900); 1'); await sleep(200); const early = await look(p); ok(early.lamps < map.lamps / 4 && early.lamps > 0, `few lamps in year 900 (${early.lamps})`);
    await press('#t-night'); await p.until('globeApp.night === 0', 9000); ok((await look(p)).light > map.light * 1.7, 'and day again on the map'); ok(!p.errors.length, 'night: ' + p.errors); await p.close();
    const q = await world({ night: true }, { reduced: true, w: 900, h: 620 }, 'willow'); ok(await q.run('globeApp.night') === 1, 'with less motion it is simply night'); const a = await look(q); await sleep(600); const c = await look(q); ok(a.light === c.light && a.lamps === c.lamps, 'and nothing flickers'); ok(!q.errors.length, 'less motion: ' + q.errors); await q.close();
  },
  async roads() {
    const p = await world({ history: true, view: 'map', labels: false });
    const ink = () => p.run(`(() => { globeApp.frame(); const c = document.querySelector('#ov'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; })()`);
    for (let i = 0; i < 4; i++) await ink();       // Chrome smooths edges a little differently once a canvas is read back often
    const all = await ink(); await p.run(`document.querySelector('#t-roads').click(); 1`); const none = await ink(); ok(all > none * 1.25, `the button hides the roads (${all} and ${none})`); await p.run(`document.querySelector('#t-roads').click(); 1`); const again = await ink(); ok(Math.abs(again - all) < all * 0.01, `and brings them back (${all}, then ${again})`);
    const more = []; for (const y of [600, 1500, 2300, 3000]) { await p.run(`globeApp.setYear(${y}); 1`); more.push(await p.run(`globeApp.net.chains.filter(c => c.since <= globeApp.year).length`)); } ok(more.every((n, i) => !i || n > more[i - 1]), 'roads grow with the years ' + more);
    const key = await p.run(`document.querySelector('#h-ways').innerText.replace(/\\s+/g, ' ')`); ok(/\d+ paved roads? \d+ tracks? \d+ sea lanes?/.test(key), 'the key counts the lines: ' + key);
    for (const v of ['globe', 'map']) for (const z of [1, 2, 4.4]) { await p.run(`globeApp.setView('${v}'); globeApp.view.zoom = ${z}; globeApp.mapv.zoom = ${z}; globeApp.setYear(2990); globeApp.setYear(3000); globeApp.frame(); 1`); ok(await ink() > 300, `${v} at ${z}`); }
    await p.run(`globeApp.setYear(1200); document.querySelector('#h-play').click(); 1`); ok(await p.until('globeApp.year > 1250', 15000), `history plays with roads (${await p.run('globeApp.year')})`); await p.run(`document.querySelector('#h-play').click(); 1`);
    const at = await p.run(`(() => { globeApp.setView('globe'); globeApp.setYear(3000); globeApp.view.zoom = 1.6; const c = globeApp.annals.cities.slice().sort((a, b) => b.pops[300] - a.pops[300])[0], w = globeApp.world, la = 90 - ((Math.floor(c.k / w.W) + .5) / w.H) * 180, lo = ((c.k % w.W) + .5) / w.W * 360 - 180; globeApp.view.lat = la * Math.PI / 180; globeApp.view.lon = lo * Math.PI / 180; globeApp.frame(); const q = globeApp.project(la, lo), r = document.querySelector('#stage').getBoundingClientRect(); return [r.left + q.x, r.top + q.y, c.name]; })()`);
    await p.click(at[0], at[1]); await sleep(300); ok(await p.run(`document.querySelector('#pin-title').textContent`) === at[2], 'a click on a town opens its card');
    await p.run(`document.querySelector('#new').click(); 1`); await sleep(300); ok(await p.until(settled, 50000), 'a new world gets its own roads'); ok(!p.errors.length, 'roads: ' + p.errors); await p.close();
  },
  async sizes() {
    const p = await world({ history: true, night: true }, { w: 1920, h: 950 }, 'willow');
    for (const [w, h] of [[1920, 950], [1366, 768], [1160, 720], [960, 700], [768, 1024], [560, 800], [400, 860], [375, 812], [320, 640]]) {
      await p.size(w, h); await sleep(350);
      const r = await p.run(`(() => { const box = s => document.querySelector(s).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; globeApp.selectCity(globeApp.annals.cities[0]); const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the window'); const st = box('#stage'); for (const e of document.querySelectorAll('.toggles button, header button, header select, header input, #pin, #timeline')) { const q = e.getBoundingClientRect(); if (!q.width) continue; if (q.right > innerWidth + 1 || q.left < -1) out.push((e.id || e.textContent) + ' sticks out'); } if (hit(box('#pin'), box('.toggles'))) out.push('the card covers the buttons'); if (hit(box('#timeline'), box('#pin'))) out.push('the card covers the years'); const hs = [...document.querySelectorAll('header button, header select, header input')].map(e => e.getBoundingClientRect()); for (let i = 0; i < hs.length; i++) for (let j = 0; j < i; j++) if (hit(hs[i], hs[j])) out.push('header controls overlap'); return out; })()`);
      ok(!r.length, `${w}x${h}: ${[...new Set(r)].join(', ')}`);
    }
    ok(!p.errors.length, 'sizes: ' + p.errors); await p.close();
  },
  async plain() {       // no graphics at all: the flat map has to do
    const p = await world({ history: true, night: true }, {}, 'amber', bare); ok(await p.run(`document.querySelector('#gl').classList.contains('hidden') && !document.querySelector('#map').classList.contains('hidden')`), 'without WebGL there is still a map'); ok((await look(p)).lamps > 200, 'with lamps on it'); ok(!p.errors.filter(e => !/WebGL|webgl/.test(e)).length, 'no graphics: ' + p.errors); await p.close();
  },
};
// two at a time: drawing without a graphics card is heavy work
const list = want.slice(), many = Number(Deno.env.get('MANY') || 2), run = async () => { while (list.length) { const j = list.shift(); try { await jobs[j](); } catch (e) { ok(false, `${j} broke off: ${e.message}`); } } };
await Promise.all(Array.from({ length: many }, run));
await b.close(); if (bare) await bare.close();
console.log(`${good + bad.length} things checked in ${Math.round((Date.now() - t0) / 1000)} s: ${bad.length ? bad.length + ' wrong' : 'all fine'}`); Deno.exit(bad.length ? 1 : 0);
