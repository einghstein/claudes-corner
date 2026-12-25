// Codes for boxes: there and back, with typing errors, and with things that aren't codes. deno run -A tools/puzzlebox_code_check.js [how many]
import { load } from './harness.js';
await load('js/corner.js', 'exhibits/puzzlebox/box.js', 'exhibits/puzzlebox/code.js');
const B = window.Box, K = window.BoxCode, r = window.Corner.rng('codes'), N = +(Deno.args[0] || 4000), bad = []; let n = 0, longest = 0, missed = 0, tried = 0;
const ok = (what, yes, more = '') => { n++; if (!yes && bad.length < 10) { bad.push(what); console.log('NOT OK: ' + what, more); } };
const SOME = ['', 'fern', 'For Anna', 'žluťoučký kůň', '箱の中', '🎁🎄 merry', 'a "quoted" <b>name</b>', 'x'.repeat(24)], NOTES = ['', 'Happy birthday!', 'Tři tilts to go. Čau!', '🎁'.repeat(60), 'm'.repeat(140), 'no\nnew   lines'];
const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
for (let i = 0; i < N; i++) {
  const spec = B.randomSpec(r, { w: r.int(3, 8), h: r.int(3, 8), marbles: r.pick([[1], [1, 1], [2, 1], [1, 1, 1, 1]]), blocks: r.int(0, 2), felt: r.int(0, 3), pins: r.pick([[], [0], [1, 0], [3]]), wallP: 0.2 });
  const plain = r.chance(0.2), gift = plain ? null : { name: r.pick(SOME), note: r.pick(NOTES), thing: r.chance(0.8) ? { kind: r.int(0, 7), seed: r.int(0, 65535) } : null };
  const code = K.pack(spec, gift), got = K.unpack(code); longest = Math.max(longest, code.length);
  // two things on one square can't be written down, so compare with what the plain form keeps
  const same = got.spec && B.encode(got.spec) === B.encode(B.decode(B.encode(spec)));
  ok('the box comes back', same, code); if (!same) continue;
  if (gift) ok('and what is inside', got.gift.name === K.tidy(gift.name, 24) && got.gift.note === K.tidy(gift.note, 140) && JSON.stringify(got.gift.thing) === JSON.stringify(gift.thing), JSON.stringify([gift, got.gift]));
  else ok('or nothing', code.length === 6 + spec.w * spec.h && !got.gift.thing && !got.gift.note);
  if (i % 4 === 0) {
    ok('out of a message', K.unpack(`Hi! Here it is:\n${code}\nHave fun`).code === code); ok('in brackets', K.unpack(`(${code}).`).code === code);
    const k = r.int(8, code.length - 2); ok('broken over two lines', K.unpack(code.slice(0, k) + '\n  ' + code.slice(k)).code === code);
  }
  // one letter wrong, one missing, two swapped
  const p = r.int(4, code.length - 2), other = r.pick([...ALL].filter(c => c !== code[p])), wrongs = [code.slice(0, p) + other + code.slice(p + 1), code.slice(0, p) + code.slice(p + 1), code.slice(0, -1)];
  if (code[p] !== code[p + 1]) wrongs.push(code.slice(0, p) + code[p + 1] + code[p] + code.slice(p + 2));
  for (const w of wrongs) { tried++; if (!K.unpack(w).error) missed++; }
}
ok('mistakes are noticed', missed / tried < 0.002, `${missed} of ${tried} got through`);
for (const junk of ['', null, undefined, 42, 'pb', 'pb66', 'pb99AAAAAAAAAAAAAAAA', 'hello there', 'pb33' + 'A'.repeat(4990), '<script>pb66</script>', 'pb' + '6'.repeat(300), {}, 'pb6\u202e6AAAAAAAAAAAAAAAAAAA']) { let r; try { r = K.unpack(junk); } catch (e) { r = { crash: e.message }; } ok('no box in ' + String(junk).slice(0, 20), r.error && !r.spec, JSON.stringify(r)); }
// more in it than fits: a code can be made by hand, and the solver would never finish
const full = B.blankSpec(6, 6); for (let c = 0; c < 18; c++) { full.marbles.push([c, 0]); full.holes.push([c + 18, 0]); } ok('a box that is too full is turned away', /more in that box/.test(K.unpack(K.pack(full, null)).error || ''));
const ex = K.pack(B.decode(B.encode(B.randomSpec(r, { w: 6, h: 6, marbles: [1, 1] }))), { name: 'fern', note: 'Happy birthday!', thing: { kind: 2, seed: 777 } });
console.log(`for example ${ex}\n${n} things checked, codes up to ${longest} letters, ${missed} of ${tried} mistakes not noticed: ${bad.length ? bad.length + ' not right' : 'all fine'}`); Deno.exit(bad.length ? 1 : 0);
