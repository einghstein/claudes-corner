/* The notebook's moving drawings, part three: eight little pictures that make a pattern (Radio),
   where a painter bothers to look (Paintings), and words that drift apart (names). */
(function () {
  'use strict';
  const C = window.Corner, { define } = window.Sketch, TAU = Math.PI * 2;

  // ------------------------------------------------------------------ Radio
  // An elementary automaton: each square looks at the three above it. Tap a picture to change
  // what the squares do about that sight, and the whole pattern below is drawn again.
  define('rules', {
    h: 372, touch: 'manipulation',
    make(api) {
      const COLS = 77, ROWS = 53, CELL = 5, X0 = (400 - COLS * CELL) / 2, Y0 = 102, BW = 48;
      const NOTES = {
        30: 'Rule 30. As far as I know, nobody has found a shortcut to its middle column: you have to draw it all. 560 on the dial.',
        54: 'Rule 54. One square gives this lattice. Start from a mess and knots drift about in it: 1420 on the dial.',
        90: 'Rule 90. Each square asks whether its two neighbours differ, and out comes Sierpiński. 670 on the dial.',
        110: 'Rule 110 can, in principle, run any program there is. 880 on the dial.',
        150: 'Rule 150: odd or even, with all three counted. 1200 on the dial.',
      };
      let rule = 30, rows = [], left = 0, blinks = false, drawn = 0, sheet = null, sP = null, hover = -1;
      function work() {
        let row = new Uint8Array(COLS + 120); row[(COLS + 120) >> 1] = 1; rows = [];
        for (let y = 0; y < ROWS; y++) {
          // beyond the edges lies more of the same blank, which some rules make blink
          rows.push(row.slice(60, 60 + COLS)); left = row.reduce((a, c) => a + (c !== row[0] ? 1 : 0), 0);
          const n = new Uint8Array(row.length), end = row.length - 1; for (let x = 0; x <= end; x++) n[x] = rule >> ((x ? row[x - 1] : row[0]) << 2 | row[x] << 1 | (x < end ? row[x + 1] : row[end])) & 1;
          blinks = n[0] !== row[0]; row = n;
        }
        drawn = 0; if (sheet) window.Pencil.on(sheet).clearRect(0, 0, sheet.width, sheet.height);
      }
      function set(v) {
        rule = C.clamp(Math.round(v) || 0, 0, 255); num.value = rule; work();
        // counted over all 256 rules, each from one square and for as many rows as fit here
        api.say(NOTES[rule] || (left === 0 ? `Rule ${rule}: that first square leaves nothing behind. 42 of the 256 rules do this.` : left < 4 ? `Rule ${rule}: a thread, and never more than a thread. That goes for 117 of the 256.` : `Rule ${rule} makes something of it. 97 of the 256 do.`) + (blinks ? ' The stripes are blank paper, blinking.' : ''));
        if (api.reduced) fill(ROWS); else api.run(true); api.redraw();
      }
      function fill(upto) {
        if (!sheet) return;
        const c = window.Pencil.on(sheet), u = sheet.width / 400; c.setTransform(u, 0, 0, u, 0, 0); sP.begin(u, 0);
        for (; drawn < Math.min(ROWS, upto); drawn++) {
          const y = drawn, row = rows[y];
          // neighbouring squares are shaded in one go, the way you would
          for (let x = 0; x < COLS; x++) { if (!row[x]) continue; let e = x; while (row[e + 1]) e++; const j = k => (window.Pencil.rnd(y * 997 + x * 31 + k) - 0.5) * 0.9, ax = X0 + x * CELL, bx = X0 + (e + 1) * CELL, ay = Y0 + y * CELL; sP.tint([[ax + j(1), ay + j(2)], [bx + j(3), ay + j(4)], [bx + j(5), ay + CELL + j(6)], [ax + j(7), ay + CELL + j(8)]], 'lead', 0.72); x = e; }
        }
      }
      const lab = document.createElement('label'), num = document.createElement('input'); lab.className = 'tick'; num.type = 'number'; num.min = 0; num.max = 255; lab.append(document.createTextNode('Rule'), num); api.tools.appendChild(lab);
      num.addEventListener('change', () => set(+num.value));
      for (const k of [30, 90, 110]) api.button(String(k), () => set(k), { label: 'Rule ' + k });
      api.button('Another', () => { let v; do v = api.rng.int(1, 254); while (v === rule); set(v); });
      set(30);
      const boxAt = (x, y) => { const i = Math.floor((x - 8) / BW); return y < 66 && i >= 0 && i < 8 ? 7 - i : -1; };
      return {
        state: () => ({ rule, drawn, rows }), set,
        resize(u) { sheet = document.createElement('canvas'); sheet.width = Math.round(400 * u); sheet.height = Math.round(372 * u); sP = window.Pencil.create(window.Pencil.on(sheet)); const n = Math.max(drawn, 1); drawn = 0; fill(api.reduced ? ROWS : n); },
        step(dt) { fill(drawn + Math.max(1, Math.round(dt * 34))); if (drawn >= ROWS) api.run(false); },
        down(x, y) { const k = boxAt(x, y); if (k < 0) return false; set(rule ^ (1 << k)); },
        hover(x, y) { hover = boxAt(x, y); return hover >= 0 ? 'pointer' : 'default'; }, hoverDraws: true, leave() { hover = -1; },
        draw(P) {
          for (let i = 0; i < 8; i++) {
            const k = 7 - i, x = 8 + i * BW + 5, on = rule >> k & 1, s = 12, col = hover === k ? 'red' : 'lead';
            for (let j = 0; j < 3; j++) { const q = [[x + j * s, 10], [x + (j + 1) * s, 10], [x + (j + 1) * s, 10 + s], [x + j * s, 10 + s]]; if (k >> (2 - j) & 1) P.scribble(q, { gap: 1.7, p: 0.85, key: 10 + i * 9 + j }); P.poly(q, { w: 0.9, p: 0.7, key: 100 + i * 20 + j * 4, over: 0.7 }); }
            const q = [[x + s, 28], [x + 2 * s, 28], [x + 2 * s, 28 + s], [x + s, 28 + s]]; if (on) P.scribble(q, { color: 'red', gap: 1.7, p: 0.9, key: 300 + i }); P.poly(q, { w: hover === k ? 1.8 : 1.1, p: 0.8, color: col, key: 320 + i * 4, over: 0.7 });
            P.text(on ? 1 << k : 0, x + s * 1.5, 58, { size: 11, color: on ? 'red' : 'faint', align: 'center' }); if (i < 7) P.text('+', x + s * 1.5 + BW / 2, 58, { size: 11, color: 'faint', align: 'center' });
          }
          P.text(`= ${rule}`, 392, 80, { size: 17, weight: 700, color: 'red', align: 'right' }); P.text('three above decide the one below', 13, 80, { size: 12.5, color: 'soft' });
          P.poly([[X0 - 3, Y0 - 3], [X0 + COLS * CELL + 3, Y0 - 3], [X0 + COLS * CELL + 3, Y0 + ROWS * CELL + 3], [X0 - 3, Y0 + ROWS * CELL + 3]], { w: 0.9, p: 0.45, key: 400 });
          if (sheet) api.ctx.drawImage(sheet, 0, 0, 400, 372);
        },
      };
    },
  });

  // ------------------------------------------------------------------ Paintings
  // A lighthouse in coloured pencil. Three pencils, thick to fine; each goes only where the page
  // is still wrong by more than the painter can stand, and they stand less where they're looking.
  define('fussy', {
    h: 340, touch: 'none',
    make(api) {
      const W = 180, H = 126, U = 2, OX = 20, OY = 14, r = C.rng('fussy');
      // a small box of pencils: every stroke uses the nearest one
      const BOX = ['#f2c879', '#f0a868', '#e58a5a', '#cf6f55', '#a9583f', '#7a3f30', '#f7e6c4', '#fbf6ea', '#c9d6da', '#9dbccb', '#6f9dba', '#4a7ea6', '#33618b', '#274868', '#1f3348', '#5f8f86', '#7fa06a', '#5c8048', '#3f5f38', '#b3a06a', '#8a7a55', '#5f5645', '#3c3a3a', '#c23a2b', '#e8d29a', '#d9b48f', '#b9c7c0', '#ffd76a'];
      const BOXRGB = BOX.map(C.hexToRgb);
      const ref = view(), STAGES = [[13, 'thick'], [6.4, 'middling'], [3, 'sharp']];
      let base = null, unit = 1, ring = [251, 104], RAD = 44, bother = 0.5, even = false, strokes = [], counts = [0, 0, 0], inside = 0, shown = 1, held = false;

      function view() {
        const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
        const lin = (y0, y1, st) => { const q = g.createLinearGradient(0, y0, 0, y1); st.forEach(([t, k]) => q.addColorStop(t, k)); return q; };
        g.fillStyle = lin(0, 80, [[0, '#6f9dba'], [0.45, '#c9d6da'], [0.8, '#f2c879'], [1, '#f0a868']]); g.fillRect(0, 0, W, 82);
        g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(48, 62, 7.5, 0, TAU); g.fill();
        for (const [x, y, w, h] of [[30, 26, 26, 5], [48, 22, 18, 5], [104, 34, 30, 4], [150, 18, 26, 5], [84, 14, 16, 3]]) { g.fillStyle = '#fbf6ea'; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill(); }
        g.fillStyle = lin(76, H, [[0, '#9dbccb'], [0.3, '#4a7ea6'], [1, '#274868']]); g.fillRect(0, 76, W, H - 76);
        g.fillStyle = 'rgba(255,215,106,0.75)'; for (let i = 0; i < 13; i++) g.fillRect(48 - 9 + ((i * 7) % 11) - 3, 79 + i * 3.2, 11 - (i % 3) * 2, 1.5);
        g.fillStyle = '#5c8048'; g.beginPath(); g.moveTo(78, H); g.lineTo(88, 100); g.quadraticCurveTo(98, 82, 116, 78); g.lineTo(W, 72); g.lineTo(W, H); g.fill();
        g.fillStyle = '#a9583f'; g.beginPath(); g.moveTo(78, H); g.lineTo(88, 100); g.quadraticCurveTo(96, 84, 112, 80); g.lineTo(108, 96); g.lineTo(114, 108); g.lineTo(106, H); g.fill();
        g.fillStyle = '#7a3f30'; g.beginPath(); g.moveTo(98, H); g.lineTo(104, 104); g.lineTo(110, 92); g.lineTo(108, H); g.fill();
        // the lighthouse, its bands and its lamp, and the keeper's cottage
        const lh = (y, w) => [115 - w, 115 + w, y]; g.fillStyle = '#fbf6ea'; g.beginPath(); g.moveTo(...[lh(80, 9)[0], 80]); g.lineTo(124, 80); g.lineTo(120, 34); g.lineTo(110, 34); g.fill();
        g.fillStyle = '#c23a2b'; for (const [a, b] of [[42, 51], [61, 70]]) { const e = y => 5 + (y - 34) / 46 * 4; g.beginPath(); g.moveTo(115 - e(a), a); g.lineTo(115 + e(a), a); g.lineTo(115 + e(b), b); g.lineTo(115 - e(b), b); g.fill(); }
        g.fillStyle = 'rgba(39,72,104,0.28)'; g.beginPath(); g.moveTo(117, 34); g.lineTo(120, 34); g.lineTo(124, 80); g.lineTo(119, 80); g.fill();
        g.fillStyle = '#3c3a3a'; g.fillRect(108.5, 31.5, 13, 2.6); g.fillRect(110, 20.5, 10, 2); g.beginPath(); g.moveTo(110, 21); g.lineTo(115, 14); g.lineTo(120, 21); g.fill(); g.fillStyle = '#ffd76a'; g.fillRect(111, 23, 8, 8.5);
        g.fillStyle = '#e8d29a'; g.fillRect(134, 63, 24, 13); g.fillStyle = '#7a3f30'; g.beginPath(); g.moveTo(131, 64); g.lineTo(137, 54); g.lineTo(156, 54); g.lineTo(161, 64); g.fill(); g.fillStyle = '#33618b'; g.fillRect(139, 67, 4, 5); g.fillRect(149, 67, 4, 5);
        // a boat
        g.fillStyle = '#3c3a3a'; g.beginPath(); g.moveTo(14, 97); g.lineTo(34, 97); g.lineTo(30, 102); g.lineTo(18, 102); g.fill(); g.fillStyle = '#fbf6ea'; g.beginPath(); g.moveTo(23, 95); g.lineTo(23, 78); g.lineTo(33, 95); g.fill(); g.fillStyle = '#e58a5a'; g.beginPath(); g.moveTo(21.5, 95); g.lineTo(21.5, 82); g.lineTo(14, 95); g.fill();
        const d = g.getImageData(0, 0, W, H).data, out = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)]; for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) out[k][i] = d[i * 4 + k];
        return out;
      }
      // a box blur, there and back, on each colour
      function blur(src, rad) {
        const R = Math.max(1, Math.round(rad)), out = [];
        for (const a of src) { let cur = a; for (const [n, m, sx, sy] of [[W, H, 1, W], [H, W, W, 1]]) { const b = new Float32Array(W * H); for (let j = 0; j < m; j++) { let s = 0, c = 0; for (let i = -R; i < n; i++) { if (i + R < n) { s += cur[(i + R) * sx + j * sy]; c++; } if (i - R - 1 >= 0) { s -= cur[(i - R - 1) * sx + j * sy]; c--; } if (i >= 0) b[i * sx + j * sy] = s / c; } } cur = b; } out.push(cur); }
        return out;
      }
      const soft = STAGES.map(([w]) => blur(ref, w / U / 2.4)), lum = soft.map(s => { const l = new Float32Array(W * H); for (let i = 0; i < W * H; i++) l[i] = 0.3 * s[0][i] + 0.59 * s[1][i] + 0.11 * s[2][i]; return l; });
      const near = (R, G, B) => { let b = 0, bd = 1e9; for (let i = 0; i < BOXRGB.length; i++) { const q = BOXRGB[i], d = (q[0] - R) ** 2 * 0.3 + (q[1] - G) ** 2 * 0.5 + (q[2] - B) ** 2 * 0.2; if (d < bd) { bd = d; b = i; } } return b; };
      function paint() {
        // the thick pencil covers everything whatever they're looking at, so that part is only done once
        const page = base ? base.page.map(a => a.slice()) : [420, 420, 420].map(v => new Float32Array(W * H).fill(v)), cx = (ring[0] - OX) / U, cy = (ring[1] - OY) / U, look = RAD / U;
        strokes = base ? base.strokes.slice() : []; counts = [strokes.length, 0, 0]; inside = 0;
        const within = p => Math.hypot((p[0] - OX) / U - cx, (p[1] - OY) / U - cy) < look;
        for (const s of strokes) if (within(s.pts[0])) inside++;
        STAGES.forEach(([w], k) => {
          if (base && !k) return;
          const rr = C.rng('strokes' + k);
          const S = soft[k], Lm = lum[k], R = w / U, grid = Math.max(1.2, R * (k ? 0.86 : 0.8)), cells = [], limit = [0, 74, 66][k] * (1.75 - bother * 1.5);
          for (let y = grid / 2; y < H; y += grid) for (let x = grid / 2; x < W; x += grid) cells.push([x, y]);
          rr.shuffle(cells);
          for (const [x0, y0] of cells) {
            // how wrong is the page around here?
            const a = Math.max(1, Math.round(grid / 2)); let err = 0, n = 0, bx = Math.round(x0), by = Math.round(y0), worst = -1;
            for (let j = -a; j <= a; j++) for (let i = -a; i <= a; i++) { const x = Math.round(x0) + i, y = Math.round(y0) + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x, e = Math.abs(S[0][q] - page[0][q]) + Math.abs(S[1][q] - page[1][q]) + Math.abs(S[2][q] - page[2][q]); err += e; n++; if (e > worst) { worst = e; bx = x; by = y; } }
            err /= n || 1; const away = Math.hypot(x0 - cx, y0 - cy) / look, T = even ? limit * 0.42 : limit * (away < 1 ? 0.22 + 0.25 * away : Math.min(3.4, 1.1 + (away - 1) * 1.3));
            if (k && err < T) continue;
            const q0 = by * W + bx, ink = near(S[0][q0], S[1][q0], S[2][q0]), col = BOXRGB[ink], pts = [[bx, by]]; let x = bx, y = by, dx = 0, dy = 0;
            const reach = k === 0 ? 5 : k === 1 ? 5 : 4;
            for (let s = 0; s < reach; s++) {
              const X = C.clamp(Math.round(x), 1, W - 2), Y = C.clamp(Math.round(y), 1, H - 2), q = Y * W + X; let gx = Lm[q + 1] - Lm[q - 1], gy = Lm[q + W] - Lm[q - W]; const g = Math.hypot(gx, gy);
              let ux = g > 1.2 ? -gy / g : 1, uy = g > 1.2 ? gx / g : 0.08; if (ux * dx + uy * dy < 0) { ux = -ux; uy = -uy; } dx = dx * 0.35 + ux * 0.65; dy = dy * 0.35 + uy * 0.65;
              x += dx * R * 0.72; y += dy * R * 0.72; if (x < 0 || y < 0 || x > W - 1 || y > H - 1) break;
              const p = Math.round(y) * W + Math.round(x); if (s > 0 && Math.abs(S[0][p] - col[0]) + Math.abs(S[1][p] - col[1]) + Math.abs(S[2][p] - col[2]) > 96) break; pts.push([x, y]);
            }
            if (pts.length < 2) pts.push([bx + R * 0.5, by + R * 0.15]);
            const h = R * 0.5; for (const [px, py] of pts) for (let j = Math.ceil(-h); j <= h; j++) for (let i = Math.ceil(-h); i <= h; i++) { const X = Math.round(px + i), Y = Math.round(py + j); if (X < 0 || Y < 0 || X >= W || Y >= H || i * i + j * j > h * h + 0.6) continue; const q = Y * W + X; for (let c = 0; c < 3; c++) page[c][q] = page[c][q] > 400 ? col[c] : page[c][q] * 0.15 + col[c] * 0.85; }
            strokes.push({ pts: pts.map(([px, py]) => [OX + px * U, OY + py * U]), w: w * (k ? 0.86 : 1), ink, k }); counts[k]++; if (within(strokes[strokes.length - 1].pts[0])) inside++;
          }
          if (!k) base = { page: page.map(a => a.slice()), strokes: strokes.slice(), sheet: null };
        });
        tell();
      }
      function tell() {
        const all = strokes.length;
        api.say(even ? `${all} strokes with one rule for the whole page. The sky got as much care as the lamp.` : `${all} strokes: ${counts[0]} with the thick pencil, ${counts[1]} with the middling one, ${counts[2]} with the sharp one. ${Math.round(inside / all * 100)}% of them are in the ring.`);
      }
      const go = () => { paint(); shown = 1; api.redraw(); };
      api.range('How fussy', 0, 1, 0.02, bother, v => { bother = v; paint(); shown = 1; }, ['easy', 'fussy']);
      api.check('Look everywhere the same', false, v => { even = v; paint(); shown = 1; });
      paint(); shown = api.reduced ? 1 : 0;
      return {
        state: () => ({ counts, inside, ring, n: strokes.length }), go, set(o) { if (o.ring) ring = o.ring; if (o.bother != null) bother = o.bother; if (o.even != null) even = o.even; go(); },
        show() { if (shown < 1) api.run(true); },
        resize(u) { unit = u; base.sheet = null; },
        step(dt) { shown = Math.min(1, shown + dt / 3.4); if (shown >= 1) api.run(false); },
        down(x, y) { if (y > OY + H * U + 8) return false; held = true; shown = 1; api.run(false); ring = [C.clamp(x, OX, OX + W * U), C.clamp(y, OY, OY + H * U)]; paint(); },
        drag(x, y) { ring = [C.clamp(x, OX, OX + W * U), C.clamp(y, OY, OY + H * U)]; paint(); },
        up() { held = false; },
        hover: (x, y) => (y < OY + H * U ? 'grab' : 'default'),
        draw(P) {
          const c = api.ctx, x1 = OX + W * U, y1 = OY + H * U;
          c.save(); c.beginPath(); c.rect(OX, OY, W * U, H * U); c.clip();
          const lay = (Q, a, b) => { for (let i = a; i < b; i++) { const s = strokes[i]; Q.stroke(s.pts, { w: s.w, p: s.k ? 0.86 : 0.74, color: BOX[s.ink], rough: 0.25, taper: 2, key: i }); } };
          if (shown < 1) lay(P, 0, Math.round(strokes.length * shown));
          else {
            if (!base.sheet) { const q = base.sheet = document.createElement('canvas'); q.width = c.canvas.width; q.height = c.canvas.height; const Q = window.Pencil.create(window.Pencil.on(q)); Q.ctx.setTransform(unit, 0, 0, unit, 0, 0); Q.begin(unit, 0); lay(Q, 0, base.strokes.length); }
            c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base.sheet, 0, 0); c.restore(); lay(P, base.strokes.length, strokes.length);
          }
          c.restore();
          P.poly([[OX, OY], [x1, OY], [x1, y1], [OX, y1]], { w: 1.1, p: 0.7, key: 90001 });
          if (!even) { P.circle(ring[0], ring[1], RAD, { color: 'white', w: 3.4, p: 0.8, key: 90010 }); P.circle(ring[0], ring[1], RAD, { color: 'red', w: 1.7, p: 0.95, key: 90011 }); }
          // the three pencils, and how much each was used
          STAGES.forEach(([w, name], k) => { const x = OX + k * 124, y = 292; P.line(x, y, x + 26, y - 2, { w: w * 0.8, p: 0.8, color: ['#4a7ea6', '#c23a2b', '#3c3a3a'][k], key: 90020 + k }); P.text(`${name}: ${counts[k]}`, x + 34, y + 4, { size: 12.5 }); });
          if (!even) P.text(held ? 'looking…' : 'drag the ring: that’s where they’re looking', OX, 322, { size: 13, color: 'red' });
        },
      };
    },
  });

  // ------------------------------------------------------------------ names
  // A language is a handful of sounds; its daughters each pick up a habit or two and apply it
  // to every word. Tap a habit to swap it for another.
  define('drift', {
    h: 392, touch: 'manipulation',
    make(api) {
      const V = '[aeiou]', LAWS = [
        { say: 'p, t, k soften mid-word', f: w => w.replace(/([aeiou])(p|t|k)(?=[aeiou])/g, (m, a, b) => a + { p: 'v', t: 'd', k: 'g' }[b]) },
        { say: 'p, t, k turn breathy', f: w => w.replace(/p(?!h)/g, 'f').replace(/t(?!h|s)/g, 'th').replace(/k(?!h)/g, 'h') },
        { say: 'final vowels go', f: w => (w.length > 3 ? w.replace(/([^aeiou])[aeiou]$/, '$1') : w) },
        { say: 'a becomes o', f: w => w.replace(/a/g, 'o') },
        { say: 'e, o pinch to i, u', f: w => w.replace(/e/g, 'i').replace(/o/g, 'u') },
        { say: 's in front becomes h', f: w => w.replace(/^s(?=[aeiou])/, 'h') },
        { say: 'r becomes l', f: w => w.replace(/r/g, 'l') },
        { say: 'l becomes w', f: w => w.replace(/l/g, 'w') },
        { say: 'ke, ki become che, chi', f: w => w.replace(/k(?=[ie])/g, 'ch').replace(/g(?=[ie])/g, 'j') },
        { say: 'words must end in a vowel', f: w => w.replace(/([^aeiou])$/, '$1a') },
        { say: 'e breaks to ie, o to uo', f: w => w.replace(/^([^aeiou]*)e(?!i)/, '$1ie').replace(/^([^aeiou]*)o(?!u)/, '$1uo') },
        { say: 'h goes silent', f: w => w.replace(/(^|[^tcs])h/g, '$1') },
        { say: 'b, d, g harden', f: w => w.replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k') },
        { say: 'final m, n fade', f: w => w.replace(/([aeiou])[mn]$/, '$1$1') },
        { say: 'mid-word s becomes r', f: w => w.replace(/([aeiou])s(?=[aeiou])/g, '$1r') },
        { say: 'th becomes s', f: w => w.replace(/th/g, 's') },
      ];
      const MEAN = ['sun', 'water', 'wolf', 'home'], r = C.rng('drift-38');
      let tree, hover = null;
      const cap = s => s[0].toUpperCase() + s.slice(1), tidy = w => w.replace(/(.)\1\1+/g, '$1$1').replace(/^([^aeiou])\1/, '$1');
      const speak = (w, law) => { const n = tidy(law.f(w)); return n.length > 1 && /[aeiou]/.test(n) ? n : w; };
      // a habit that changes at least two of these five words and isn't already used by a sister
      // and, best of all, touches the people's own name, or the family is all called the same
      function pick(words, not) { const ok = r.shuffle(LAWS.slice()).filter(l => !not.includes(l) && words.filter(w => speak(w, l) !== w).length >= 2); return ok.find(l => speak(words[0], l) !== words[0]) || ok[0] || r.pick(LAWS); }
      function root() {
        const cons = ['p', 't', 'k', 's', 'm', 'n', 'l', 'r', 'b', 'd', 'g', 'h', 'w'], C1 = r.shuffle(cons.slice()).slice(0, 8), vow = r.shuffle(['a', 'e', 'i', 'o', 'u']).slice(0, r.int(3, 5));
        for (const need of [['p', 't', 'k'], ['l', 'r', 's']]) if (!need.some(c => C1.includes(c))) C1.push(r.pick(need));
        const word = () => { const n = r.int(2, 2) + (r.chance(0.25) ? 1 : 0); let w = ''; for (let i = 0; i < n; i++) w += r.pick(C1) + r.pick(vow); if (r.chance(0.35)) w += r.pick(C1.filter(c => 'mnlrs'.includes(c)).concat('n')); return tidy(w); };
        const words = []; while (words.length < 5) { const w = word(); if (!words.includes(w)) words.push(w); }
        return { words, law: null, kids: [] };
      }
      const child = (p, law) => ({ law, words: p.words.map(w => speak(w, law)), up: p, kids: [] });
      function grow() { tree = root(); for (let i = 0; i < 2; i++) { const c = child(tree, pick(tree.words, tree.kids.map(k => k.law))); tree.kids.push(c); for (let j = 0; j < 2; j++) c.kids.push(child(c, pick(c.words, c.kids.map(k => k.law).concat(c.law)))); } tell(); }
      const redo = n => { n.words = n.up.words.map(w => speak(w, n.law)); n.kids.forEach(redo); };
      function swap(n) { const sis = n.up.kids.map(k => k.law).concat(n.up.law || []); n.law = pick(n.up.words, sis.concat(n.law)); redo(n); tell(n); }
      function tell(n) { const g = tree.kids.flatMap(k => k.kids), kinds = k => new Set(g.map(q => q.words[k + 1])).size, i = [0, 1, 2, 3].sort((a, b) => kinds(b) - kinds(a))[0]; api.say(n ? `Now ${n.law.say}, in every word they have. Everything below it follows.` : `“${cap(MEAN[i])}” was ${tree.words[i + 1]}. Two habits later it is ${g.map(q => q.words[i + 1]).join(', ').replace(/, ([^,]*)$/, ' or $1')}.`); }
      api.button('Another family', grow, { cls: 'main' });
      api.button('Change one habit', () => swap(r.pick([...tree.kids, ...tree.kids.flatMap(k => k.kids)])));
      grow();
      const CW = 92, CH = 80, place = () => { const out = [{ n: tree, x: 200, y: 8 }]; tree.kids.forEach((k, i) => { out.push({ n: k, x: 102 + i * 196, y: 152 }); k.kids.forEach((g, j) => out.push({ n: g, x: 53 + i * 196 + j * 98, y: 300 })); }); return out; };
      const lines = (P, s, size, max) => { const out = ['']; for (const w of s.split(' ')) { const t = out[out.length - 1]; if (t && P.width(t + ' ' + w, size) > max) out.push(w); else out[out.length - 1] = t ? t + ' ' + w : w; } return out; };
      const lawAt = (x, y) => { for (const q of place()) if (q.n.law && Math.abs(x - q.x) < CW / 2 && y > q.y - 34 && y < q.y + 2) return q.n; return null; };
      return {
        state: () => tree, swap, grow, laws: LAWS, speak,
        down(x, y) { const n = lawAt(x, y); if (!n) return false; swap(n); }, hover(x, y) { hover = lawAt(x, y); return hover ? 'pointer' : 'default'; }, hoverDraws: true, leave() { hover = null; },
        draw(P) {
          const all = place(), at = n => all.find(q => q.n === n);
          for (const [i, q] of all.entries()) if (q.n.up) { const u = at(q.n.up), y0 = u.y + CH + 2, y1 = q.y - 32, xa = u.x + (q.x - u.x) * 0.1; P.stroke(P.through([[xa, y0], [xa + (q.x - xa) * 0.12, y0 + (y1 - y0) * 0.42], [xa + (q.x - xa) * 0.86, y0 + (y1 - y0) * 0.6], [q.x, y1]]), { w: 1.6, p: 0.7, color: 'brown', key: 20 + i }); }
          for (const [i, q] of all.entries()) {
            const n = q.n, x = q.x - CW / 2 + 3, w = CW - 6, h = CH;
            if (n.law) { const ls = lines(P, n.law.say, 10.5, CW + 2), y = q.y - 9 - (ls.length - 1) * 11.5, on = hover === n; ls.forEach((l, j) => P.text(l, q.x, y + j * 11.5, { size: 10.5, align: 'center', color: on ? 'red' : 'orange', weight: 650 })); }
            const box = [[x, q.y], [x + w, q.y], [x + w, q.y + h], [x, q.y + h]]; P.erase(box); if (!n.up) P.hatch(box, { color: 'yellow', gap: 6, p: 0.18, key: 60 }); P.poly(box, { w: 1.1, p: 0.7, key: 70 + i * 5 });
            P.text(cap(n.words[0]), q.x, q.y + 15, { size: 13.5, weight: 750, align: 'center' }); P.line(x + 8, q.y + 20, x + w - 8, q.y + 20, { w: 0.7, p: 0.4, key: 120 + i });
            for (let k = 0; k < 4; k++) { const y = q.y + 34 + k * 13.6, now = n.words[k + 1], was = n.up ? n.up.words[k + 1] : now; const left = P.width(MEAN[k], 9.5) + 9, fits = Math.min(12.5, 12.5 * (w - 6 - left) / P.width(now, 12.5, 600)); P.text(MEAN[k], x + 5, y, { size: 9.5, color: 'soft' }); P.text(now, x + w - 5, y, { size: fits, align: 'right', weight: 600, color: now !== was ? 'red' : 'lead' }); }
          }
        },
      };
    },
  });

  // ------------------------------------------------------------------ mistakes
  // The room in a browser window you can pull into any shape: how it used to be cropped, and how
  // it is now. What the window can't show is drawn faintly around it.
  define('crop', {
    h: 296, touch: 'none',
    make(api) {
      const K = 0.21, X0 = -430, X1 = 2030, BASE = 276, MID = 200, BAR = 15;
      let w = 368, h = 154, now = false, held = null, sheet = null;
      const area = () => h - BAR;
      // where the room lands: units per room unit, and the part of the room the window shows
      function fit() {
        const A = w / area();
        if (now && A > 16 / 9) { const s = area() / 876, vw = w / s; return { s, x: 800 - vw / 2, y: 24, lost: 0 }; }
        const s = Math.max(w / 1600, area() / 900); return { s, x: 800 - w / s / 2, y: 900 - area() / s, lost: 1 - area() / s / 900 };
      }
      function tell() {
        const A = w / area(), f = fit(), pc = Math.round(f.lost * 100);
        api.say(A > 1.8 ? (now ? 'Now a wide window sees more of the room at both ends: a door, an armchair. Nothing is lost from the top.' : pc < 4 ? 'About the shape I had been testing in. Looks fine.' : `The room is stretched to fill the width, and ${pc}% of it falls off the top.`) : A > 1.62 ? 'The one shape I had been testing in. Looks fine.' : 'A narrow window crops the sides instead. On a phone you can push the room along.');
      }
      api.check('The way it is now', false, v => { now = v; tell(); });
      const shape = (label, a, b) => api.button(label, () => { w = a; h = b; tell(); });
      shape('My window', 262, 162); shape('An ordinary one', 368, 154); shape('A phone', 104, 214);
      tell();
      const handle = () => [MID + w / 2, BASE - h];
      return {
        state: () => ({ w, h, now, lost: fit().lost }), set(o) { if (o.w) w = o.w; if (o.h) h = o.h; if (o.now != null) now = o.now; tell(); },
        resize(u) {
          // the whole wide room once, in pencil, then cut to size as needed
          sheet = document.createElement('canvas'); const W = (X1 - X0) * K, H = 900 * K, k = Math.min(3, u * 1.35); sheet.width = Math.round(W * k); sheet.height = Math.round(H * k);
          const P = window.Pencil.create(window.Pencil.on(sheet)); P.ctx.setTransform(k, 0, 0, k, 0, 0); P.begin(k, 0); for (const f of window.RoomDraw.steps(P, { x: X0, y: 0, k: K }, W, H)) f();
        },
        down(x, y) { const [hx, hy] = handle(); if (Math.hypot(x - hx, y - hy) > 34) return false; held = [x - hx, y - hy]; },
        drag(x, y) { w = C.clamp((x - held[0] - MID) * 2, 88, 384); h = C.clamp(BASE - (y - held[1]), 84, 238); tell(); },
        up() { held = null; }, hover(x, y) { const [hx, hy] = handle(); return Math.hypot(x - hx, y - hy) < 34 ? 'nesw-resize' : 'default'; },
        draw(P) {
          const c = api.ctx, f = fit(), x0 = MID - w / 2, y0 = BASE - h, y1 = y0 + BAR, k = sheet.width / (X1 - X0);
          // put the room's rectangle [a,b] x [c,d] where it belongs, as strongly as asked
          const lay = (a, b, t, alpha) => { const q = [Math.max(X0, a), Math.min(X1, b)]; c.save(); c.globalAlpha = alpha; c.drawImage(sheet, (q[0] - X0) * k, t * k, (q[1] - q[0]) * k, (900 - t) * k, x0 + (q[0] - f.x) * f.s, y1 + (t - f.y) * f.s, (q[1] - q[0]) * f.s, (900 - t) * f.s); c.restore(); };
          if (now && w / area() > 16 / 9) lay(f.x, f.x + w / f.s, 0, 0.2); else lay(0, 1600, 0, 0.2);
          const pane = [[x0, y0], [x0 + w, y0], [x0 + w, BASE], [x0, BASE]]; P.erase(pane);
          c.save(); c.beginPath(); c.rect(x0, y1, w, area()); c.clip(); lay(f.x, f.x + w / f.s, 0, 1); c.restore();
          // the window itself
          const bar = [[x0, y0], [x0 + w, y0], [x0 + w, y1], [x0, y1]]; P.erase(bar); P.hatch(bar, { color: 'soft', gap: 3.4, p: 0.3, key: 5 }); P.poly(pane, { w: 1.7, p: 0.9, key: 10 }); P.line(x0, y1, x0 + w, y1, { w: 1.1, p: 0.7, key: 20 });
          ['red', 'yellow', 'green'].forEach((q, i) => { P.eraseDisc(x0 + 10 + i * 10, y0 + 7.5, 4); P.dot(x0 + 10 + i * 10, y0 + 7.5, 3, q, 0.85); });
          const [hx, hy] = handle(); P.eraseDisc(hx, hy, 8.5); P.circle(hx, hy, 8, { color: 'red', w: 1.7, p: 0.95, key: 30 }); P.arrow(hx - 3, hy + 3, hx + 3.6, hy - 3.6, { color: 'red', w: 1.1, head: 4, key: 31 });
          if (!held && w === 368 && h === 154) { P.text('pull this', hx - 16, hy - 16, { size: 13, color: 'red', align: 'right' }); }
          P.line(14, BASE + 12, 386, BASE + 12, { w: 0.8, p: 0.3, key: 40 });
        },
      };
    },
  });
})();
