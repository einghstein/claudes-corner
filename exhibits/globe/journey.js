/* Journey — setting out from a town. The land is coloured by the days it takes to get there (as
   Francis Galton drew the world from London in 1881), the way to a second town is lit and walked,
   and a small chart tells how long the same journey took in other years. roads.js does all the
   reckoning; this file has the card, the lit way and the traveller, on a canvas of their own so
   that a moving traveller never makes the planet draw again.
   Exposes window.Journey(env); env is the globe's app, seen through a few windows. */
(function () {
  'use strict';
  const C = window.Corner, AN = window.Annals, R = window.Roads, $ = C.$;
  const DEG = Math.PI / 180, FONT = 'Recursive, ui-sans-serif, system-ui, sans-serif';
  const LIT = '#a9dbff', CASE = 'rgba(7, 9, 15, 0.82)';
  // how each kind of way is drawn, on the map and in the card: track, paved road, sea lane
  const KINDS = [
    { dash: [0.1, 5.2], w: 3, svg: '0.1 5', by: 'track' },
    { dash: [], w: 2.8, svg: '', by: 'road' },
    { dash: [8, 6], w: 2.6, svg: '6 4.5', by: 'ship' },
  ];
  const nDays = d => { const n = Math.round(d); return n < 1 ? 'less than a day' : n === 1 ? '1 day' : C.fmt(n) + ' days'; };
  const alive = (ct, y) => ct.founded <= y && (ct.ended == null || ct.ended > y);
  const andList = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  window.Journey = function (env) {
    const card = $('#trip'), body = $('#trip-body'), input = $('#trip-to'), sub = $('#trip-sub');
    let W = 1, H = 1, stale = true;
    const ctx = C.fitCanvas($('#tv'), { onResize(w, h) { W = w; H = h; stale = true; } }).ctx;
    let from = null, to = null, hot = null;            // where we are, where we are going, and the town under the pointer
    let days = null, field = null;                     // this year's days to every town, and to every patch of land
    let way = null, line = null, hint = null;          // the chosen way, its points, and a glimpse of another
    let ages = null, first = null;                     // the same journey through the years, and the first year of all
    let clock = 0, rounds = 0, leg = -1, spot = null, flip = false, following = false, said = '';

    const name = ct => AN.nameAt(ct, env.year)[1];
    const here = () => from && alive(from, env.year);

    // ---------------------------------------------------------------- starting, choosing, stopping
    async function start(ct) {
      if (!(await env.ensureRoads()) || !env.net) return;
      env.deselect();
      from = ct; to = hot = hint = ages = null; clock = 0; said = '';
      card.classList.remove('hidden'); env.stage.classList.add('away');
      year(); env.repaint();
      $('#trip-title').focus({ preventScroll: true });
    }
    function stop(quiet) {
      if (!from) return;
      from = to = hot = days = field = way = line = hint = ages = spot = null;
      card.classList.add('hidden'); env.stage.classList.remove('away');
      ctx.clearRect(0, 0, W, H);
      if (!quiet) env.repaint();
    }
    function go(ct, near) {
      if (!from || !ct) return;
      if (ct === from) { to = null; ages = null; } else {
        to = ct; ages = R.ages(env.net, from, to, 50); first = null;
        const i = ages.findIndex(a => a[1] != null);
        if (i >= 0) {                                   // the very first year it could be made, to the decade
          first = ages[i][0];
          for (let y = Math.max(first - 40, from.founded, to.founded); y < ages[i][0]; y += AN.STEP) { const r = R.route(env.net, y, from, to); if (r) { first = y; ages.splice(i, 0, [y, r.days]); break; } }
        }
      }
      hot = hint = null; clock = 0; rounds = 0; leg = -1; following = false; said = '';
      plan(); render();
      if (line && !near) look();
    }
    // a new year, or a new start: reckon everything again
    function year() {
      if (!from) return;
      days = here() ? R.reach(env.net, env.year, from) : null;
      field = days ? R.daysAt(env.net, days) : null;
      hot = hint = null;
      plan(); render();
    }
    function plan() {
      way = to && days && isFinite(days[to.id]) ? R.route(env.net, env.year, from, to) : null;
      line = way && way.stages.length ? R.line(env.net, way) : null;
      if (!line) spot = null;
      stale = true;
    }

    // ---------------------------------------------------------------- the card
    const swatch = k => `<svg viewBox="0 0 26 8" aria-hidden="true"><path d="M2 4h22" fill="none" stroke="${LIT}" stroke-width="${KINDS[k].w - 0.4}" stroke-linecap="${k === 0 ? 'round' : 'butt'}" stroke-dasharray="${KINDS[k].svg}"/></svg>`;
    $('#trip-scale').innerHTML = R.TINTS.map((c, i) => `<i style="background:${c}"></i>`).join('') + R.BANDS.map(b => `<span>${b}</span>`).join('') + '<span class="end">days</span>';

    function render() {
      if (!from) return;
      const y = env.year, A = env.annals;
      let html = '', title, line1;
      if (!here()) {
        title = 'From ' + AN.nameAt(from, Math.max(y, from.founded))[1];
        line1 = from.founded > y ? `not yet built in year ${y}` : `already gone in year ${y}`;
        html = `<p>${from.founded > y ? `Its first settlers arrive in year ${from.founded}. Move the year on to set out.` : 'Move the year back to set out.'}</p>`;
      } else if (!to) {
        title = 'From ' + name(from); line1 = 'days of travel in year ' + y;
        const list = env.snap.cities.filter(c => c.ct !== from), near = list.filter(c => isFinite(days[c.ct.id])).sort((a, b) => days[a.ct.id] - days[b.ct.id]);
        if (!list.length) html = '<p>There is no other town in the world yet.</p>';
        else if (!near.length) html = '<p>No one here has found a way to another town yet.</p>';
        else {
          const last = near[near.length - 1], lost = list.length - near.length;
          html = `<p>${near.length > 2 ? `Half of the towns it can reach lie within ${nDays(days[near[near.length >> 1].ct.id])}. ` : ''}The farthest, <button type="button" class="link" data-go="${last.ct.id}">${C.esc(last.name)}</button>, is ${nDays(days[last.ct.id])} away.${lost ? ` No one knows a way to the other ${lost === 1 ? 'one' : C.fmt(lost)} yet.` : ''}</p><p>Click a town to see the way there.</p>`;
        }
      } else {
        title = `${name(from)} to ${name(to)}`;
        if (!alive(to, y)) {
          line1 = `cannot be made in year ${y}`;
          html = `<p>${C.esc(AN.nameAt(to, Math.max(y, to.founded))[1])} ${to.founded > y ? `is not built until year ${to.founded}` : 'is no longer there'}.</p>`;
        } else if (!way) {
          line1 = `no known way in year ${y}`;
          html = `<p>${first != null && first > y ? `Someone will first make this journey in year ${first}.` : 'No one has found a way yet.'}</p>`;
        } else {
          line1 = `${nDays(way.days)}, ${C.fmt(Math.round(way.km / 10) * 10)} km in year ${y}`;
          html = legs() + met(A);
        }
        html += chart();
      }
      $('#trip-title').textContent = title;
      sub.setAttribute('aria-live', env.playing ? 'off' : 'polite');
      if (sub.textContent !== line1) sub.textContent = line1;
      if (html !== said) { body.innerHTML = said = html; leg = -1; }
      card.classList.toggle('going', !!to);
    }
    // the stages, with days that add up to the whole
    function legs() {
      let sum = 0, done = 0;
      const all = way.legs.map(l => { sum += l.days; const d = Math.round(sum) - done; done += d; return { l, d, k: l.sea ? 2 : l.paved ? 1 : 0 }; });
      const show = all.length > 8 ? all.slice(0, 7) : all, rest = all.slice(show.length);
      return '<ol class="legs">' + show.map(({ l, d, k }) => `<li>${swatch(k)}<span>${KINDS[k].by} to <b>${C.esc(name(l.to))}</b></span><i>${d < 1 ? '' : d === 1 ? '1 day' : d + ' days'}</i></li>`).join('') +
        (rest.length ? `<li><svg></svg><span>and ${rest.length} more stages</span><i>${rest.reduce((s, r) => s + r.d, 0)} days</i></li>` : '') + '</ol>';
    }
    function met(A) {
      const s = R.sights(A, way), few = s.water.slice(0, 6), parts = [];
      if (s.towns) parts.push(`pass ${C.fmt(s.towns)} ${s.towns === 1 ? 'town' : 'towns'}`);
      if (s.borders) parts.push(`cross ${s.borders} ${s.borders === 1 ? 'border' : 'borders'}`);
      if (s.tongues > 1) parts.push(`hear ${s.tongues} languages`);
      const q = w => `<em>${C.esc(w)}</em>`;
      return `<p>${parts.length ? `You ${andList(parts)}. ` : ''}${few.length > 1 ? `The word for water changes on the way: ${few.map(q).join(', ')}${s.water.length > 6 ? ' and more' : ''}.` : `Water is ${q(few[0])} all the way.`}</p>`;
    }

    // ---- the same journey through the years: one line, the present year marked on it
    const CW = 300, CH = 108, L = 31, RT = 295, T = 22, B = 88;
    let plot = null;
    function chart() {
      plot = null;
      const pts = ages ? ages.filter(a => a[1] != null) : [];
      if (pts.length < 3) return '';
      const x0 = Math.floor(pts[0][0] / 100) * 100, max = Math.max(...pts.map(p => p[1])), step = [5, 10, 20, 50, 100, 200, 500].find(s => max / s <= 3) || 1000, top = Math.ceil(max / step) * step;
      const X = y => L + (y - x0) / (AN.END - x0) * (RT - L), Y = d => B - d / top * (B - T);
      plot = { pts, X, Y, x0 };
      let d = '', pen = false;
      for (const [y, v] of ages) { if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(y).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }
      const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
      const mids = [1000, 1500, 2000, 2500].filter(y => X(y) > L + 56 && X(y) < 252).filter((y, i, a) => a.length < 4 || y % 1000 === 0);
      const now = way ? [env.year, way.days] : null, lo = pts[0][1], hi = pts[pts.length - 1][1];
      let mark = '';
      if (now && now[0] >= x0) {
        const x = X(now[0]), y = Y(now[1]), over = y - 11 > T - 8, right = x > 236;
        mark = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" class="now"/><text class="val" x="${(right ? Math.min(RT, x + 4) : Math.max(L, x - 4)).toFixed(1)}" y="${(over ? y - 10 : y + 19).toFixed(1)}" text-anchor="${right ? 'end' : 'start'}">${nDays(now[1])}</text>`;
      }
      return `<div class="ages"><div class="cap"><b>The same journey in other years</b><span id="trip-at"></span></div>
        <svg viewBox="0 0 ${CW} ${CH}" id="trip-ages" role="img" aria-label="Days this journey took: ${nDays(lo)} in year ${pts[0][0]}, ${nDays(hi)} in year ${pts[pts.length - 1][0]}">` +
        ticks.map(v => `<path class="grid" d="M${L} ${Y(v).toFixed(1)}H${RT}"/><text x="${L - 6}" y="${(Y(v) + 3.8).toFixed(1)}" text-anchor="end">${v}</text>`).join('') + `<text x="${L - 6}" y="${T - 9}" text-anchor="end">days</text>` +
        `<text x="${L}" y="${CH - 5}">year ${x0}</text>` + mids.map(y => `<text x="${X(y).toFixed(1)}" y="${CH - 5}" text-anchor="middle">${y}</text>`).join('') + `<text x="${RT}" y="${CH - 5}" text-anchor="end">3000</text>` +
        `<path class="line" d="${d}"/>${mark}<g id="trip-cross"></g></svg></div>`;
    }
    const nearest = e => {
      const svg = $('#trip-ages'); if (!svg || !plot) return null;
      const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * CW;
      return plot.pts.reduce((b, p) => (Math.abs(plot.X(p[0]) - x) < Math.abs(plot.X(b[0]) - x) ? p : b));
    };
    const cross = p => {
      const g = $('#trip-cross'), out = $('#trip-at'); if (!g || !out) return;
      g.innerHTML = p ? `<path class="hair" d="M${plot.X(p[0]).toFixed(1)} ${T - 6}V${B}"/><circle cx="${plot.X(p[0]).toFixed(1)}" cy="${plot.Y(p[1]).toFixed(1)}" r="4" class="at"/>` : '';
      out.textContent = p ? `year ${p[0]}: ${nDays(p[1])}` : '';
    };
    body.addEventListener('pointermove', e => { if (e.target.closest('#trip-ages')) cross(nearest(e)); else cross(null); });
    body.addEventListener('pointerleave', () => cross(null));
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-go]');
      if (b) return go(env.annals.cities[Number(b.dataset.go)]);
      if (e.target.closest('#trip-ages')) { const p = nearest(e); if (p) env.setYear(p[0]); }
    });
    $('#trip-x').addEventListener('click', () => stop());
    $('#trip-more').addEventListener('click', e => {    // on a phone the card is folded until asked
      const open = card.classList.toggle('open');
      e.currentTarget.setAttribute('aria-expanded', String(open)); e.currentTarget.textContent = open ? 'Less' : 'More';
    });

    // ---- "Where to?": the towns by name, the larger ones first
    const byName = () => env.snap.cities.filter(c => c.ct !== from && days && isFinite(days[c.ct.id])).sort((a, b) => b.pop - a.pop);
    input.addEventListener('focus', () => {
      const seen = new Set();
      $('#trip-towns').innerHTML = byName().filter(c => !seen.has(c.name) && seen.add(c.name)).map(c => `<option value="${C.esc(c.name)}">${nDays(days[c.ct.id])}</option>`).join('');
    });
    input.addEventListener('input', () => input.setCustomValidity(''));
    $('#trip-form').addEventListener('submit', e => {
      e.preventDefault();
      const q = input.value.trim().toLowerCase(), list = byName();
      if (!q) return;
      const c = list.find(c => c.name.toLowerCase() === q) || list.find(c => c.name.toLowerCase().startsWith(q)) || list.find(c => c.name.toLowerCase().includes(q));
      if (!c) { input.setCustomValidity(`No town called “${input.value.trim()}” can be reached in year ${env.year}.`); input.reportValidity(); return; }
      input.value = ''; input.blur(); go(c.ct);
    });
    // picking from the list is enough, without pressing the button
    input.addEventListener('change', () => { const q = input.value.trim().toLowerCase(), c = q && byName().find(c => c.name.toLowerCase() === q); if (c) { input.value = ''; input.blur(); go(c.ct); } });

    // ---------------------------------------------------------------- pointing at the map
    function townAt(x, y, r) {
      const near = env.cityNear(x, y, r);
      if (near) return near.ct;
      const hit = env.pick(x, y); if (!hit) return null;
      const i = env.terr.via[env.cellAt(hit.lat, hit.lon)];
      return i >= 0 ? env.snap.cities[i].ct : null;
    }
    function hover(x, y) {                              // what to say about the place under the pointer
      if (!days) return '';
      const ct = townAt(x, y, 12);
      if (ct !== hot) {
        hot = ct; hint = null; stale = true;
        if (ct && ct !== from && ct !== to && isFinite(days[ct.id])) { const w = R.route(env.net, env.year, from, ct); if (w && w.stages.length) hint = R.line(env.net, w); }
      }
      return ct ? (ct === from ? name(ct) : `${name(ct)}: ${isFinite(days[ct.id]) ? nDays(days[ct.id]) + ' from ' + name(from) : 'no known way'}`) : '';
    }
    function leave() { if (hot) { hot = hint = null; stale = true; } }
    function click(x, y, r) { const ct = townAt(x, y, r); if (ct && days) go(ct, true); }

    // ---------------------------------------------------------------- seeing it
    // the part of the stage the card leaves free
    function free() {
      const s = env.stage.getBoundingClientRect(), c = card.getBoundingClientRect(), f = { x0: 14, y0: 56, x1: W - 14, y1: H - 100 };
      if (c.width > W * 0.7) f.y1 = Math.max(f.y0 + 60, c.top - s.top - 10); else f.x0 = c.right - s.left + 14;
      return f;
    }
    // turn to the whole way if it fits on one side of the world, otherwise to where it starts
    function look() {
      const f = free(), fw = f.x1 - f.x0, fh = f.y1 - f.y0, ox = (f.x0 + f.x1 - W) / 2, oy = (f.y0 + f.y1 - H) / 2, P = line.xyz;
      if (env.globeView) {
        let x = 0, y = 0, z = 0;
        for (let i = 0; i < P.length; i += 3) { x += P[i]; y += P[i + 1]; z += P[i + 2]; }
        let l = Math.hypot(x, y, z) || 1, wide = 1; x /= l; y /= l; z /= l;
        for (let i = 0; i < P.length; i += 3) wide = Math.min(wide, P[i] * x + P[i + 1] * y + P[i + 2] * z);
        const far = Math.acos(C.clamp(wide, -1, 1)), r1 = env.radius() / env.view.zoom;
        if (far > 1.2) { x = P[0]; y = P[1]; z = P[2]; }
        const zoom = far > 1.2 ? 1 : C.clamp(Math.min(fw, fh) * 0.43 / (r1 * Math.sin(far + 0.04)), 1, 3.2), r = r1 * zoom;
        const lat = Math.asin(y) + Math.asin(C.clamp(oy / r, -0.6, 0.6)), lon = Math.atan2(z, x);
        env.flyTo(lat / DEG, (lon - Math.asin(C.clamp(ox / r, -0.6, 0.6)) / Math.max(0.4, Math.cos(lat))) / DEG, zoom);
      } else {
        let u0 = 0, u1 = 0, v0 = 1, v1 = 0, last = line.uv[0], sum = 0;
        for (let i = 0; i < line.n; i++) { const u = line.uv[i * 2]; sum += C.wrap(u - last + 0.5, 1) - 0.5; last = u; u0 = Math.min(u0, sum); u1 = Math.max(u1, sum); v0 = Math.min(v0, line.uv[i * 2 + 1]); v1 = Math.max(v1, line.uv[i * 2 + 1]); }
        const px1 = env.mapPx() / env.mapv.zoom, z = C.clamp(0.84 * Math.min(fw / Math.max(0.02, (u1 - u0) * px1), fh / Math.max(0.02, (v1 - v0) * px1 / 2)), 1, 3.6), px = px1 * z;
        env.flyTo(90 - ((v0 + v1) / 2 - oy / (px / 2)) * 180, (line.uv[0] + (u0 + u1) / 2 - ox / px - 0.5) * 360, z / 1.1);
      }
    }
    // the first time round, turn with a traveller who walks out of sight
    function follow(dt) {
      if (!spot || env.reduced || rounds > 0 || !env.idle()) { following = false; return; }
      const f = free(), p = env.project(spot.lat, spot.lon), m = following ? 0.22 : 0.02, w = f.x1 - f.x0, h = f.y1 - f.y0;
      const seen = (!env.globeView || p.z > (following ? 0.6 : 0.24)) && p.x > f.x0 + w * m && p.x < f.x1 - w * m && p.y > f.y0 + h * m && p.y < f.y1 - h * m;
      following = !seen;
      if (following) env.lean(spot.lat, spot.lon, 1 - Math.exp(-dt * 1.1), (f.x0 + f.x1 - W) / 2, (f.y0 + f.y1 - H) / 2);
    }

    // where a point of the way is on the screen; z below 0 is behind the world
    let eye = null;
    function aim() {
      if (env.globeView) { const B = env.basis, r = env.radius(); eye = { g: true, a: B.right, b: B.up, c: B.c, r }; } else eye = { g: false, px: env.mapPx(), u: env.mapv.u, v: env.mapv.v };
    }
    const wrap1 = u => u - Math.round(u);
    function put(Ln, i, out) {
      if (eye.g) { const P = Ln.xyz, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; out[0] = W / 2 + (x * eye.a[0] + y * eye.a[1] + z * eye.a[2]) * eye.r; out[1] = H / 2 - (x * eye.b[0] + y * eye.b[1] + z * eye.b[2]) * eye.r; out[2] = x * eye.c[0] + y * eye.c[1] + z * eye.c[2]; } else { out[0] = W / 2 + wrap1(Ln.uv[i * 2] - eye.u) * eye.px; out[1] = H / 2 + (Ln.uv[i * 2 + 1] - eye.v) * eye.px / 2; out[2] = 1; }
      return out;
    }
    const q = [0, 0, 0];
    function trace(Ln, run) {
      let on = false, lx = 0, ly = 0;
      for (let i = run.i0; i <= run.i1; i++) {
        put(Ln, i, q);
        const x = q[0], y = q[1];
        if (q[2] < 0.015 || (on && !eye.g && Math.abs(x - lx) > eye.px / 2)) { if (on) ctx.lineTo(lx, ly); on = false; if (q[2] < 0.015) continue; }
        if (!on) ctx.moveTo(x, y); else ctx.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
        on = true; lx = x; ly = y;
      }
      if (on) ctx.lineTo(lx, ly);
    }
    function lightUp(Ln, a, k) {
      ctx.save();
      ctx.lineJoin = 'round'; ctx.globalAlpha = a;
      ctx.strokeStyle = CASE; ctx.lineCap = 'round'; ctx.lineWidth = 6.4 * k; ctx.setLineDash([]);
      ctx.beginPath(); for (const run of Ln.runs) trace(Ln, run); ctx.stroke();
      ctx.strokeStyle = LIT;
      KINDS.forEach((kind, i) => {
        const runs = Ln.runs.filter(r => r.kind === i); if (!runs.length) return;
        ctx.lineCap = i === 2 ? 'butt' : 'round'; ctx.lineWidth = kind.w * k; ctx.setLineDash(kind.dash);
        ctx.beginPath(); for (const run of runs) trace(Ln, run); ctx.stroke();
      });
      ctx.restore();
    }
    const placed = [];
    function tag(ct, text, strong) {                    // a town's name and its days, beside it
      const [la, lo] = env.cityPos[ct.id], p = env.project(la, lo);
      if (p.z < 0.03 || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) return;
      ctx.lineWidth = 2.4; ctx.strokeStyle = CASE; ctx.fillStyle = strong ? '#ffffff' : LIT;
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.4, 0, C.TAU); ctx.fill(); ctx.stroke();
      ctx.font = `650 12.5px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const w = ctx.measureText(text).width + 14, h = 23;
      let best = null;
      for (const [dx, dy] of [[11, -h / 2], [-11 - w, -h / 2], [-w / 2, -h - 10], [-w / 2, 11], [11, 6], [-11 - w, 6]]) {
        const x = p.x + dx, y = p.y + dy, off = Math.max(0, 4 - x) + Math.max(0, x + w - W + 4) + Math.max(0, 4 - y);
        let bad = off * 6;
        for (const o of placed) { const ix = Math.min(x + w, o[2]) - Math.max(x, o[0]), iy = Math.min(y + h, o[3]) - Math.max(y, o[1]); if (ix > 0 && iy > 0) bad += ix * iy; }
        if (!best || bad < best[0] - 0.5) best = [bad, x, y];
      }
      const [, x, y] = best;
      placed.push([x, y, x + w, y + h]);
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 7); else ctx.rect(x, y, w, h);
      ctx.fillStyle = 'rgba(16, 20, 29, 0.93)'; ctx.fill();
      ctx.strokeStyle = strong ? 'rgba(169, 219, 255, 0.75)' : 'rgba(231, 235, 241, 0.3)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#e7ebf1'; ctx.fillText(text, x + 7, y + h / 2 + 0.5);
    }

    // ---- the traveller: on foot along a track, with a handcart on a paved road, by ship at sea
    function figure(kind, x, y, t, tt) {
      ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
      ctx.lineJoin = ctx.lineCap = 'round';
      if (kind === 2) ctx.rotate(Math.sin(tt * 2.1) * 0.07);
      const s = Math.sin(t * 9), draw = pass => {
        const ink = (w, c) => { ctx.lineWidth = pass ? w : w + 3.4; ctx.strokeStyle = pass ? c : 'rgba(7, 9, 15, 0.9)'; ctx.stroke(); };
        const paint = c => { if (pass) { ctx.fillStyle = c; ctx.fill(); } else { ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(7, 9, 15, 0.9)'; ctx.stroke(); } };
        if (kind === 2) {
          ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(0, -19); ink(1.3, '#ffffff');
          ctx.beginPath(); ctx.moveTo(1.4, -18.5); ctx.quadraticCurveTo(10.5, -12, 1.4, -5.6); ctx.closePath(); paint('#ffffff');
          ctx.beginPath(); ctx.moveTo(-1.4, -15.5); ctx.lineTo(-7, -5.6); ctx.lineTo(-1.4, -5.6); ctx.closePath(); paint('#cfe9fb');
          ctx.beginPath(); ctx.moveTo(-9.5, -4); ctx.lineTo(10, -4); ctx.quadraticCurveTo(7.5, 2, 5, 2); ctx.lineTo(-5.5, 2); ctx.quadraticCurveTo(-8, 2, -9.5, -4); ctx.closePath(); paint('#f3b264');
          return;
        }
        const ox = kind === 1 ? 5 : 0;
        if (kind === 1) {
          ctx.beginPath(); ctx.moveTo(-5, -5.4); ctx.lineTo(ox - 0.5, -8.6); ink(1.4, '#ffffff');
          ctx.beginPath(); ctx.moveTo(-15, -10.5); ctx.lineTo(-4.6, -10.5); ctx.lineTo(-5.8, -4.6); ctx.lineTo(-14, -4.6); ctx.closePath(); paint('#f3b264');
          ctx.beginPath(); ctx.arc(-9.8, -2.8, 2.9, 0, C.TAU); ink(1.4, '#ffffff');
        }
        ctx.beginPath(); ctx.moveTo(ox, -13); ctx.lineTo(ox - 0.6, -6.6); ctx.lineTo(ox - 0.6 + 3 * s, 0); ctx.moveTo(ox - 0.6, -6.6); ctx.lineTo(ox - 0.6 - 3 * s, 0); ink(1.8, '#ffffff');
        if (kind === 0) { ctx.beginPath(); ctx.moveTo(ox + 0.1, -11.4); ctx.lineTo(ox + 3.9, -8.8); ctx.moveTo(ox + 4.2, -12.6); ctx.lineTo(ox + 4.9 - s * 0.7, 0); ink(1.3, '#ffffff'); }
        ctx.beginPath(); ctx.arc(ox + 0.5, -16, 2.3, 0, C.TAU); paint('#ffffff');
      };
      draw(0); draw(1);
      ctx.restore();
    }
    function whereAt(day) {
      const D = line.day; let a = 0, b = line.n - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= day) a = m; else b = m; }
      return [a, b, D[b] > D[a] ? C.clamp((day - D[a]) / (D[b] - D[a]), 0, 1) : 0];
    }

    // ---- one frame. moved: the planet or the map was drawn again just now
    function tick(dt, t, moved) {
      if (!from) return;
      const walking = line && !env.reduced;
      if (walking) {
        const took = C.clamp(line.days / 12, 5, 17);
        clock += dt;
        if (clock > took + 2.2) { clock = 0; rounds++; }
        const day = Math.min(line.days, clock / took * line.days), [a, b, f] = whereAt(day), P = line.xyz;
        const v = [0, 1, 2].map(c => P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * f), l = Math.hypot(...v) || 1;
        const run = line.runs.findIndex(r => b <= r.i1);
        spot = { day, a, b, f, there: clock >= took, kind: line.runs[Math.max(0, run)].kind, lat: Math.asin(v[1] / l) / DEG, lon: Math.atan2(v[2], v[0]) / DEG };
        const now = run < 0 ? -1 : run;                 // light up the stage we are on
        if (now !== leg) { leg = now; const all = body.querySelectorAll('.legs li'); all.forEach((li, i) => li.classList.toggle('here', i === Math.min(now, all.length - 1))); }
        stale = true;
        follow(dt);
      }
      if (stale || moved) { stale = false; draw(t); }
    }
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      placed.length = 0;
      if (!here()) return;
      aim();
      if (line) lightUp(line, 1, 1);
      if (hint) lightUp(hint, line ? 0.62 : 0.95, 0.85);
      tag(from, name(from), true);
      if (to && alive(to, env.year)) tag(to, `${name(to)}${way ? ', ' + nDays(way.days) : ''}`, true);
      if (hot && hot !== from && hot !== to) tag(hot, `${name(hot)}, ${isFinite(days[hot.id]) ? nDays(days[hot.id]) : 'no known way'}`, false);
      if (spot && line) {
        const p = put(line, spot.a, [0, 0, 0]), n = put(line, spot.b, [0, 0, 0]);
        if (p[2] > 0.03 && n[2] > 0.03 && Math.abs(n[0] - p[0]) < W / 2) {
          const x = p[0] + (n[0] - p[0]) * spot.f, y = p[1] + (n[1] - p[1]) * spot.f, dx = n[0] - p[0];
          if (Math.abs(dx) > 0.4) flip = dx < 0;
          figure(spot.kind, x, y - 1, spot.there ? 0 : clock, clock);
          if (!spot.there) {
            const s = 'day ' + Math.max(1, Math.ceil(spot.day));
            ctx.font = `650 11.5px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
            ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(7, 9, 15, 0.85)'; ctx.strokeText(s, x, y - 25); ctx.fillStyle = '#ffffff'; ctx.fillText(s, x, y - 25);
          }
        }
      }
    }

    return {
      start, stop, go, year, hover, leave, click, tick,
      get on() { return !!from; }, get from() { return from; }, get to() { return to; }, get way() { return way; }, get line() { return line; }, get spot() { return spot; }, get hot() { return hot; }, get days() { return days; }, get ages() { return ages; },
      // the land by days, in place of the states; false when there is nothing to show
      paint(out, premul, w, h, spill) { if (!field) return false; R.paintDays(env.annals, field, w, h, out, { premul, spill }); return true; },
      touch() { stale = true; },
    };
  };
})();
