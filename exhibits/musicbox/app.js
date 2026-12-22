/* Music box — the page: a paper strip of punched holes runs under a steel comb. The composer
   writes the strip; you can play it with the motor, turn the crank, pull the paper through by
   hand, or punch holes of your own. */
(function () {
  'use strict';
  const C = window.Corner, $ = C.$;
  const reduced = C.reducedMotion();

  // ---------------------------------------------------------------- state
  const saved = C.store.get('musicbox:prefs', {});
  let style = saved.style && window.Composer.STYLES[saved.style] ? saved.style : 'waltz';
  let seed = saved.seed || C.seedWord();
  let speedMul = saved.speed || 1, loop = saved.loop !== false;
  let piece = null, total = 0;
  let holes = new Map();             // step*64 + tooth -> velocity
  let byStep = new Map();            // step -> [tooth]
  let original = null;               // the composer's holes, for "back to the tune"
  const undoStack = [];
  let pos = -6;                      // strip position under the comb, in steps
  let playing = false, audio = null, anchorT = 0, anchorPos = 0, lastSched = 0;
  const ring = [];                   // per tooth: time it was last plucked (ms)
  const pendingRings = [];           // [audioTime, tooth]
  let detune = [];

  const savePrefs = () => C.store.set('musicbox:prefs', { style, seed, speed: speedMul, loop });

  // ---------------------------------------------------------------- holes
  const keyOf = (step, tooth) => step * 64 + tooth;
  function reindex() {
    byStep = new Map();
    for (const k of holes.keys()) {
      const s = Math.floor(k / 64), t = k % 64;
      if (!byStep.has(s)) byStep.set(s, []);
      byStep.get(s).push(t);
    }
  }
  function sameHoles(a, b) {
    if (!a || !b || a.size !== b.size) return false;
    for (const k of a.keys()) if (!b.has(k)) return false;
    return true;
  }
  function pushUndo() {
    undoStack.push(new Map(holes));
    if (undoStack.length > 60) undoStack.shift();
    $('#undo').disabled = false;
  }
  let saveTimer = 0;
  function holesChanged() {
    reindex();
    const edited = !sameHoles(holes, original);
    $('#restore').disabled = !edited;
    $('#edited').textContent = edited ? `Your version: ${holes.size} holes (the tune had ${original.size}).` : `${holes.size} holes, as written.`;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      C.store.set('musicbox:strip', edited ? { seed, style, holes: [...holes] } : null);
    }, 300);
  }

  // ---------------------------------------------------------------- composing
  function compose(newSeed, keepEdits) {
    seed = String(newSeed || '').trim().slice(0, 40) || C.seedWord();
    $('#seed').value = seed;
    piece = window.Composer.compose(seed, style);
    total = piece.steps;
    original = new Map();
    for (const n of piece.notes) original.set(keyOf(n.step, n.tooth), n.vel);
    const stored = keepEdits ? C.store.get('musicbox:strip', null) : null;
    holes = stored && stored.seed === seed && stored.style === style ? new Map(stored.holes) : new Map(original);
    const r = C.rng('detune:' + seed);
    detune = piece.comb.map(() => r.float(-5, 5));        // every comb is a little out of true
    pos = -piece.barSteps * 0.5;
    if (playing) { anchorPos = pos; anchorT = nowAudio() + 0.04; }
    lastSched = pos - 1e-6;
    layout();
    holesChanged();
    renderInfo();
    savePrefs();
  }

  function renderInfo() {
    const p = piece;
    $('#title').textContent = p.title;
    const secs = Math.round(p.steps / stepsPerSec(1));
    $('#meta').textContent = `${p.styleName} in ${p.keyName} · ${p.meter} · ${p.bpm} beats a minute · form ${p.form} · ${secs} seconds`;
    const bySec = new Map();
    for (const sec of p.sections) {
      if (bySec.has(sec.name)) continue;
      const names = p.chords.filter(c => c.step >= sec.from * p.barSteps && c.step < sec.to * p.barSteps).map(c => c.name);
      bySec.set(sec.name, names);
    }
    $('#chords').innerHTML = [...bySec].map(([n, cs]) => `<div><b>${n}</b><span>${cs.map(c => `<i>${C.esc(c)}</i>`).join('')}</span></div>`).join('');
    $('#chords').querySelectorAll('i').forEach(i => { i.style.fontStyle = 'normal'; });
    // a short account of how it was made, from the piece itself
    const A = p.sections[0], aCh = p.chords.filter(c => c.step < A.to * p.barSteps);
    const endA = aCh[aCh.length - 1];
    const tonic = p.keyName.split(' ')[0];
    const ACC = {
      waltz: 'oom-pah-pah: a bass note on the first beat and a two-note chord on each of the other two',
      lullaby: 'a rocking broken chord, six even notes to the bar',
      air: 'an Alberti bass: low, high, middle, high, in even eighths',
      nocturne: 'wide arpeggios that climb through each chord and fall back',
      jig: 'a bass note on each of the two big beats with light chords between',
    };
    const halfCad = endA && endA.roman === 'V';
    $('#how').innerHTML = [
      `<p>The composer chose ${C.esc(p.keyName)} and ${p.meter === '6/8' ? 'six-eight time, two swinging beats to the bar' : p.meter === '3/4' ? 'three beats to the bar' : 'four beats to the bar'}, then the form <b>${C.esc(p.form)}</b>: phrases of eight bars, where a letter that comes back brings its tune back.</p>`,
      halfCad
        ? `<p>The first phrase ends on ${C.esc(endA.name)}, the chord that wants to go home, so it sounds like a question. The next one starts the same way and answers it by landing on ${C.esc(tonic)}.</p>`
        : `<p>Each phrase walks through its chords and comes home to ${C.esc(tonic)} at the end, the cadence that makes it sound finished.</p>`,
      `<p>The first two bars are the motif. Listen for it again in bars three and four, moved to fit the new chords, before the phrase climbs and settles. Under it all is ${ACC[p.style] || 'a simple accompaniment'}.</p>`,
    ].join('');
  }

  // ---------------------------------------------------------------- sound and time
  const stepsPerSec = (mul = speedMul) => piece.bpm / 60 * piece.beatSteps * mul;
  function ensureAudio() {
    if (!audio) {
      try { audio = window.BoxSynth.create(); } catch (e) { audio = null; }
      if (!audio) $('#noaudio').hidden = false;
    }
    if (audio) audio.resume();
    return audio;
  }
  const midiOfTooth = t => piece.comb[t];
  function pluck(tooth, when, vel) {
    if (audio) audio.pluck(midiOfTooth(tooth), when, vel, detune[tooth]);
    pendingRings.push([when, tooth]);
  }
  const nowAudio = () => (audio ? audio.now : performance.now() / 1000);
  function currentPos() { return playing ? anchorPos + (nowAudio() - anchorT) * stepsPerSec() : pos; }
  function reanchor() { pos = currentPos(); anchorPos = pos; anchorT = nowAudio(); }

  const wrapStep = s => (loop ? ((s % total) + total) % total : s);
  function holesAt(s) {
    if (!loop && (s < 0 || s >= total)) return null;
    return byStep.get(wrapStep(s));
  }
  function velOf(s, tooth) { return holes.get(keyOf(wrapStep(s), tooth)) || 0.85; }

  function play() {
    ensureAudio();
    if (!loop && pos >= total) pos = -piece.barSteps * 0.5;
    playing = true;
    anchorT = nowAudio() + 0.04; anchorPos = pos; lastSched = pos - 1e-6;
    $('#play').textContent = '❚❚ Pause';
  }
  function pause() {
    pos = currentPos();
    playing = false;
    $('#play').textContent = '▶ Play';
  }
  function schedule() {
    if (!playing) return;
    const ahead = anchorPos + (nowAudio() + 0.16 - anchorT) * stepsPerSec();
    const from = Math.floor(lastSched) + 1, to = Math.floor(ahead);
    for (let s = from; s <= to; s++) {
      const list = holesAt(s);
      if (!list) continue;
      const t = anchorT + (s - anchorPos) / stepsPerSec();
      for (const tooth of list) pluck(tooth, t, velOf(s, tooth));
    }
    if (to > lastSched) lastSched = to;
    if (!loop && currentPos() > total + piece.barSteps * 0.75) { pause(); }
  }
  setInterval(schedule, 30);        // keeps time even when animation frames are throttled

  // moving the strip by hand: holes that cross the comb going forward are plucked now
  function moveTo(p) {
    const p0 = pos;
    pos = p;
    if (p > p0) {
      const from = Math.floor(p0) + 1, to = Math.floor(p);
      if (to - from < 48) {
        ensureAudio();
        for (let s = from; s <= to; s++) {
          const list = holesAt(s);
          if (list) for (const tooth of list) pluck(tooth, nowAudio(), velOf(s, tooth) * 0.9);
        }
      }
    }
    if (!loop) pos = C.clamp(pos, -piece.barSteps * 2, total + piece.barSteps);
  }

  // ---------------------------------------------------------------- drawing
  const cv = $('#cv');
  let W = 1, H = 1, table = null;
  const G = {};
  const fit = C.fitCanvas(cv, { onResize(w, h) { W = w; H = h; layout(); table = null; } });
  const ctx = fit.ctx;
  function layout() {
    if (!piece) return;
    G.rows = piece.comb.length;
    G.rh = C.clamp(Math.floor((H - 120) / G.rows), 8, 16);
    G.pad = 8;
    G.stripH = G.rows * G.rh + G.pad * 2;
    G.top = Math.round((H - G.stripH) / 2) - 14;
    G.bot = G.top + G.stripH;
    G.sw = C.clamp(Math.round(W / 68), 9, 15);
    G.readX = Math.round(Math.max(140, Math.min(W * 0.36, 460)));
    G.house = { x0: G.readX - 96, x1: G.readX + 8, y0: G.top - 22, y1: G.bot + 22 };
    G.crank = { x: G.readX - 44, y: Math.min(H - 30, G.bot + 56), r: 21 };
  }
  const rowY = t => G.top + G.pad + (G.rows - 1 - t + 0.5) * G.rh;
  const stepX = s => G.readX + (s - pos) * G.sw;

  // the table under the strip: warm wood, drawn once per size
  function drawTable() {
    table = document.createElement('canvas');
    table.width = Math.max(1, Math.round(W * fit.dpr)); table.height = Math.max(1, Math.round(H * fit.dpr));
    const t = table.getContext('2d');
    t.scale(fit.dpr, fit.dpr);
    const g = t.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4a2f1c'); g.addColorStop(0.5, '#5a3922'); g.addColorStop(1, '#3a2415');
    t.fillStyle = g; t.fillRect(0, 0, W, H);
    const r = C.rng('grain');
    t.globalAlpha = 0.18;
    for (let i = 0; i < 70; i++) {
      const y = r.float(0, H), a = r.float(0.5, 2.5);
      t.strokeStyle = r() < 0.5 ? '#2a170c' : '#7a5133';
      t.lineWidth = r.float(0.6, 2);
      t.beginPath(); t.moveTo(0, y);
      for (let x = 0; x <= W; x += 40) t.lineTo(x, y + Math.sin(x / 140 + i) * a * 3);
      t.stroke();
    }
    t.globalAlpha = 1;
  }

  function draw() {
    if (!piece) return;
    if (!table) drawTable();
    ctx.drawImage(table, 0, 0, W, H);
    const { sw, rh } = G;
    const x0 = -sw * 2, x1 = W + sw * 2;
    const sFrom = Math.floor(pos + (x0 - G.readX) / sw), sTo = Math.ceil(pos + (x1 - G.readX) / sw);
    // the paper: where it exists
    const lead = -piece.barSteps * 2, tail = total + piece.barSteps;
    const px0 = loop ? x0 : Math.max(x0, stepX(lead)), px1 = loop ? x1 : Math.min(x1, stepX(tail));
    if (px1 > px0) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(px0 + 3, G.top + 5, px1 - px0, G.stripH);
      ctx.fillStyle = '#f2e9d6';
      ctx.fillRect(px0, G.top, px1 - px0, G.stripH);
      // row guides, the C rows a little stronger, like the lines of a stave
      for (let t = 0; t < G.rows; t++) {
        const y = Math.round(rowY(t)) + 0.5;
        const isC = /^C\d/.test(piece.combNames[t]);
        ctx.strokeStyle = isC ? 'rgba(90, 60, 30, 0.22)' : 'rgba(90, 60, 30, 0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px0, y); ctx.lineTo(px1, y); ctx.stroke();
      }
      // beats and bars
      for (let s = Math.ceil(sFrom / piece.beatSteps) * piece.beatSteps; s <= sTo; s += piece.beatSteps) {
        if (!loop && (s < 0 || s > total)) continue;
        const x = Math.round(stepX(s)) + 0.5;
        if (x < px0 || x > px1) continue;
        const bar = (((s % total) + total) % total) % piece.barSteps === 0;
        ctx.strokeStyle = bar ? 'rgba(90, 60, 30, 0.38)' : 'rgba(90, 60, 30, 0.13)';
        ctx.beginPath(); ctx.moveTo(x, G.top + 2); ctx.lineTo(x, G.bot - 2); ctx.stroke();
      }
      // the glued seam of a loop, or the cut ends of a strip
      if (loop) {
        for (let k = Math.floor(sFrom / total); k <= Math.ceil(sTo / total); k++) {
          const x = stepX(k * total);
          if (x < x0 || x > x1) continue;
          ctx.fillStyle = 'rgba(140, 110, 70, 0.25)';
          ctx.fillRect(x - sw * 0.9, G.top, sw * 0.9, G.stripH);
        }
      }
      // edges
      ctx.strokeStyle = 'rgba(80, 55, 30, 0.35)';
      ctx.beginPath(); ctx.moveTo(px0, G.top + 0.5); ctx.lineTo(px1, G.top + 0.5); ctx.moveTo(px0, G.bot - 0.5); ctx.lineTo(px1, G.bot - 0.5); ctx.stroke();
    }
    // chord names and section letters above the strip
    ctx.font = '600 12px Recursive, ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    for (let k = loop ? Math.floor(sFrom / total) : 0; k <= (loop ? Math.ceil(sTo / total) : 0); k++) {
      const off = k * total;
      for (const c of piece.chords) {
        const x = stepX(c.step + off);
        if (x < -40 || x > W + 10) continue;
        ctx.fillStyle = 'rgba(255, 240, 220, 0.85)';
        ctx.fillText(c.name, x + 3, G.top - 8);
      }
      for (const sec of piece.sections) {
        const x = stepX(sec.from * piece.barSteps + off);
        if (x < -40 || x > W + 10) continue;
        ctx.fillStyle = '#e8d3ad';
        ctx.beginPath(); ctx.roundRect(x - 1, G.bot + 6, 22, 18, 4); ctx.fill();
        ctx.fillStyle = '#3b2617';
        ctx.font = '800 12px Recursive, ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(sec.name, x + 6, G.bot + 19);
        ctx.font = '600 12px Recursive, ui-sans-serif, system-ui, sans-serif';
      }
    }
    // holes
    const hw = Math.max(4, sw * 0.62), hh = Math.max(4, rh * 0.6);
    for (let s = sFrom; s <= sTo; s++) {
      const list = holesAt(s);
      if (!list) continue;
      const x = stepX(s);
      for (const t of list) {
        const y = rowY(t);
        ctx.fillStyle = '#2c2118';
        ctx.beginPath(); ctx.roundRect(x - hw / 2, y - hh / 2, hw, hh, Math.min(hw, hh) / 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x - hw / 2 + 1, y + hh / 2 - 1, hw - 2, 1);
      }
    }
    if (hover && !drag) {
      const x = stepX(hover.step), y = rowY(hover.tooth);
      ctx.strokeStyle = '#1e706b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x - hw / 2 - 2, y - hh / 2 - 2, hw + 4, hh + 4, 4); ctx.stroke();
      ctx.lineWidth = 1;
    }
    drawHousing();
  }

  function drawHousing() {
    const h = G.house, now = performance.now();
    // wooden case with a brass plate
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.roundRect(h.x0 + 4, h.y0 + 6, h.x1 - h.x0, h.y1 - h.y0, 8); ctx.fill();
    const g = ctx.createLinearGradient(h.x0, 0, h.x1, 0);
    g.addColorStop(0, '#6e4428'); g.addColorStop(0.5, '#865533'); g.addColorStop(1, '#5d3820');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(h.x0, h.y0, h.x1 - h.x0, h.y1 - h.y0, 8); ctx.fill();
    const px0 = h.x0 + 8, px1 = h.x1 - 6, py0 = G.top - 4, py1 = G.bot + 4;
    const bg = ctx.createLinearGradient(0, py0, 0, py1);
    bg.addColorStop(0, '#d8ad5c'); bg.addColorStop(0.5, '#c4954a'); bg.addColorStop(1, '#a87b36');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(px0, py0, px1 - px0, py1 - py0, 5); ctx.fill();
    // the comb: a steel back and one tine per row, longer (and lower) toward the bottom
    const tipX = G.readX - 1;
    const len = t => 24 + (1 - t / Math.max(1, G.rows - 1)) * 26;
    const yTop = G.top + G.pad - 3, yBot = G.bot - G.pad + 3;
    ctx.fillStyle = '#8f979f';
    ctx.beginPath();
    ctx.moveTo(tipX - len(G.rows - 1) - 9, yTop); ctx.lineTo(tipX - len(G.rows - 1), yTop);
    ctx.lineTo(tipX - len(0), yBot); ctx.lineTo(tipX - len(0) - 9, yBot); ctx.closePath(); ctx.fill();
    ctx.font = `600 ${Math.min(10, G.rh - 2)}px Recursive, ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    for (let t = 0; t < G.rows; t++) {
      const y = rowY(t);
      const age = (now - (ring[t] || -1e9)) / 1000;
      const amp = age < 1.2 && !reduced ? Math.exp(-age * 5) * Math.min(3, G.rh * 0.25) : 0;
      const wob = amp * Math.sin(age * 70);
      const baseX = tipX - len(t);
      const thick = Math.max(2, G.rh * 0.42);
      ctx.strokeStyle = '#d9dde2'; ctx.lineWidth = thick; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(baseX, y); ctx.quadraticCurveTo((baseX + tipX) / 2, y + wob * 0.3, tipX, y + wob); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(baseX + 2, y - thick * 0.25); ctx.lineTo(tipX - 2, y - thick * 0.25 + wob); ctx.stroke();
      if (age < 0.6) {
        const a = 1 - age / 0.6;
        ctx.fillStyle = `rgba(255, 236, 170, ${0.85 * a})`;
        ctx.beginPath(); ctx.arc(tipX, y + wob, thick * (1 + a), 0, C.TAU); ctx.fill();
      }
      if (G.rh >= 10) {
        ctx.fillStyle = 'rgba(60, 38, 14, 0.85)';
        ctx.fillText(piece.combNames[t], baseX - 12, y + 0.5);
      }
    }
    ctx.lineCap = 'butt';
    // the reading edge
    ctx.fillStyle = 'rgba(40, 25, 12, 0.5)';
    ctx.fillRect(G.readX + 1, G.top - 4, 3, G.stripH + 8);
    // crank: one turn per bar
    const k = G.crank, ang = (pos / piece.barSteps) * C.TAU;
    ctx.fillStyle = '#5d3820';
    ctx.beginPath(); ctx.arc(k.x, k.y, k.r + 6, 0, C.TAU); ctx.fill();
    ctx.fillStyle = '#c4954a';
    ctx.beginPath(); ctx.arc(k.x, k.y, k.r * 0.38, 0, C.TAU); ctx.fill();
    const hx = k.x + Math.cos(ang) * k.r, hy = k.y + Math.sin(ang) * k.r;
    ctx.strokeStyle = '#c4954a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = crankDrag ? '#f2e2c4' : '#e8d3ad';
    ctx.beginPath(); ctx.arc(hx, hy, 8, 0, C.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  }

  // ---------------------------------------------------------------- input
  let drag = null, crankDrag = null, hover = null;
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function cellAt(x, y) {
    if (y < G.top + G.pad - 2 || y > G.bot - G.pad + 2 || x < G.house.x1 + 2) return null;
    const step = Math.round(pos + (x - G.readX) / G.sw);
    const tooth = G.rows - 1 - Math.floor((y - G.top - G.pad) / G.rh);
    if (tooth < 0 || tooth >= G.rows) return null;
    if (!loop && (step < 0 || step >= total)) return null;
    return { step: wrapStep(step), rawStep: step, tooth };
  }
  cv.addEventListener('pointerdown', e => {
    const [x, y] = local(e);
    cv.setPointerCapture(e.pointerId);
    const k = G.crank;
    if (Math.hypot(x - k.x, y - k.y) < k.r + 16) {
      crankDrag = { a: Math.atan2(y - k.y, x - k.x), wasPlaying: playing };
      if (playing) pause();
      ensureAudio();
      return;
    }
    drag = { x0: x, y0: y, pos0: pos, moved: false, wasPlaying: playing };
  });
  cv.addEventListener('pointermove', e => {
    const [x, y] = local(e);
    if (crankDrag) {
      const k = G.crank, a = Math.atan2(y - k.y, x - k.x);
      let da = a - crankDrag.a;
      if (da > Math.PI) da -= C.TAU; if (da < -Math.PI) da += C.TAU;
      crankDrag.a = a;
      moveTo(pos + da / C.TAU * piece.barSteps);
      return;
    }
    if (drag) {
      if (!drag.moved && Math.abs(x - drag.x0) > 5) {
        drag.moved = true;
        if (playing) pause();
      }
      if (drag.moved) moveTo(drag.pos0 - (x - drag.x0) / G.sw);
      return;
    }
    hover = e.pointerType === 'mouse' ? cellAt(x, y) : null;
    cv.style.cursor = Math.hypot(x - G.crank.x, y - G.crank.y) < G.crank.r + 16 ? 'grab' : hover ? 'crosshair' : 'ew-resize';
  });
  function endPointer(e) {
    if (crankDrag) { if (crankDrag.wasPlaying) play(); crankDrag = null; return; }
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved && e.type === 'pointerup') {
      const [x, y] = local(e);
      const c = cellAt(x, y);
      if (c) toggleHole(c);
    } else if (d.moved && d.wasPlaying) play();
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (playing) { reanchor(); anchorPos += d / G.sw; pos = anchorPos; lastSched = pos - 1e-6; }
    else pos = loop ? pos + d / G.sw : C.clamp(pos + d / G.sw, -piece.barSteps * 2, total + piece.barSteps);
  }, { passive: false });

  function toggleHole(c) {
    pushUndo();
    const k = keyOf(c.step, c.tooth);
    if (holes.has(k)) holes.delete(k);
    else {
      holes.set(k, 0.85);
      ensureAudio();
      pluck(c.tooth, nowAudio(), 0.8);
    }
    holesChanged();
  }

  // ---------------------------------------------------------------- controls
  $('#play').addEventListener('click', () => (playing ? pause() : play()));
  $('#style').value = style;
  $('#style').addEventListener('change', e => {
    pushUndo();
    style = e.target.value;
    compose(seed, false);
  });
  $('#compose').addEventListener('click', () => { pushUndo(); compose(C.seedWord(), false); });
  $('#seedform').addEventListener('submit', e => { e.preventDefault(); pushUndo(); compose($('#seed').value, false); });
  $('#speed').value = speedMul;
  const showSpeed = () => { $('#o-speed').textContent = speedMul === 1 ? 'as written' : '× ' + C.fmt(speedMul, 2); };
  showSpeed();
  $('#speed').addEventListener('input', e => {
    if (playing) reanchor();
    speedMul = Number(e.target.value);
    showSpeed(); savePrefs();
  });
  $('#loop').checked = loop;
  $('#loop').addEventListener('change', e => {
    if (playing) reanchor();
    loop = e.target.checked;
    if (!loop) { pos = ((pos % total) + total) % total; if (playing) { anchorPos = pos; lastSched = pos - 1e-6; } }
    savePrefs();
  });
  $('#undo').addEventListener('click', () => {
    if (!undoStack.length) return;
    holes = undoStack.pop();
    $('#undo').disabled = !undoStack.length;
    holesChanged();
  });
  $('#clear').addEventListener('click', () => { pushUndo(); holes = new Map(); holesChanged(); });
  $('#restore').addEventListener('click', () => { pushUndo(); holes = new Map(original); holesChanged(); });

  document.addEventListener('keydown', e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.key === ' ' && tag === 'BUTTON')) return;
    if (e.key === ' ') { e.preventDefault(); playing ? pause() : play(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (playing) pause(); moveTo(Math.floor(pos) + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); if (playing) pause(); moveTo(Math.ceil(pos) - 1); }
  });

  // ---------------------------------------------------------------- frame loop
  C.loop(() => {
    if (!piece) return;
    if (playing) pos = currentPos();
    const t = nowAudio();
    for (let i = pendingRings.length - 1; i >= 0; i--) {
      if (pendingRings[i][0] <= t + 0.01) { ring[pendingRings[i][1]] = performance.now(); pendingRings.splice(i, 1); }
    }
    draw();
  });

  compose(seed, true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { table = null; });
  window.musicbox = { get piece() { return piece; }, get pos() { return pos; }, set pos(v) { pos = v; }, play, pause, compose };
})();
