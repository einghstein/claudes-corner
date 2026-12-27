// Uses the Paintings the way a visitor would, in a private browser: deno run -A tools/paintings_use.js [painters hand forger wall junk hands sizes finger room photo]
// (five minutes for everything in a row; the parts can run side by side)
import { open, sleep } from './look.js';
const want = Deno.args.length ? Deno.args : ['painters', 'hand', 'forger', 'wall', 'junk', 'hands', 'sizes', 'finger', 'room', 'photo'], t0 = Date.now();
let good = 0; const bad = [];
const ok = (yes, what) => { if (yes) good++; else { bad.push(what); console.log('BAD', what); } };
const b = await open(), PAGE = 'exhibits/paintings/index.html', $ = id => `document.getElementById('${id}')`;
const text = (p, id) => p.run(`${$(id)}.textContent`), press = async (p, id) => p.click(...await p.middle('#' + id));
// a fingerprint of every stroke in the plan, and one of the picture itself
const SUM = `(l => { let h = 0; const f = v => { h = (Math.imul(h ^ Math.round(v * 100), 16777619) + 1) | 0; }; for (const s of l) { for (const v of s.q) f(v); for (const v of s.col) f(v); f(s.R); f(s.seed * 1000); } return h + ':' + l.length; })`;
const sum = p => p.run(`${SUM}(paintings.st.plan.strokes)`);
const planned = p => p.until('paintings.st.plan && !paintings.st.job', 30000);
const done = async p => { await planned(p); await p.run('paintings.scrub(1)'); return p.until('paintings.st.n === paintings.st.plan.count && !paintings.st.old && paintings.st.done', 40000); };
async function page(o = {}, spec = { seed: 'q1', subject: 'coast', who: 'ostervane' }) {
  const p = await b.page(PAGE, { w: 1366, h: 900, ...o }); await p.until('window.paintings && paintings.st.scene', 20000);
  if (spec) { await p.run(`paintings.show(${JSON.stringify(spec)})`); await planned(p); } return p;
}
const box = p => p.run(`(() => { const r = ${$('easel')}.getBoundingClientRect(), b = paintings.st.box; return [r.left + b.x, r.top + b.y, b.w, b.h]; })()`);
// strokes at places all over the canvas; a shape gives the path from a point
const SHAPES = {
  upright: (x, y) => Array.from({ length: 12 }, (_, i) => [x + Math.sin(i / 4), y + i * 5]), curl: (x, y, s = 24) => Array.from({ length: 22 }, (_, i) => { const t = i * 0.37; return [x + Math.cos(t) * s * (1 - t / 13) + t * 3, y + Math.sin(t) * s * (1 - t / 13)]; }),
  scrub: (x, y) => Array.from({ length: 25 }, (_, i) => { const k = Math.floor(i / 6), t = (i % 6) / 6; return [x + (k % 2 ? 1 - t : t) * 60, y + (k + t) * 9]; }), dot: (x, y) => [[x, y]],
};
async function strokes(p, shape, n, from = 0) { const [X, Y, W, H] = await box(p); for (let i = from; i < from + n; i++) { const path = SHAPES[shape](X + W * (0.1 + 0.19 * (i % 5)), Y + H * (0.1 + 0.2 * (Math.floor(i / 5) % 4))); if (path.length > 1) await p.flick(path, 5); else await p.click(...path[0]); } await sleep(150); }
const own = p => p.run('paintings.st.own ? paintings.st.own.gestures.length : -1');

const jobs = {
  async painters() {
    const p = await page({}, null); await planned(p); ok(await text(p, 'lb-who') === 'Kasimir Tolven (born 1887)' || / \(born \d{4}\)$/.test(await text(p, 'lb-who')), 'a painter on the label: ' + await text(p, 'lb-who'));
    ok(await p.until('paintings.st.playing && paintings.st.n > 20', 20000), 'it starts to paint');
    for (const who of ['wynjorsen', 'ostervane', 'fennard', 'tolven', 'quinmar', 'belmorsen', 'dalvenna']) {
      await p.run(`${$('who')}.value = '${who}'; ${$('who')}.dispatchEvent(new Event('change'))`); await sleep(60); ok(await done(p), who + ' finishes'); ok(await p.run(`${$('lb-count')}.textContent`) === await p.run(`paintings.st.plan.count.toLocaleString('en') + ' strokes'`), who + ' is counted'); ok(await p.run(`${$('whose')}.hidden`), 'nothing of yours in it');
    }
    const last = await p.run('paintings.st.scene.title'); await press(p, 'next'); await planned(p); ok(await p.run('paintings.st.scene.title') !== last, 'another picture'); ok(await p.run('paintings.st.who') === 'dalvenna', 'by the painter chosen');
    await press(p, 'view'); ok(await p.until('paintings.st.view === 1', 5000), 'see the view'); await press(p, 'view'); ok(await p.until('paintings.st.view === 0', 5000), 'and the picture again');
    await done(p); await press(p, 'rake'); ok(await p.until('paintings.st.dark === 1 && paintings.st.ra === 1', 12000), 'the lamp'); await p.key('Escape'); ok(await p.until('paintings.st.dark === 0', 6000), 'Escape puts the lights on');
    const n = await p.run('paintings.st.n'); for (let i = 0; i < 8; i++) await p.key('ArrowLeft'); await sleep(500); ok(await p.run('paintings.st.n') < n, 'the arrows go back'); ok(await p.run(`${$('forge')}.disabled && ${$('handbar')}.hidden`), 'no brushes until you ask');
    ok(await p.run(`${$('who')}.lastChild.value === 'forger' && ${$('who')}.lastChild.disabled`), 'the forger is not to be had yet'); ok(!p.errors.length, 'painters: ' + p.errors); await p.close();
  },
  async hand() {
    const p = await page(), first = await sum(p); await press(p, 'hand'); await sleep(200); ok(await own(p) === 0 && !await p.run(`${$('handbar')}.hidden`), 'you have the brushes');
    ok(await p.run(`${$('hang')}.hidden`), 'nothing to hang yet'); ok(/^You, with Bram Ostervane's brushes$/.test(await text(p, 'lb-who')), 'the label says so'); ok(await text(p, 'forge') === 'The forger needs 8 more strokes' && await p.run(`${$('forge')}.disabled`), 'the forger waits');
    await strokes(p, 'upright', 7); ok(await own(p) === 7, `seven strokes (${await own(p)})`); ok(await text(p, 'forge') === 'The forger needs 1 more stroke', 'one more: ' + await text(p, 'forge')); ok(!await p.run(`${$('kept')}.hidden`), 'the card fills up'); ok(/over your shoulder/.test(await text(p, 'lb-how')), 'the forger looks on');
    await strokes(p, 'upright', 1, 7); ok(await text(p, 'forge') === 'Let the forger finish it' && !await p.run(`${$('forge')}.disabled`), 'eight are enough'); const said = await text(p, 'lb-how'); ok(/taking notes.*flat brush.*, and straight\. They stand upright/.test(said), 'the notes: ' + said);
    ok(/^\d+ strokes, [1-9]\d*% of the view caught$/.test(await text(p, 'likeness')), 'the likeness: ' + await text(p, 'likeness'));
    await p.key('z', 2); await sleep(100); ok(await own(p) === 7 && await p.run(`${$('forge')}.disabled`), 'undo takes one back, and the forger wants it again'); await press(p, 'undo'); await sleep(80); ok(await own(p) === 6, 'the button too');
    await p.key('1'); ok(await p.run('paintings.st.own.R === 17 || paintings.st.own.R > 10'), 'a broader brush'); await p.run(`${$('easel')}.focus()`); await p.key('ArrowLeft'); await p.key('ArrowUp'); await p.key(' '); await sleep(100); ok(await own(p) === 7 && await p.run('paintings.st.own.gestures[6].path.length === 2'), 'Space lays a stroke of its own');
    await p.key('Escape'); await sleep(200); ok(await own(p) === -1 && await sum(p) === first, 'Escape: the painter carries on with the same picture'); await press(p, 'hand'); await sleep(200); ok(await own(p) === 7, 'and your strokes are there when you come back');
    await press(p, 'finish'); await planned(p); ok(await p.run(`paintings.st.credit === 'both' && paintings.st.who === 'ostervane'`), 'the painter goes on from there'); ok(await text(p, 'lb-who') === 'You and Bram Ostervane', 'both names'); ok(await done(p), 'and finishes');
    const m = await p.run('paintings.st.start.gestures.flat().length'); ok(new RegExp(`strokes, ${m} of them yours$`).test(await text(p, 'lb-count')), 'the count: ' + await text(p, 'lb-count'));
    await press(p, 'whose'); ok(await p.until('paintings.st.ma === 1', 15000), 'which are mine?'); ok(/^\d+(\.\d)?% of what you can see is yours$/.test(await text(p, 'hint')), 'so many: ' + await text(p, 'hint')); const at = await p.run('paintings.st.mask.share'); ok(at > 0.02 && at < 0.4, `a fair share (${at})`);
    await p.key('Escape'); ok(await p.until('paintings.st.ma === 0', 5000), 'Escape brings the colours back'); await press(p, 'whose'); await p.until('paintings.st.ma === 1', 15000); await press(p, 'play'); await sleep(300); ok(await p.run('!paintings.st.mine && paintings.st.playing'), 'painting it again ends that too');
    await press(p, 'hand'); await sleep(200); ok(await own(p) === 7, 'you can go on from a finished picture'); await strokes(p, 'curl', 2, 12); ok(await own(p) === 9, 'and add to it'); await press(p, 'finish'); await planned(p); ok(await p.run('paintings.st.start.gestures.length') === 9, 'and have it finished again'); ok(!p.errors.length, 'hand: ' + p.errors); await p.close();
  },
  async forger() {
    const p = await page(); await press(p, 'hand'); await sleep(150); await strokes(p, 'curl', 12); ok(/curl right round|end where they began/.test(await text(p, 'lb-how')), 'curls are noticed: ' + await text(p, 'lb-how')); const before = await p.run('paintings.st.own.gestures.flat().length');
    await press(p, 'forge'); ok(await p.until(`paintings.st.who === 'forger'`, 5000), 'the forger takes over'); await planned(p); ok(await text(p, 'lb-who') === 'You and the forger', 'on the label'); ok(await p.run(`paintings.st.plan.layers.find(l => l.kind === 'yours').strokes.length`) === before, 'your strokes are all in it');
    ok(await p.until('paintings.st.playing && paintings.st.n > 60', 15000), 'and paints'); ok(/picks a stroke of yours/.test(await text(p, 'mind-p')) || /strokes of yours/.test(await text(p, 'mind-p')), 'what is going on: ' + await text(p, 'mind-p')); ok(await done(p), 'to the end'); await p.until('paintings.st.done', 5000);
    ok(await p.run(`JSON.parse(localStorage.getItem('corner:painting')).who`) === 'you and the forger', 'the frame in the room gets it'); await press(p, 'whose'); await p.until('paintings.st.ma === 1', 15000); const at = await p.run('paintings.st.mask.share'); ok(at > 0.05, `what was right was left alone (${at})`); await press(p, 'whose');
    // from now on they can be asked for
    ok(await p.run(`(() => { const o = ${$('who')}.lastChild; return o.textContent === 'The forger, after you' && !o.disabled; })()`), 'they are on the list'); await p.run(`${$('who')}.value = 'forger'; ${$('who')}.dispatchEvent(new Event('change'))`); await planned(p); ok(await text(p, 'lb-who') === 'The forger, after you' && await p.run('paintings.st.credit === null'), 'the same view, all by them');
    await p.run(`${$('subject')}.value = 'still'; ${$('subject')}.dispatchEvent(new Event('change'))`); await planned(p); ok(await p.run(`paintings.st.scene.subject === 'still' && paintings.st.who === 'forger'`), 'or something else'); ok(await done(p), 'which they finish');
    ok(await p.run(`${$('kept')}.offsetHeight > 60`), 'with the card they work from'); const said = await text(p, 'lb-how'); await p.go(PAGE); await p.until('window.paintings && paintings.st.plan', 25000); ok(await p.run('paintings.st.who') === 'forger' && await text(p, 'lb-how') === said, 'they remember after a reload');
    await p.run(`${$('who')}.value = 'any'; ${$('who')}.dispatchEvent(new Event('change'))`); const seen = await p.run(`(() => { const s = new Set(); for (let i = 0; i < 90; i++) { document.getElementById('next').click(); s.add(paintings.st.who); } return s.size; })()`); ok(seen === 8, `whoever is free may be the forger (${seen})`);
    const li = `${$('roster')}.lastChild`; ok(/What they have noticed/.test(await p.run(`${li}.textContent`)), 'their place among the painters'); await p.run(`${li}.querySelectorAll('button')[1].click()`); await sleep(80); ok(await p.run(`${$('who')}.lastChild.disabled && !JSON.parse(localStorage.getItem('corner:paintings')).hand && /Eight strokes/.test(${li}.textContent)`), 'they forget when told to');
    await p.run(`${li}.querySelector('button').click()`); ok(await p.until('!!paintings.st.own', 20000), 'and will watch again'); ok(await p.until(`(() => { const r = ${$('stage')}.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })()`, 5000), 'with the canvas in sight'); ok(!p.errors.length, 'forger: ' + p.errors); await p.close();
  },
  async wall() {
    const p = await page(), was = {}, hang = async name => { ok(await p.until(`!${$('hang')}.disabled && !${$('hang')}.hidden`, 8000), name + ' can be hung'); await press(p, 'hang'); await sleep(150); ok(await text(p, 'hang') === 'Hung', name + ' hangs'); };
    await press(p, 'hand'); await sleep(150); await strokes(p, 'upright', 9); await hang('your own'); was.you = await p.run(`${SUM}(paintings.st.own.all())`); await strokes(p, 'upright', 1, 9); ok(await text(p, 'hang') === 'Hang it', 'after another stroke it could be hung again');
    await press(p, 'finish'); await done(p); await hang('one with Bram'); was.bram = await sum(p); await press(p, 'hand'); await sleep(150); await press(p, 'forge'); await done(p); await hang('one with the forger'); was.forger = await sum(p); const hand1 = await p.run('paintings.st.hand');
    await p.run(`${$('who')}.value = 'forger'; ${$('who')}.dispatchEvent(new Event('change'))`); await done(p); await hang('one by the forger alone'); was.after = await sum(p);
    await p.run(`${$('who')}.value = 'quinmar'; ${$('who')}.dispatchEvent(new Event('change'))`); await done(p); await hang('one by Rosa'); was.rosa = await sum(p);
    // another hand, with knives this time
    await press(p, 'hand'); await sleep(150); await strokes(p, 'scrub', 9); await press(p, 'forge'); await done(p); await hang('a scrubbed one'); was.scrub = await sum(p); ok(await p.run('paintings.st.hand') !== hand1, 'the forger has a new hand to go by');
    ok(await p.run(`Object.keys(JSON.parse(localStorage.getItem('corner:paintings')).hands).length`) === 2, 'and keeps the old one for the pictures on the wall'); console.log(`     six pictures take ${Math.round(await p.run(`localStorage.getItem('corner:paintings').length`) / 1000)} kB`);
    const order = ['scrub', 'rosa', 'after', 'forger', 'bram', 'you'], names = await p.run(`[...document.querySelectorAll('#hung .pic')].map((b, i) => b.title.slice(paintings.mem.hung[i].title.length + 2))`); ok(names.join('/') === 'you and the forger/Rosa Quinmar/the forger, after you/you and the forger/you and Bram Ostervane/you', 'who painted them: ' + names.join('/'));
    await p.go(PAGE); await p.until('window.paintings && paintings.st.plan', 25000);
    for (let i = 0; i < order.length; i++) { await p.run(`document.querySelectorAll('#hung .pic')[${i}].click()`); await sleep(60); await planned(p); ok(await sum(p) === was[order[i]], `after a reload, ${order[i]} is the same to the stroke`); ok(await p.run(`document.querySelectorAll('#hung .pic')[${i}].getAttribute('aria-current')`) === 'true' && await text(p, 'hang') === 'Hung', order[i] + ' is marked on the wall'); }
    ok(await text(p, 'lb-who') === "You, with Bram Ostervane's brushes" && await done(p) && await p.run('paintings.st.plan.layers.length') === 2, 'your own ends where you stopped'); await press(p, 'hand'); await sleep(200); ok(await own(p) === 9, 'and can be gone on with'); await p.key('Escape'); await sleep(100);
    // take the first two forgeries down: the old hand is forgotten
    for (const i of [3, 2]) await p.run(`document.querySelectorAll('#hung .down')[${i}].click()`); await sleep(100); ok(await p.run(`document.querySelectorAll('#hung li').length`) === 4 && await p.run(`Object.keys(paintings.mem.hands).length`) === 1, 'a hand nobody needs is forgotten');
    ok(!p.errors.length, 'wall: ' + p.errors); await p.close();
  },
  async junk() { // things a storage may hold: from before there was a forger, half broken, or full
    const old = { subject: 'any', who: 'any', speed: 'quick', hung: [{ seed: 'n2', subject: 'night', who: 'tolven', title: 'Old', frame: 'gilt', img: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }], seen: 3 };
    const broken = { ...old, who: 'forger', hand: 'x', hands: { x: { v: 1, base: 'nobody', ex: [] }, y: null, z: 7 }, hung: [...old.hung, { seed: 'a', subject: 'coast', who: 'forger', hand: 'gone', title: 'Lost', img: '' }, { seed: 'a', subject: 'coast', who: 'you', title: 'No strokes', img: '' }, { seed: 'a', subject: 'moon', who: 'tolven', title: 'Nowhere', img: '' }] };
    for (const [name, v, n] of [['a wall from before', old, 1], ['a broken one', broken, 1]]) {
      const p = await page({ before: `if (!localStorage.getItem('corner:paintings')) localStorage.setItem('corner:paintings', ${JSON.stringify(JSON.stringify(v))})` }, null); await planned(p); ok(await p.run(`document.querySelectorAll('#hung li').length`) === n, name + ': what can be shown is'); await p.run(`document.querySelector('#hung .pic').click()`); await planned(p); ok(await text(p, 'hang') === 'Hung' && await text(p, 'lb-who') === 'Kasimir Tolven (born 1951)' || /^Kasimir Tolven/.test(await text(p, 'lb-who')), name + ': and opens'); ok(await p.run('paintings.st.who') === 'tolven' && !p.errors.length, name + ': ' + p.errors); await p.close();
    }
    const p = await page({ before: `const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(v).length > 3000) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); };` }); await press(p, 'hand'); await sleep(150); await strokes(p, 'curl', 9); await press(p, 'forge'); ok(await done(p), 'with a full storage the forger still paints'); await press(p, 'hang'); await sleep(100); ok(await p.run(`document.querySelectorAll('#hung li').length`) === 1 && !p.errors.length, 'and it hangs for now: ' + p.errors); await p.close();
  },
  async hands() { // invented visitors with habits, and whether the forger sees them
    const runs = [['wynjorsen', 'coast', 'upright,zigzag,curls,hearts'], ['quinmar', 'lake', 'zigzag,curls,taps,level'], ['fennard', 'valley', 'upright,hearts,taps'], ['tolven', 'night', 'edges,curls,short'], ['ostervane', 'still', 'edges,hearts,zigzag'], ['belmorsen', 'woods', 'edges,upright,level'], ['dalvenna', 'pond', 'curls,edges,short']];
    const notes = { upright: /strokes, and straight\. They stand upright/, level: /strokes, and straight\. They lie level/, zigzag: /You scrub from side to side/, curls: /curl right round/, hearts: /end where they began/, taps: /You tap/, short: /bending to the left\. They slope down to the right/, edges: /run along the edges|lie level|stand upright/ };
    const row = async ([who, subject, l]) => {
      const p = await b.page(`tools/forger_sheet.html?w=200&who=${who}&subject=${subject}&hands=${l}`); ok(await p.until('window.done', 55000), who + ': the sheet is done');
      for (const s of await p.run('window.sheet')) { const n = `${who}, ${s.hand}: `; ok(notes[s.hand].test(s.notes.join(' ')), n + s.notes.join(' ')); ok(s.same, n + 'put away and taken out again it is the same'); ok(s.bare[0] < 9 && s.bare[1] < 9, n + `little bare canvas (${s.bare})`); if (s.hand !== 'taps') ok(s.long[0] <= s.long[1] * 1.25 + 1, n + `no stroke longer than yours (${s.long.map(v => v.toFixed(1))})`); ok(s.fared[0] > 28 && s.fared[0] > s.fared[1] * 1.5, n + `what was right is left alone, what was wrong is mended (${s.fared}% still to be seen; ${s.share} of ${s.began}%)`); ok(Math.max(...s.ms) < 9000 && s.kept < 40000, n + `quick enough (${s.ms} ms) and small (${s.kept})`); }
      ok(!p.errors.length, who + ': ' + p.errors); await p.close();
    };
    for (let i = 0; i < runs.length; i += 3) await Promise.all(runs.slice(i, i + 3).map(row));
  },
  async sizes() {
    const fits = p => p.run(`(() => { const out = [], W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > W) out.push('wider than the window'); const l = [...document.querySelectorAll('button, select')].filter(e => e.offsetParent && !e.closest('#hung')); for (const e of l) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) out.push(e.id + ' sticks out'); if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1 && !e.closest('#stages')) out.push((e.id || e.textContent) + ' is cut off'); } for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i].getBoundingClientRect(), c = l[j].getBoundingClientRect(); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(l[i].textContent + ' covers ' + l[j].textContent); } return out.join('; '); })()`);
    const p = await page();
    for (const [w, h] of [[375, 812], [400, 700], [700, 700], [901, 700], [1366, 768], [1920, 950]]) {
      await p.size(w, h); await sleep(350); await p.run('paintings.takeBrush()'); await sleep(150); let f = await fits(p); ok(!f, `${w}x${h} with the brush: ${f}`); await strokes(p, 'curl', 9 - await own(p)); f = await fits(p); ok(!f, `${w}x${h} when the forger is ready: ${f}`);
      ok(await p.run(`(() => { const c = ${$('card')}, x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 4) if (x[i]) n++; return n > c.width * c.height * .08 && Math.abs(c.offsetHeight / c.offsetWidth - .36) < .02; })()`), `${w}x${h}: the card has strokes on it and keeps its shape`);
      await p.run(`${$('forge')}.click()`); await done(p); f = await fits(p); ok(!f, `${w}x${h} finished: ${f}`); await p.run(`paintings.show({ seed: 'q1', subject: 'coast', who: 'ostervane' })`); await planned(p);
    }
    ok(!p.errors.length, 'sizes: ' + p.errors); await p.close();
  },
  async finger() {
    const p = await page({ w: 375, h: 812, touch: true, dpr: 2 }); await p.run('paintings.takeBrush()'); await sleep(200); const [X, Y, W, H] = await box(p); for (let i = 0; i < 9; i++) await p.finger(SHAPES.curl(X + W * (0.15 + 0.3 * (i % 3)), Y + H * (0.2 + 0.28 * Math.floor(i / 3)), 14), 5); await sleep(150); ok(await own(p) === 9 && !await p.run(`${$('forge')}.disabled`), `a finger paints (${await own(p)})`);
    // a second finger on the canvas mustn't drag the stroke about
    const one = i => [X + 40 + i * 5, Y + 60, 1], two = [X + W - 30, Y + H - 30, 2]; await p.touches('touchStart', [one(0)]); for (let i = 1; i < 5; i++) await p.touches('touchMove', [one(i)]); await p.touches('touchStart', [one(5), two]); for (let i = 6; i < 12; i++) await p.touches('touchMove', [one(i), [two[0], two[1] - i, 2]]); await p.touches('touchEnd', []); await sleep(200);
    const flat = await p.run(`(() => { const g = paintings.st.own.gestures.at(-1).path, y = g.filter((_, i) => i % 2); return Math.max(...y) - Math.min(...y); })()`); ok(await own(p) === 10 && flat < 6, `a second finger is ignored (${await own(p)} strokes, ${flat} high)`);
    await p.run(`${$('forge')}.click()`); ok(await done(p), 'the forger finishes on a phone'); ok(!p.errors.length, 'finger: ' + p.errors); await p.close();
    const q = await page({ reduced: true }); await press(q, 'hand'); await sleep(150); await strokes(q, 'curl', 9); await press(q, 'forge'); await planned(q); ok(await q.until('paintings.st.n === paintings.st.plan.count && paintings.st.done', 20000), 'with less motion it is simply there'); await press(q, 'whose'); ok(await q.until('paintings.st.ma === 1', 9000), 'and so is the answer'); ok(!q.errors.length, 'less motion: ' + q.errors); await q.close();
  },
  async photo() { // a picture of the visitor's own (here a drawn one), begun by them and finished by the forger
    const p = await page(), shown = await p.run(`localStorage.getItem('corner:painting')`); await p.run(`(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 1300; const x = c.getContext('2d'); x.fillStyle = '#8fb7d8'; x.fillRect(0, 0, 900, 1300); x.fillStyle = '#6d8a3c'; x.fillRect(0, 800, 900, 500); x.fillStyle = '#c0392b'; x.beginPath(); x.arc(450, 640, 230, 0, 7); x.fill(); const blob = await new Promise(r => c.toBlob(r, 'image/png')); await paintings.useFile(new File([blob], 'mine.png', { type: 'image/png' })); })()`);
    ok(await p.until('paintings.st.scene.own', 10000), 'your picture is taken'); await planned(p); ok(await p.run('Math.abs(paintings.st.scene.H / paintings.st.scene.W - 13 / 9) < 0.02'), 'at its own shape'); ok(await done(p), 'a painter paints it'); ok(await p.run(`${$('hang')}.hidden`), 'it cannot be hung, since it is not kept');
    await press(p, 'hand'); await sleep(150); await strokes(p, 'curl', 9); ok(await own(p) === 9, 'you can paint it'); await press(p, 'forge'); ok(await done(p) && await p.run(`paintings.st.who === 'forger' && paintings.st.scene.own`), 'and the forger finishes that too');
    await press(p, 'whose'); ok(await p.until('paintings.st.ma === 1', 15000) && await p.run('paintings.st.mask.share') > 0.02, 'with your strokes in it'); ok(await p.run(`localStorage.getItem('corner:painting')`) === shown, 'nothing of it is stored'); ok(await p.run(`!!paintings.mem.hand && paintings.mem.hung.length === 0`), 'but your hand is');
    await press(p, 'next'); await planned(p); ok(await p.run('!paintings.st.scene.own') && await done(p), 'then back to the invented ones'); ok(!p.errors.length, 'photo: ' + p.errors); await p.close();
  },
  async room() {
    const p = await b.page('index.html#paintings', { w: 1366, h: 768 }), F = `(document.querySelector('iframe') || {}).contentWindow`; ok(await p.until(`${F} && ${F}.paintings && ${F}.paintings.st.plan`, 30000), 'it opens in the room'); await sleep(600);
    await p.run(`${F}.paintings.takeBrush()`); await sleep(200); await p.run(`${F}.document.getElementById('easel').focus()`); for (let i = 0; i < 9; i++) { await p.key(i % 2 ? 'ArrowRight' : 'ArrowUp'); await p.key(' '); } await sleep(200); ok(await p.run(`${F}.paintings.st.own.gestures.length`) === 9, 'the keys paint');
    await p.run(`${F}.document.getElementById('forge').click()`); await p.until(`${F}.paintings.st.plan`, 20000); await p.run(`${F}.paintings.scrub(1)`); ok(await p.until(`${F}.paintings.st.done && JSON.parse(localStorage.getItem('corner:painting') || '{}').who === 'you and the forger'`, 30000), 'the forger finishes');
    await p.run(`${F}.paintings.takeBrush()`); await sleep(200); await p.run(`${F}.document.getElementById('easel').focus()`); await p.key('Escape'); await sleep(300); ok(await p.run(`!!(${F} && !${F}.paintings.st.own)`), 'Escape gives the brush back first'); await p.key('Escape'); ok(await p.until(`!document.querySelector('iframe') || !document.querySelector('iframe').offsetParent || !/embed/.test(document.querySelector('iframe').src)`, 6000), 'and then leaves'); ok(!p.errors.length, 'room: ' + p.errors); await p.close();
  },
};
try { for (const j of want) { const t = Date.now(), n = good + bad.length; await jobs[j](); console.log(`${j}: ${good + bad.length - n} things, ${((Date.now() - t) / 1000).toFixed(0)} s`); } } finally { await b.close(); }
console.log(`${good} fine, ${bad.length} wrong, ${((Date.now() - t0) / 1000).toFixed(0)} s`); Deno.exit(bad.length ? 1 : 0);
