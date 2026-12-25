// Plays and watches Lanterns the way a visitor would, in a private browser: deno run -A tools/lanterns_use.js [play watch sizes]
// (under a minute; tools/lanterns_check.js and lanterns_ladder.js look at the game itself)
import { open, sleep } from './look.js';
const want = Deno.args.length ? Deno.args : ['play', 'watch', 'sizes'], t0 = Date.now();
let good = 0; const bad = [];
const ok = (yes, what) => { if (yes) good++; else { bad.push(what); console.log('BAD', what); } };
const keep = o => Object.entries(o).map(([k, v]) => `if (!localStorage.getItem('corner:${k}')) localStorage.setItem('corner:${k}', ${JSON.stringify(JSON.stringify(v))});`).join('');
const b = await open();
async function table(prefs = {}, o = {}, more = {}) {
  const p = await b.page(null, { w: 1366, h: 768, ...o, before: keep({ 'lanterns:prefs': prefs, ...more }) });
  await p.go('exhibits/lanterns/index.html'); ok(await p.until('window.lanterns && lanterns.game'), 'the garden opens'); await sleep(150);
  const store = k => p.run(`JSON.parse(localStorage.getItem('corner:lanterns:${k}'))`);
  return Object.assign(p, {
    store, press: q => p.run(`document.querySelector('${q}').click(); 1`), text: q => p.run(`document.querySelector('${q}').innerText.replace(/\\s+/g, ' ').trim()`),
    choose: (q, v) => p.run(`(() => { const s = document.querySelector('${q}'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })(); 1`),
    square: i => p.run(`(() => { const r = document.querySelector('#board').getBoundingClientRect(), m = Math.round(Math.min(r.width, r.height) * .03), cs = (Math.min(r.width, r.height) - 2 * m) / 7; return [r.left + (r.width - 7 * cs) / 2 + (${i} % 7 + .5) * cs, r.top + (r.height - 7 * cs) / 2 + ((${i} / 7 | 0) + .5) * cs]; })()`),
    moves: () => p.run('lanterns.game.moves.length'),
  });
}
const legal = `(() => { const s = lanterns.game.s, a = []; for (let i = 0; i < s.N; i++) if (Lanterns.canPlace(s, s.toMove, i)) a.push(i); return a; })()`;
const mine = 'lanterns.game.s.over || lanterns.game.s.toMove === lanterns.game.human && !lanterns.thinking';

const jobs = {
  async play() {
    const p = await table({ level: 'gentle' });
    ok(await p.run(`document.querySelectorAll('#level option').length`) === 5, 'five to choose from'); ok(/^Gentle, second$/.test(await p.text('#who-them .name')), 'the card says who you play: ' + await p.text('#who-them .name'));
    // a whole game with the mouse, any allowed square
    const first = await p.square(17); await p.move(...first); await sleep(60); ok((await p.text('#tip')).length > 5, 'pointing says what a lantern would do');
    let n = 0;
    while (!await p.run('lanterns.game.s.over') && n++ < 30) {
      const a = await p.run(legal), was = await p.moves(); await p.click(...await p.square(a[(n * 7) % a.length]));
      if (n === 1) ok(await p.moves() === was + 1, 'a click hangs a lantern');
      if (!await p.until(mine, 4000)) { ok(false, `Gentle answers move ${n}`); break; }
      if (n === 3) { await p.press('#undo'); await sleep(80); ok(await p.moves() === 4, 'take back takes back both moves: ' + await p.moves()); await p.press('#hint'); ok(await p.until(`/The hint:/.test(document.querySelector('#status').textContent)`, 5000), 'a hint comes'); await p.press('#k1'); }
    }
    ok(await p.run('lanterns.game.s.over') && /You win|They win/.test(await p.text('#banner')), 'the game ends: ' + await p.text('#banner')); const rec = await p.store('record'); ok(rec.gentle && rec.gentle[0] + rec.gentle[1] === 1, 'and goes on the record once');
    await p.press('#again'); await sleep(120); ok(await p.moves() === 0 && await p.run(`document.querySelector('#banner').hidden`), 'play again starts over');
    for (const who of ['copycat', 'moth', 'thoughtful', 'fierce']) { await p.choose('#level', who); const a = await p.run(legal), was = await p.moves(); await p.click(...await p.square(a[3])); await sleep(200); const say = await p.text('#status'); ok(say.toLowerCase().startsWith(who), `${who} is named while it thinks: ${say.slice(0, 60)}`); ok(await p.until(`${mine} && lanterns.game.moves.length > ${was} + 1`, 6000), `${who} answers`); }
    await p.run(`document.querySelector('#board').focus(); 1`); await p.key('ArrowRight'); const was = await p.moves(); for (let i = 0; i < 12 && await p.moves() === was; i++) { await p.key('Enter'); if (await p.moves() === was) await p.key(i % 3 === 2 ? 'ArrowDown' : 'ArrowRight'); } ok(await p.moves() > was, 'the arrow keys and Enter hang one too');
    await p.until(mine, 6000); await p.choose('#side', '2'); ok(await p.until('lanterns.game.human === 2 && lanterns.game.moves.length === 1', 6000), 'going second, they start'); ok(!p.errors.length, 'play: ' + p.errors); await p.close();
  },
  async watch() {
    const p = await table({ level: 'thoughtful', pair: ['thoughtful', 'moth'], pace: 'quick' }), W = js => p.run(`(() => { const w = lanterns.watch, g = w.game; return ${js}; })()`);
    await p.click(...await p.square((await p.run(legal))[5])); await p.until(mine, 5000); const own = await p.store('game'); ok(own.moves.length === 2, 'a game of your own is under way');
    await p.press('#w-learn'); await sleep(100); ok(await p.run('lanterns.watch.on') && await p.run(`document.querySelector('#side').value`) === 'watch' && !await p.run(`document.querySelector('.tape').hidden`), 'the button in the rules shows two computers playing');
    ok(await p.until('lanterns.watch.at >= 5', 15000), 'they play'); await p.key(' '); await sleep(300); const a0 = await W('w.at'); await sleep(900); ok(await W('w.at') === a0 && /Paused/.test(await p.text('#status')), 'space holds it');
    await p.key('ArrowLeft'); await sleep(60); ok(await W('w.at') === a0 - 1, 'left goes back one'); await p.key('ArrowRight'); await sleep(150); ok(await W('w.at') === a0 && await W('g.moves.length') === a0, 'right goes on again, the same move'); await p.key('ArrowRight'); ok(await p.until(`lanterns.watch.at === ${a0 + 1} && !lanterns.watch.playing`, 5000), 'right at the end lets them think of one more'); await sleep(500); ok(await W('w.at') === a0 + 1, 'and only one');
    await p.press('#w-play'); ok(await p.until(`!document.querySelector('#banner').hidden`, 30000), 'they play to the end');
    const e = await W('({ n: g.moves.length, odds: g.odds.length, last: g.odds[g.odds.length - 1], w: Lanterns.winner(lanterns.game.s), c: Lanterns.count(lanterns.game.s), turn: g.turn, odd: g.odds.every(v => v >= 0 && v <= 1) })');
    ok(e.odds === e.n + 1 && e.odd && e.last === (e.w === 1 ? 1 : 0), 'the chart has a chance for every move, and ends where the game did: ' + JSON.stringify(e)); ok((await p.text('#banner')).startsWith((e.w === 1 ? 'Thoughtful' : 'Moth') + ' wins ' + e.c[e.w]), 'the winner is named: ' + await p.text('#banner'));
    const t = (await p.store('watched'))['thoughtful moth']; ok(t[0] + t[1] === 1 && /^So far: Thoughtful \d, Moth \d\.$/.test(await p.text('#record')), 'and counted once: ' + await p.text('#record'));
    if (e.turn) { ok(new RegExp(`Move ${e.turn.k} mattered most`).test(await p.text('#status')), 'the move that mattered is told: ' + await p.text('#status')); await p.press('#w-turn'); ok(await p.until(`lanterns.watch.at === ${e.turn.k}`, 3000), 'and shown'); }
    const all = await W('g.moves.join()'), box = await p.run(`(() => { const r = document.querySelector('#odds').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`); await p.click(box[0] + box[2] * (1 + 283 * 6 / 24) / 320, box[1] + box[3] * .5); await sleep(80); ok(await W('w.at') === 6 && await p.run('lanterns.game.moves.length') === 6 && await p.run(`document.querySelector('#banner').hidden`), 'a click on the chart goes to that move: ' + await W('w.at'));
    await p.move(box[0] + box[2] * .8, box[1] + 30); await sleep(60); ok(/^move (1\d|2\d): /.test(await p.text('#odds-say')), 'pointing at it reads out a move: ' + await p.text('#odds-say')); await p.move(5, 5);
    await p.key('End'); await sleep(80); await p.press('#w-play'); await sleep(200); ok(await W('w.playing') && await W('w.at') < 4, 'from the end it plays the same game again'); await sleep(900); ok(await W('g.moves.join()') === all, 'move for move'); ok((await p.store('watched'))['thoughtful moth'].join() === t.join(), 'without counting it twice');
    // reloading, then sitting down
    await p.key('Home'); await p.key('ArrowRight'); await sleep(200); await p.go('exhibits/lanterns/index.html'); await p.until('window.lanterns && lanterns.watch.on'); ok(await W('g.moves.join()') === all && await W('w.at') < 6, 'it is all still there after a reload, at move ' + await W('w.at'));
    await p.key(' '); await sleep(60); await W('w.go(8)'); await p.press('#w-take'); await sleep(120); ok(await p.run(`!lanterns.watch.on && lanterns.game.moves.join() === '${all.split(',').slice(0, 8).join()}' && lanterns.game.free`), 'you can sit down in the middle'); const lv = await p.run(`document.querySelector('#level').value`), hu = await p.run('lanterns.game.human'); ok(lv === (hu === 1 ? 'moth' : 'thoughtful'), `against whoever is left: ${lv}`); const rec = JSON.stringify(await p.store('record'));
    let n = 0; while (!await p.run('lanterns.game.s.over') && n++ < 20) { const a = await p.run(legal); await p.run(`lanterns.play(${a[n % a.length]} * 2); 1`); if (!await p.until(mine, 5000)) break; } ok(await p.run('lanterns.game.s.over') && JSON.stringify(await p.store('record')) === rec, 'and such a game stays off the record');
    ok(!p.errors.length, 'watch: ' + p.errors); await p.close();
    // your own game waits for you; other players; twins
    const q = await table({ watch: true, pair: ['gentle', 'gentle'], pace: 'quick', side: 1 }, { reduced: true }, { 'lanterns:game': own }); ok(await q.until('lanterns.watch.at >= 4', 9000), 'opens where you left, watching'); ok(/^Move \d+\. (Orange|Blue) Gentle hung/.test(await q.text('#status')), 'twins are told apart: ' + await q.text('#status'));
    await q.choose('#pick-2', 'copycat'); await sleep(100); ok(await q.run(`lanterns.watch.at < 2 && lanterns.watch.game.who.join() === '0,gentle,copycat'`), 'another player can sit down'); await q.press('#newgarden'); await sleep(80); ok(await q.run('lanterns.watch.on && lanterns.watch.at < 2'), 'in a new garden');
    await q.choose('#side', '1'); await sleep(150); ok(await q.run(`!lanterns.watch.on && lanterns.game.moves.join() === '${own.moves.join()}' && lanterns.game.seed === '${own.seed}'`), 'your own game was waiting'); ok(!q.errors.length, 'twins: ' + q.errors); await q.close();
  },
  async sizes() {
    for (const watch of [false, true]) {
      const p = await table({ watch, pair: ['thoughtful', 'moth'], pace: 'quick' });
      if (watch) { await p.until('lanterns.watch.at >= 4', 9000); await p.key(' '); }
      for (const [w, h] of [[1920, 950], [1366, 768], [1024, 700], [861, 800], [768, 1024], [560, 800], [400, 860], [375, 812], [320, 640]]) {
        await p.size(w, h); await sleep(130); const r = await p.run(`(() => { const d = document.documentElement, box = q => document.querySelector(q).getBoundingClientRect(), v = [...document.querySelectorAll('button, select, input, #odds')].filter(e => e.offsetParent), out = v.filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map(e => e.id); const hit = []; for (const a of v) for (const c of v) if (a !== c && !a.contains(c) && !c.contains(a)) { const p = a.getBoundingClientRect(), q = c.getBoundingClientRect(); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) hit.push(a.id + '/' + c.id); } return { wide: d.scrollWidth - innerWidth, out, hit, board: box('#board').width, tape: box('.tape').bottom, foot: box('#board').bottom }; })()`);
        ok(r.wide <= 0 && !r.out.length && !r.hit.length && r.board > Math.min(w, h) * .55, `${watch ? 'watching' : 'playing'} at ${w}x${h}: ${JSON.stringify(r)}`); if (watch && h >= 700) ok(r.tape < h && (w > 860 || r.tape > r.foot), `the controls are in sight at ${w}x${h} (${Math.round(r.tape)})`);
      }
      ok(!p.errors.length, 'sizes: ' + p.errors); await p.close();
    }
  },
};
await Promise.all(want.map(k => jobs[k]().catch(e => ok(false, `${k} broke off: ${e.stack || e}`))));
await b.close(); console.log(`${good + bad.length} things checked in ${Math.round((Date.now() - t0) / 1000)} s: ${bad.length ? bad.length + ' wrong' : 'all fine'}`); Deno.exit(bad.length ? 1 : 0);
