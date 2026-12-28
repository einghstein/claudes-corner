// Plays the games in the box the way a visitor would, in a private browser: deno run -A tools/games_use.js [frogs …]
// (tools/games_check.js looks at the puzzles themselves)
import { open, sleep } from './look.js';
const t0 = Date.now(); let good = 0; const bad = [];
const ok = (yes, what) => { if (yes) good++; else { bad.push(what); console.log('BAD', what); } };
const b = await open();
async function box(o = {}, kept = {}) {
  const before = Object.entries(kept).map(([k, v]) => `if (!localStorage.getItem('corner:${k}')) localStorage.setItem('corner:${k}', ${JSON.stringify(JSON.stringify(v))});`).join('');
  const p = await b.page(null, { w: 1366, h: 800, ...o, before }); await p.go('exhibits/games/index.html'); ok(await p.until('window.games && document.querySelector(".slot")'), 'the box opens');
  return Object.assign(p, {
    text: q => p.run(`(document.querySelector('${q}') || { innerText: '' }).innerText.replace(/\\s+/g, ' ').trim()`), press: q => p.run(`document.querySelector('${q}').click(); 1`), store: id => p.run(`JSON.parse(localStorage.getItem('corner:games:${id}'))`),
    // a real press on something in the page, and where a spot of the table is on the screen
    tap: async q => { await p.run(`document.querySelector('${q}').scrollIntoView({ block: 'nearest' }); 1`); await p.click(...await p.middle(q)); await sleep(60); }, spot: async (x, y) => { const r = await p.run(`(() => { const r = document.querySelector('#table').getBoundingClientRect(); return [r.left, r.top]; })()`); return [r[0] + x, r[1] + y]; },
    take: async name => { await p.run(`[...document.querySelectorAll('.slot')].find(s => s.innerText.includes('${name}')).scrollIntoView({ block: 'nearest' }); 1`); await p.click(...await p.run(`(() => { const r = [...document.querySelectorAll('.slot')].find(s => s.innerText.includes('${name}')).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`)); ok(await p.until('games.run && !document.querySelector("#play").hidden'), name + ' comes out of the box'); await sleep(120); },
    level: async id => { await p.tap(`[data-level="${id}"]`); await sleep(80); }, done: async what => { ok(!p.errors.length, `${what}: ${p.errors}`); await p.close(); },
  });
}
const jobs = {
  async frogs() {
    const p = await box(), at = async i => p.spot(...await p.run(`games.run.at[${i}]`)), find = js => p.run(`(() => { const r = games.run, q = r.p, st = r.st; for (let i = 0; i < q.n; i++) if (${js}) return i; return -1; })()`), count = s => p.run(`games.run.st.reduce((a, x) => a + (x === ${s} ? 1 : 0), 0)`);
    ok(/Frogs/.test(await p.text('#case')), 'the case names it'); await p.take('Frogs'); ok(/6 frogs to find/.test(await p.text('#count')), 'a puddle has six frogs: ' + await p.text('#count')); ok(await count(2) >= 4, 'the first pads are up');
    // a safe pad with the left button, a frog's pad with the right one
    const safe = await find('!st[i] && !q.frog[i] && q.num[i]'), was = await count(2); await p.click(...await at(safe)); await sleep(80); ok(await count(2) > was, 'a press lifts a pad'); ok(/[1-9]|0:0\d/.test(await p.text('#clock')), 'the clock runs');
    const f = await find('!st[i] && q.frog[i]'); await p.right(...await at(f)); await sleep(60); ok(await p.run(`games.run.st[${f}]`) === 1 && /5 frogs/.test(await p.text('#count')), 'the right button marks a frog'); await p.right(...await at(f)); await sleep(60); ok(await p.run(`games.run.st[${f}]`) === 0, 'and takes the mark off again');
    await p.tap('[data-do=mark]'); await p.click(...await at(f)); await sleep(60); ok(await p.run(`games.run.st[${f}]`) === 1, 'so does a press with Mark on'); await p.click(...await at(await find('!st[i] && !q.frog[i]'))); await sleep(50); ok(/4 frogs/.test(await p.text('#count')), 'a wrong mark counts too');
    // a hint finds the wrong mark, or something that follows
    await p.key('h'); await sleep(60); ok((await p.text('#status')).length > 25 && await p.run('!!games.run.hint'), 'a hint says why: ' + await p.text('#status')); const wrong = await find('st[i] === 1 && !q.frog[i]'); await p.click(...await at(wrong)); await sleep(50); ok(await p.run(`games.run.st[${wrong}]`) === 0, 'the wrong mark is off'); await p.tap('[data-do=open]');
    // all the frogs of a number marked: a press on it lifts the rest
    const num = await p.run(`(() => { const r = games.run, q = r.p; for (let i = 0; i < q.n; i++) if (r.st[i] === 2 && q.num[i]) { const f = q.nb[i].filter(j => q.frog[j]), rest = q.nb[i].filter(j => !q.frog[j] && !r.st[j]); if (rest.length) { for (const j of f) if (!r.st[j]) r.mark(j); return i; } } return -1; })()`);
    if (num >= 0) { const o = await count(2); await p.click(...await at(num)); await sleep(80); ok(await count(2) > o, 'a press on a full number lifts the rest'); }
    // wake one
    await p.run(`games.fresh('small', 'reeds'); 1`); await sleep(80); const g = await find('!st[i] && q.frog[i]'); await p.click(...await at(g)); await sleep(80); ok(await p.run(`games.run.st[${g}]`) === 3 && /Splash/.test(await p.text('#status')) && /5 frogs/.test(await p.text('#count')), 'a frog wakes: ' + await p.text('#status'));
    // leave in the middle, come back
    const left = await p.run(`games.run.save().st`); await p.key('Escape'); await sleep(80); ok(await p.run('!games.run') && /one begun/.test(await p.text('#case')), 'Escape puts it back: ' + await p.text('.slot .rec')); await p.go('exhibits/games/index.html'); await p.until('window.games'); await p.take('Frogs'); ok(await p.run(`games.run.save().st`) === left, 'and it is as it was left');
    // finish it by the keys and by thinking
    await p.run(`games.fresh('small', 'heron'); document.querySelector('#table').focus(); 1`); await p.key('ArrowRight'); await p.key('ArrowRight'); await sleep(60);
    for (let n = 0; n < 60 && !await p.run('games.run.over'); n++) { const i = await p.run(`(() => { const r = games.run, k = Uint8Array.from(r.st, s => s === 2 ? 1 : s === 1 || s === 3 ? 2 : 0), d = Pond.deduce(r.p, k); if (!d) return -1; for (const j of d.frogs) r.mark(j); return d.safe.length ? d.safe[0] : -2; })()`); if (i === -1) break; if (i >= 0) await p.click(...await at(i)); await sleep(20); }
    ok(await p.run('games.run.over') && /Nobody woke up/.test(await p.text('#banner')), 'it can be finished by thinking: ' + await p.text('#banner')); const k = await p.store('frogs'); ok(k.done.small === 1 && k.best.small >= 0, 'and goes into the book: ' + JSON.stringify(k.done) + JSON.stringify(k.best));
    await p.press('#banner [data-act=again]'); await sleep(80); ok(await p.run('!games.run.over && document.querySelector("#banner").hidden'), 'another one follows'); await p.tap('#today'); await sleep(80); ok(/This is the one for \d{4}-\d\d-\d\d/.test(await p.text('#which')) && await p.run('games.run.p.size') === 'pond', 'there is one for today: ' + await p.text('#which'));
    await p.tap('#word'); await p.type('Willow'); await p.key('Enter'); await sleep(100); ok(/“willow”/.test(await p.text('#which')), 'a word makes one: ' + await p.text('#which')); await p.level('lake'); ok(/23 frogs/.test(await p.text('#count')), 'a lake is bigger'); await p.tap('#home'); ok(/1 solved/.test(await p.text('#case')), 'the case keeps count: ' + await p.text('.slot .rec')); await p.done('frogs');
    // with a finger: a long press marks
    const q = await box({ w: 390, h: 800, touch: true }); await q.run(`games.take('frogs'); 1`); await sleep(150); const z = await q.run(`(() => { const r = games.run; for (let i = 0; i < r.p.n; i++) if (!r.st[i] && r.p.frog[i]) return [i, ...r.at[i]]; })()`), s = await q.spot(z[1], z[2]); await q.touches('touchStart', [[...s, 1]]); await sleep(520); await q.touches('touchEnd', []); await sleep(60); ok(await q.run(`games.run.st[${z[0]}]`) === 1, 'holding a finger on a pad marks it');
    const y = await q.run(`(() => { const r = games.run; for (let i = 0; i < r.p.n; i++) if (!r.st[i] && !r.p.frog[i]) return [i, ...r.at[i]]; })()`), t = await q.spot(y[1], y[2]); await q.finger([t]); await sleep(80); ok(await q.run(`games.run.st[${y[0]}]`) === 2, 'a tap lifts one'); ok(await q.run('document.documentElement.scrollWidth <= innerWidth'), 'nothing sticks out on a phone'); await q.done('frogs on a phone');
  },
};
const want = Deno.args.length ? Deno.args : Object.keys(jobs);
for (const w of want) { const t = Date.now(), n = good; try { await jobs[w](); } catch (e) { bad.push(w + ': ' + e.message); console.log('BAD', w, e.message); } console.log(`${w}: ${good - n} fine, ${((Date.now() - t) / 1000).toFixed(0)} s`); }
await b.close(); console.log(bad.length ? `${bad.length} bad` : 'all fine', `${((Date.now() - t0) / 1000).toFixed(0)} s`); Deno.exit(bad.length ? 1 : 0);
