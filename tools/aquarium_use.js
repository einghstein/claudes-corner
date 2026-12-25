// Uses the Aquarium the way a visitor does, in a private browser: deno run -A tools/aquarium_use.js [shrimp keep phone]
import { open, sleep } from './look.js';
const only = Deno.args, b = await open(), t0 = Date.now(); let n = 0; const bad = [];
const ok = (what, yes, more = '') => { n++; if (!yes) { bad.push(what); console.log('NOT OK: ' + what, more); } };
const part = async (name, f) => { if (only.length && !only.includes(name)) return; try { await f(); } catch (e) { bad.push(name); console.log(`BROKE in ${name}: ${e.message}`); } };
const text = (p, sel) => p.run(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
const count = p => p.run(`aquarium.T.fish.filter(f => f.crawls).length`), PAGE = 'exhibits/aquarium/index.html';
// where the middle of a shrimp is on the screen: the first of those that f allows
const spot = (p, f) => p.run(`(() => { const T = aquarium.T, v = aquarium.scene.v, r = document.getElementById('tank').getBoundingClientRect(); const f = T.fish.filter(f => f.crawls).filter(${f})[0]; if (!f) return null; const m = Crawl.middle(f); return [r.left + v.X(m.x, m.z), r.top + v.Y(m.y, m.z), f.id]; })()`);

await Promise.all([part('shrimp', async () => {
  // a tank saved before there were any shrimp
  const p = await b.page(PAGE, { w: 1366, h: 900 }); await sleep(500);
  await p.run(`(() => { aquarium.newTank('hollow', 'planted'); const T = aquarium.T, k = T.sp.findIndex(s => s.F.crawls); T.fish = T.fish.filter(f => !f.crawls); if (k >= 0) { T.species.splice(k, 1); T.sp.splice(k, 1); T.goals.splice(k, 1); T.nextSpecies = k; } T.log.length = 0; for (const f of T.fish) delete f.clutch; aquarium.save(); })()`);
  const old = await p.run(`Object.entries(localStorage).filter(e => /aquarium/.test(e[0])).map(e => e[1]).join()`); ok('an old save has no shrimp in it', old.length > 500 && !/shrimp/.test(old));
  await p.go(PAGE); await sleep(700); ok('the old tank opens', await count(p) === 0 && await p.run(`aquarium.T.seed`) === 'hollow'); ok('and says none', /^0shrimp/.test(await p.run(`document.querySelectorAll('#stats div')[1].textContent`)));
  await p.run(`document.getElementById('add-shrimp').scrollIntoView({ block: 'center' }); 1`); await p.click(...await p.middle('#add-shrimp')); await sleep(400);
  const came = await count(p); ok('a button brings some', came >= 8 && came <= 13, came); ok('the diary tells', /shrimp arrived/.test(await text(p, '#diary li'))); ok('they are chosen in the list', await p.run(`document.querySelector('.kind[aria-pressed=true] b').textContent.includes('shrimp')`));
  ok('the button now offers more', await text(p, '#add-shrimp') === 'More shrimp'); ok('they sink from the top', await p.run(`aquarium.T.fish.filter(f => f.crawls).every(f => f.mode === 'arrive')`));
  await p.run(`aquarium.step(25); scrollTo(0, 0); 1`); ok('and are all down in 25 seconds', await p.run(`aquarium.T.fish.filter(f => f.crawls).every(f => f.mode !== 'arrive')`));
  await p.run(`aquarium.showKind(-1); 1`);
  // food
  await p.run(`aquarium.T.food.length = 0; for (const f of aquarium.T.fish) if (f.crawls) f.hunger = 0.3; 1`); await p.click(...await p.middle('#feed')); ok('feeding drops a wafer for them', await p.run(`aquarium.T.food.filter(f => f.kind === 'wafer').length`) === 1);
  let most = 0; for (let i = 0; i < 24; i++) { await p.run('aquarium.step(2.5); 1'); most = Math.max(most, await p.run(`aquarium.T.fish.filter(f => f.crawls && f.mode === 'eat').length`)); } ok('most of them gather round it', most >= came * 0.5, `${most} of ${came}`);
  ok('it gets eaten', await p.until(`(aquarium.step(3), !aquarium.T.food.some(f => f.kind === 'wafer' && f.left > 0.5))`, 9000));
  // choosing one
  await p.run('aquarium.step(20); 1'); const at = await spot(p, `f => f.on !== -2 && !f.going && f.mode === 'graze'`); await p.click(at[0], at[1]); await sleep(650);
  ok('a click chooses a shrimp', /shrimp/i.test(await text(p, '#card h2')), await text(p, '#card h2')); ok('with its sex, age and length', /^(Male|Female) · .* · \d\.\d cm$/.test(await text(p, '#card .sub')), await text(p, '#card .sub'));
  const doing = await text(p, '#card .stats b'); ok('and what it is doing', /sand|stone|wood|leaf|plant|walk|eggs|crumb|others|soft|shell/i.test(doing), doing); ok('the portrait is drawn', await p.run(`(() => { const c = document.querySelector('#card .portrait'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; })()`) > 1500);
  // a tap on the glass beside one. (Clicking the animal itself chooses it.)
  await p.run(`for (const f of aquarium.T.fish) if (f.crawls) f.calm = 0; 1`); const near = await spot(p, `f => f.on !== -2 && f.z < 20 && f.mode === 'graze'`) || await spot(p, `f => f.on !== -2`);
  const was = await p.run(`(() => { const f = aquarium.T.fish.find(f => f.id === ${near[2]}); window.B = [f.x, f.y, f.z]; const v = aquarium.scene.v; aquarium.tap(v.unX(v.X(f.x, f.z), 0) + 3, Math.max(6, f.y)); return f.mode; })()`);
  ok('a tap startles it', was === 'dart', was); await p.run('aquarium.step(0.5); 1'); ok('it shoots away', await p.run(`(() => { const f = aquarium.T.fish.find(f => f.id === ${near[2]}); return Math.hypot(f.x - B[0], f.y - B[1], f.z - B[2]); })()`) > 2);
  ok('and settles again', await p.until(`(aquarium.step(1), aquarium.T.fish.find(f => f.id === ${near[2]}).on !== -2)`, 6000));
  // a new shell, and what comes of it
  const mom = await p.run(`(() => { const T = aquarium.T; T.shells.length = 0; for (const f of T.fish) if (f.crawls) { f.gravid = -1; f.moult = 3; f.saddle = 0; if (f.mode === 'eat' || f.mode === 'shed') f.mode = 'graze'; } T.said = {}; const f = T.fish.find(f => f.crawls && !f.male && f.on !== -2); f.saddle = 1; f.moult = 0; f.mode = 'graze'; f.hide = 0; return f.id; })()`);
  ok('one sheds its shell', await p.until(`(aquarium.step(0.5), aquarium.T.shells.length > 0)`, 9000)); ok('the males go looking for her', await p.run(`aquarium.T.fish.filter(f => f.mode === 'seek').length`) >= 2); ok('the diary says why', /every male is out/.test(await p.run(`aquarium.T.log.map(e => e.text).join()`)));
  ok('she is found, and carries eggs', await p.until(`(aquarium.step(1), aquarium.T.fish.find(f => f.id === ${mom}).gravid >= 0)`, 15000)); await sleep(700); await p.run(`aquarium.select(${mom}); 1`); await sleep(100); ok('the card counts them', /\d+eggs with her/.test(await text(p, '#card .stats')), await text(p, '#card .stats'));
  await p.run(`window.Btn = document.querySelector('[data-act=kind]'); Btn.focus(); (f => { f.gravid = -1; f.saddle = 0.2; })(aquarium.T.fish.find(f => f.id === ${mom})); 1`); ok('a card follows what happens', await p.until(`!/eggs with her/.test(document.querySelector('#card .stats').textContent)`, 2500)); await p.run(`(f => { f.gravid = 1; f.clutch = 19; })(aquarium.T.fish.find(f => f.id === ${mom})); 1`); ok('both ways', await p.until(`/19eggs with her/.test(document.querySelector('#card .stats').textContent)`, 2500)); ok('and keeps its buttons', await p.run(`document.querySelector('[data-act=kind]') === Btn && document.activeElement === Btn`));
  const before = await count(p); await p.run(`(() => { const f = aquarium.T.fish.find(f => f.id === ${mom}); f.gravid = 2.999; f.mode = 'graze'; aquarium.step(2); })(); 1`); const after = await count(p); ok('in the end they let go', after > before && after - before < 10, `${before} to ${after}`); ok('tiny ones', await p.run(`Math.max(...aquarium.T.fish.filter(f => f.crawls && f.age < 0.1).map(f => f.len))`) < 1.1);
  // all of them to a new home
  await p.run(`aquarium.showKind(aquarium.T.sp.findIndex(s => s.F.crawls)); 1`); await p.click(...await p.middle('[data-act=rehome]')); await sleep(120); ok('it asks first', /^Really rehome all/.test(await text(p, '[data-act=rehome]')) && await count(p) > 0); await p.click(...await p.middle('[data-act=rehome]')); await sleep(200); ok('then they and their shells are gone', await count(p) === 0 && await p.run('aquarium.T.shells.length') === 0);
  ok('no errors with shrimp', !p.errors.length, p.errors); await p.close();
}), part('keep', async () => {
  const p = await b.page(PAGE, { w: 1500, h: 950, theme: 'dark' }); await sleep(500);
  // a tank of one's own, undone and kept
  await p.run(`aquarium.newTank('fern', 'planted'); aquarium.step(30); 1`); const had = await count(p); ok('a new tank can come with shrimp', had >= 4, had);
  await p.run(`document.getElementById('seedword').value = 'pebble'; document.getElementById('newbiotope').value = 'stream'; 1`); await p.click(...await p.middle('#newtank button')); await sleep(300); ok('a word makes another', await p.run('aquarium.T.seed') === 'pebble' && await p.run('aquarium.T.biotope') === 'stream');
  await p.click(...await p.middle('#toast button')); await sleep(300); ok('undo brings the first one back, shrimp and all', await p.run('aquarium.T.seed') === 'fern' && await count(p) === had, `${await count(p)} of ${had}`);
  await p.run(`(() => { const f = aquarium.T.fish.find(f => f.crawls && !f.male); f.gravid = 1; f.clutch = 21; f.saddle = 0; })(); aquarium.step(6); 1`);
  const list = `JSON.stringify(aquarium.T.fish.filter(f => f.crawls).map(f => [f.id, f.male, f.clutch, f.gravid >= 0, Math.round(f.saddle * 10)]))`, places = `aquarium.T.fish.filter(f => f.crawls && f.on !== -2).map(f => [f.id, f.x, f.y])`; const a = await p.run(list), A = await p.run(places); await p.run('aquarium.save(); 1'); await p.go(PAGE); await p.until('window.aquarium && aquarium.T');
  ok('after a reload everyone is there, eggs too', await p.run(list) === a, a + ' / ' + await p.run(list)); const B = new Map((await p.run(`aquarium.T.fish.filter(f => f.crawls).map(f => [f.id, f.x, f.y, f.on])`)).map(q => [q[0], q])); const near = A.filter(q => { const w = B.get(q[0]); return w && Math.hypot(w[1] - q[1], w[2] - q[2]) < 3; }).length; ok('and nearly all where they were', near >= A.length * 0.8, `${near} of ${A.length}`);
  // away for a while
  await p.run(`(() => { aquarium.save(); for (const k of Object.keys(localStorage)) if (/aquarium:tank/.test(k)) { const o = JSON.parse(localStorage[k]); o.savedAt -= 600e3; localStorage[k] = JSON.stringify(o); } })(); 1`); const raw = await p.run(`Object.keys(localStorage).find(k => /aquarium:tank/.test(k))`); ok('it is saved under its usual name', !!raw);
  // windows of all sizes
  for (const [w, h] of [[1000, 700], [700, 900], [400, 800], [1920, 950], [1500, 950]]) { await p.size(w, h); await sleep(350); await p.run('aquarium.step(3); 1'); ok(`everyone in the tank at ${w} by ${h}`, await p.run(`(() => { const T = aquarium.T; return T.fish.filter(f => f.crawls).every(f => f.x > 0 && f.x < T.W && f.z > 0 && f.z < T.Dz && f.y > Tank.floorY(T, f.x, f.z) - 1 && f.y < T.H && isFinite(f.tilt)); })()`)); ok(`nothing wider than ${w}`, await p.run('document.documentElement.scrollWidth <= innerWidth')); }
  // night, and a tank full of them
  await p.click(...await p.middle('#lights')); await p.run('aquarium.step(25); 1'); await sleep(300); ok('they are out at night', await p.run(`aquarium.T.light < 0.2 && aquarium.T.fish.filter(f => f.crawls && f.going).length > 0`));
  await p.run(`aquarium.T.lt = Math.floor(aquarium.T.lt) + 1.1; while (Crawl.crowd(aquarium.T) < Crawl.most(aquarium.T) - 3) Life.addSpecies(aquarium.T, 'shrimp'); aquarium.step(30); 1`); const many = await count(p);
  const cost = await p.run(`(() => { const T = aquarium.T, s = aquarium.scene, all = T.fish, c = document.createElement('canvas'); c.width = 1100; c.height = 740; const g = c.getContext('2d'), v = s.v, draw = () => { const t0 = performance.now(); for (let k = 0; k < 40; k++) for (const f of all) if (f.crawls) Shrimp.draw(g, T.sp[f.s], Object.assign(Crawl.pose(T, f), { x: v.X(f.x, f.z), y: v.Y(f.y, f.z), len: f.len * v.f(f.z) * v.px, tint: { w: [40, 90, 80], f: 0.2, l: 0.9 } })); g.getImageData(0, 0, 1, 1); return (performance.now() - t0) / 40; }; draw(); return draw(); })()`); ok('drawing them all is quick', cost < 30, cost.toFixed(1) + ' ms'); console.log(`  ${many} shrimp take ${cost.toFixed(1)} ms a frame to draw without a graphics card`);
  ok('the button says when it is enough', await p.until(`document.getElementById('add-shrimp').disabled`, 2500));
  ok('no errors keeping them', !p.errors.length, p.errors); await p.close();
}), part('phone', async () => {
  const p = await b.page(PAGE, { w: 375, h: 812, touch: true, reduced: true }); await sleep(500); await p.run(`aquarium.newTank('fern', 'planted'); aquarium.step(20); 1`); await sleep(300);
  let got = false; for (let i = 0; i < 4 && !got; i++) { const at = await spot(p, `f => f.on !== -2 && !f.going && v.X(f.x, f.z) > 200`) || await spot(p, `f => f.on !== -2`); await p.finger([[at[0], at[1]]]); await sleep(600); got = /shrimp/i.test(await text(p, '#card h2')); if (!got) await p.run('aquarium.select(0); aquarium.step(8); 1'); } ok('a finger chooses one', got);
  await p.run(`aquarium.T.onNote('Something happened down by the sand, and this message lies across all of it.'); 1`); const q = await p.run(`(() => { const r = document.getElementById('toast').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.id; })()`); ok('a message does not stand in the way', q === 'tank', q);
  ok('nothing wider than the phone', await p.run('document.documentElement.scrollWidth <= innerWidth')); ok('both buttons can be pressed', await p.run(`['add', 'add-shrimp'].every(i => { const r = document.getElementById(i).getBoundingClientRect(); return r.height >= 36 && r.right <= innerWidth; })`));
  ok('no errors on a phone', !p.errors.length, p.errors); await p.close();
})]);
console.log(`${n} things checked in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${bad.length ? bad.length + ' not right' : 'all fine'}`); await b.close(); Deno.exit(bad.length ? 1 : 0);
