// Plays the games in the box the way a visitor would, in a private browser: deno run -A tools/games_use.js [frogs crokinole match twenties …]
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
// the crokinole board, with a steady cue and in a hurry
async function board(o = {}) {
  const p = await box({ h: 900, ...o }); return Object.assign(p, {
    quick: (n = 6) => p.run(`games.run.calm = true; games.run.pace = ${n}; 1`), phase: () => p.run('games.run.phase'), ready: (ms = 25000) => p.until('/aim|count|over/.test(games.run.phase)', ms), here: async q => p.spot(...await p.run(`games.run.where(${q ?? ''})`)), power: v => p.run(`9 + games.run.longest() * Math.pow((${v} - 20) / 130, 1 / 1.6)`),
    pull: async (l, side = 0, up = 1) => { const [x, y] = await p.here(); await p.drag([[x, y], [x + side / 2, y + up * l / 2], [x + side, y + up * l]], 16); await sleep(40); },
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
  async crokinole() {
    const p = await board(); await p.take('Crokinole'); await p.level('gentle'); await p.quick(); ok(await p.text('#count') === 'Rounds: you 0, box 0' && await p.run(`document.querySelector('#clock').hidden`), 'nobody has anything yet, and no clock runs'); ok(await p.run(`document.querySelectorAll('#levels button').length`) === 5, 'five ways to play');
    const a = await p.run('games.run.turn'); await p.click(...await p.here(0.7)); await sleep(50); ok(Math.abs(await p.run('games.run.turn') - 0.7) < 0.02 && a === 0, 'a press on the line moves the disc'); await p.pull(5); ok(await p.phase() === 'aim' && await p.run('games.run.left[0]') === 8, 'a tiny pull shoots nothing');
    { const [x, y] = await p.here(); await p.mouse('mouseMoved', x, y); await p.mouse('mousePressed', x, y); await p.mouse('mouseMoved', x, y + 60, true); await sleep(60); ok(await p.run('!!games.run.aim'), 'a pull takes aim'); await p.key('Escape'); await p.mouse('mouseReleased', x, y + 60); await sleep(40); ok(await p.phase() === 'aim' && await p.run('!games.run.aim && !!games.run'), 'Escape lets go of it'); }
    await p.run('games.run.pace = 1; 1'); await p.click(...await p.here(0)); await sleep(40); await p.pull(await p.power(41)); ok(await p.phase() === 'slide', 'a longer pull shoots'); await p.until('games.run.s.twenties[0] === 1', 5000); ok(await p.run('games.run.s.twenties[0]') === 1, 'straight down the middle is a twenty'); ok(await p.until('games.run.phase === "think"', 4000) && /A twenty!/.test(await p.text('#status')), 'which it says: ' + await p.text('#status')); await p.quick();
    ok(await p.ready() && await p.run('games.run.left.join()') === '7,7', 'the box has its turn, then it is yours again'); await p.pull(130, 40); ok(await p.ready(), 'and so on'); ok(/Your turn/.test(await p.text('#status')), 'it says whose turn it is: ' + await p.text('#status'));
    const lies = 'games.run.left.join() + games.run.s.n + [...games.run.s.x].map(v => v.toFixed(2)).join()', left = await p.run(lies); await p.key('Escape'); await sleep(100); ok(/one begun/.test(await p.text('#case')), 'it can be put away'); await p.go('exhibits/games/index.html'); await p.until('window.games'); await p.take('Crokinole'); ok(await p.run(lies) === left, 'and lies there as it was');
    // by the keys, and two people
    await p.level('two'); await p.quick(); ok(await p.text('#count') === 'Rounds: red 0, blue 0', 'two people: ' + await p.text('#count')); await p.run(`document.querySelector('#table').focus(); 1`); await p.key('ArrowUp'); for (let k = 0; k < 6; k++) await p.key('ArrowLeft'); ok(await p.run('!!games.run.aim'), 'the keys take aim'); await p.key('d'); ok(await p.run('games.run.turn') > 0, 'and move the disc'); await p.run('games.run.pace = 1; 1'); await p.key('Enter'); await sleep(80); ok(await p.phase() === 'slide', 'and shoot'); await p.ready(); ok(await p.run('games.run.side') === 1 && /Blue’s turn/.test(await p.text('#status')) && (await p.run('games.run.where()'))[1] < 300, 'then the other one has the turn: ' + await p.text('#status')); await p.pull(60, 0, -1); ok(await p.run('games.run.left[1]') === 7, 'and shoots from the top'); await p.ready();
    await p.done('crokinole');
  },
  async match() {
    const p = await board(); await p.take('Crokinole'); await p.run(`games.fresh('gentle', 'heron'); 1`); await p.quick();
    for (let k = 0; k < 9 && await p.phase() !== 'count'; k++) { if (!await p.ready()) break; if (await p.phase() === 'aim') await p.pull(45 + 9 * k, k * 7 - 20); } ok(await p.ready() && await p.phase() === 'count' && await p.run('games.run.left.join()') === '0,0', 'sixteen shots make a round'); const said = await p.text('#status'), sc = await p.run('games.run.score.join()'); ok(/You \d+, the box \d+: /.test(said) && /Three rounds win the match/.test(said), 'which is counted: ' + said);
    await p.tap('[data-do=next]'); await sleep(30); ok(await p.run('games.run.left[0]') === 8 && await p.run('games.run.score.join()') === sc, 'in the second round the box begins'); await p.ready(); ok(await p.run('games.run.left.join()') === '8,7', 'and then it is your turn');
    // near the end of a match, whoever gets there wins
    await p.run('games.run.score[0] = 2; games.run.score[1] = 2; 1'); for (let k = 0; k < 40 && await p.phase() !== 'over'; k++) { if (!await p.ready()) break; const f = await p.phase(); if (f === 'aim') { await p.click(...await p.here(0)); await p.pull(await p.power(41)); } else if (f === 'count') await p.key('Enter'); } await sleep(200);
    const b1 = await p.store('crokinole'), text = await p.text('#banner'); ok(/You win|The box wins/.test(text) && (b1.done?.gentle || 0) + (b1.lost?.gentle || 0) === 1, 'the match ends and goes into the book: ' + text); ok(/won 1, lost 0|won 0, lost 1/.test(await p.text('[data-level=gentle] i')), 'the panel says so: ' + await p.text('[data-level=gentle] i')); await p.press('#banner [data-act=again]'); await sleep(60); ok(await p.text('#count') === 'Rounds: you 0, box 0', 'another match starts at nothing'); await p.done('match');
  },
  // twelve discs at the hole, with a finger on a phone
  async twenties() {
    const q = await board({ w: 390, h: 800, touch: true }); await q.run(`games.take('crokinole'); games.fresh('solo'); 1`); await q.quick(3); await sleep(200); ok(await q.run('document.documentElement.scrollWidth <= innerWidth'), 'nothing sticks out on a phone');
    for (let k = 0; k < 12; k++) { if (!await q.until('games.run.phase === "aim"', 9000)) break; const [x, y] = await q.here(), l = await q.power(k % 3 ? 41 : 70); await q.finger([[x, y], [x, y + l / 2], [x, y + l]], 20); await sleep(40); } await q.until('games.run.phase === "over"', 6000); await sleep(150);
    ok(/Eight twenties/.test(await q.text('#banner')) && (await q.store('crokinole')).twenties === 8, 'twelve discs, eight twenties: ' + await q.text('#banner')); await q.press('#banner [data-act=look]'); await q.press('#home'); await sleep(100); ok(/8 twenties of 12/.test(await q.text('#case')), 'and the case remembers: ' + await q.text('#case')); await q.done('twenties');
  },
};
const want = Deno.args.length ? Deno.args : Object.keys(jobs);
for (const w of want) { const t = Date.now(), n = good; try { await jobs[w](); } catch (e) { bad.push(w + ': ' + e.message); console.log('BAD', w, e.message); } console.log(`${w}: ${good - n} fine, ${((Date.now() - t) / 1000).toFixed(0)} s`); }
await b.close(); console.log(bad.length ? `${bad.length} bad` : 'all fine', `${((Date.now() - t0) / 1000).toFixed(0)} s`); Deno.exit(bad.length ? 1 : 0);
