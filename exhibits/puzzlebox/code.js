/* Puzzle box: a box as a word you can send to someone. Every square is one letter: 16 things can stand on it
   and its right and lower sides can each have a wall, which makes 64, as many as there are letters to use.
   After the squares comes what is hidden inside, scrambled with the box itself so that it can't be read at a glance.
   Exposes window.BoxCode. */
(function () {
  'use strict';
  const C = window.Corner, B = window.Box;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const THINGS = '.#~xabcdABCD1234';                                     // as in Box.encode
  // the most a box can hold, so that the solver can always follow it
  const MOST = { size: 8, least: 3, marbles: 5, holes: 6, pins: 4, blocks: 2, name: 24, note: 140 };

  function tooFull(s) {
    return s.w > MOST.size || s.h > MOST.size || s.w < MOST.least || s.h < MOST.least || s.marbles.length > MOST.marbles || s.holes.length > MOST.holes || s.pins.length > MOST.pins || s.blocks.length > MOST.blocks;
  }
  // two letters that change when any of the others does
  function check(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12;
    return ABC[h & 63] + ABC[(h >>> 6) & 63];
  }
  const tidy = (text, most) => [...String(text == null ? '' : text).replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/ {2,}/g, ' ').trim()].slice(0, most).join('').trim();

  // bytes to letters and back, six bits to a letter
  function letters(bytes) {
    let out = '', acc = 0, n = 0;
    for (const b of bytes) { acc = acc << 8 | b; n += 8; while (n >= 6) { n -= 6; out += ABC[acc >> n & 63]; } acc &= (1 << n) - 1; }
    return n ? out + ABC[acc << 6 - n & 63] : out;
  }
  function bytes(text) {
    const out = []; let acc = 0, n = 0;
    for (const ch of text) { acc = acc << 6 | ABC.indexOf(ch); n += 6; if (n >= 8) { n -= 8; out.push(acc >> n & 255); } acc &= (1 << n) - 1; }
    return out;
  }
  const scramble = (list, cells) => { const r = C.rng('inside:' + cells); return list.map(b => b ^ r.int(0, 255)); };

  // gift: { name, note, thing: { kind: 0 … , seed: 0 … 65535 } }, all of it optional
  function pack(spec, gift) {
    const [, , at, walls] = B.encode(spec).split('/');
    let cells = '';
    for (let i = 0; i < at.length; i++) cells += ABC[THINGS.indexOf(at[i]) + 16 * +walls[i]];
    let inside = '';
    if (gift && (gift.name || gift.note || gift.thing)) {
      const e = new TextEncoder(), name = e.encode(tidy(gift.name, MOST.name)), note = e.encode(tidy(gift.note, MOST.note)), t = gift.thing;
      inside = letters(scramble([t ? t.kind + 1 : 0, t ? t.seed >> 8 : 0, t ? t.seed & 255 : 0, name.length, ...name, ...note], cells));
    }
    return 'pb' + spec.w + spec.h + check('' + spec.w + spec.h + cells + inside) + cells + inside;
  }

  function open(code) {
    const w = +code[2], h = +code[3], n = w * h, cells = code.slice(6, 6 + n), inside = code.slice(6 + n);
    if (cells.length < n || check('' + w + h + cells + inside) !== code.slice(4, 6)) return null;
    let at = '', walls = '';
    for (let i = 0; i < n; i++) {
      const v = ABC.indexOf(cells[i]), x = i % w, y = i / w | 0;
      at += THINGS[v & 15]; walls += (v >> 4) & ((x < w - 1 ? 1 : 0) | (y < h - 1 ? 2 : 0));      // no walls on the rim
    }
    const spec = B.decode(`${w}/${h}/${at}/${walls}`), out = { spec, code, gift: { name: '', note: '', thing: null } };
    if (inside) {
      const b = scramble(bytes(inside), cells), d = new TextDecoder();
      if (b.length >= 4) {
        if (b[0]) out.gift.thing = { kind: (b[0] - 1) % 8, seed: b[1] << 8 | b[2] };
        out.gift.name = tidy(d.decode(Uint8Array.from(b.slice(4, 4 + b[3]))), MOST.name);
        out.gift.note = tidy(d.decode(Uint8Array.from(b.slice(4 + b[3]))), MOST.note);
      }
    }
    return out;
  }
  // Finds a code in whatever was pasted: { spec, gift, code }, or { error } to say what is wrong with it.
  function unpack(text) {
    text = String(text || '').slice(0, 5000);
    const find = s => s.match(/pb[3-8][3-8][\w-]{11,}/g) || [];
    let seen = 0;
    for (const code of find(text).concat(find(text.replace(/\s+/g, '')))) {          // some programs break a long word in two
      seen++;
      const got = open(code);
      if (!got) continue;
      return tooFull(got.spec) ? { error: 'There is more in that box than fits into one.' } : got;
    }
    return { error: seen ? 'Some of that code is missing or changed. Copy the whole of it, from “pb” to the last letter.' : 'There is no box in that. A code begins with “pb” and two numbers.' };
  }

  window.BoxCode = { MOST, pack, unpack, tidy, tooFull };
})();
