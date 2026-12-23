/* Radio: the page. Tuning, the scheduler that keeps every station playing on audio time,
   the panels, and the controls (knobs and dial on the canvas, buttons and sliders below it). */
(function () {
  'use strict';
  const C = window.Corner, R = window.Radio, S = window.RadioSound, D = window.RadioDraw;
  const $ = id => document.getElementById(id);
  const canvas = $('radio');
  const reduced = C.reducedMotion();
  const clampF = f => C.clamp(f, R.BAND[0], R.BAND[1]);

  const saved = C.store.get('radio', null) || {};
  let target = clampF(Number.isFinite(+saved.freq) ? +saved.freq : 880), freq = target, velo = 0;
  let vol = Number.isFinite(+saved.vol) ? C.clamp(+saved.vol, 0, 1) : 0.6;
  let customSpec = saved.custom && saved.custom.kind ? saved.custom : null;
  let on = false, everOn = false, warm = 0, eye = 0, pulse = 0, lastHeard = -1;
  let chans = [], drag = null, saveTimer = 0, announced = '', panelKey = '';

  const view = D.view(canvas);
  C.onTheme(t => view.setTheme(t));

  // ------------------------------------------------------------------ stations
  function mk(def) { return { def, sim: new R.Station(def), bus: null, next: 0, frames: [], level: 0 }; }
  function customDef() { return customSpec ? R.custom(customSpec.kind, customSpec.rule) : null; }
  function build() {
    const cdef = customDef();
    const keep = new Map(chans.filter(ch => !ch.def.custom).map(ch => [ch.def.id, ch]));
    const old = chans.find(ch => ch.def.custom);
    if (old && old.bus) S.level(old.bus, 0);
    chans = R.STATIONS.map(d => keep.get(d.id) || mk(d));
    if (cdef) {
      const ch = mk(cdef);
      if (on && S.ctx) ch.bus = S.bus();
      chans.push(ch);
    }
    view.setStations(R.STATIONS, cdef);
    renderList();
    renderOwn();
  }

  const strengthOf = ch => R.strength(ch.def.freq, freq);
  function strongest() {
    let best = null, s = 0;
    for (const ch of chans) { const v = strengthOf(ch); if (v > s) { s = v; best = ch; } }
    return { ch: best, s };
  }

  // ------------------------------------------------------------------ playing
  function setPower(v) {
    if (v === on) return;
    if (v) {
      if (!S.power(true, vol)) { say('This browser can’t make sound, so the radio stays quiet.'); return; }
      on = true; everOn = true;
      for (const ch of chans) { if (!ch.bus) ch.bus = S.bus(); ch.next = 0; }
      if (vol < 0.05) { vol = 0.4; S.setVolume(vol); syncVol(); }
      $('hint').hidden = true;
      say('Radio on. It takes a moment to warm up.');
      schedule();
    } else {
      on = false;
      S.power(false);
      say('Radio off.');
    }
    const p = $('power');
    p.setAttribute('aria-pressed', String(on));
    p.textContent = on ? 'Switch off' : 'Switch on';
    p.classList.toggle('primary', !on);
    panelKey = '';
  }

  // Every station keeps playing whether you can hear it or not, scheduled a little ahead on the audio clock.
  function schedule() {
    if (!on || !S.ctx) return;
    const now = S.ctx.currentTime, ahead = document.hidden ? 1.6 : 0.22;
    let best = null, sMax = 0;
    for (const ch of chans) {
      const s = strengthOf(ch);
      ch.level = s;
      if (s > sMax) { sMax = s; best = ch; }
      if (!ch.bus) ch.bus = S.bus();
      if (!(ch.next > now - 0.25)) ch.next = now + 0.08;
      while (ch.next < now + ahead) {
        const ev = ch.sim.advance();
        if (s > 0.012) S.play(ch.bus, ev, ch.next, ch.sim);
        ch.frames.push({ t: ch.next, ev });
        if (ch.frames.length > 120) ch.frames.splice(0, ch.frames.length - 120);
        ch.next += ch.sim.stepDur;
      }
      // distant stations drift in and out a little
      const drift = 1 - 0.12 * (0.5 + 0.5 * Math.sin(now * 0.31 + ch.def.freq));
      S.level(ch.bus, s * drift * (ch.def.mix || 1));
    }
    const det = best ? Math.abs(freq - best.def.freq) : 60;
    S.reception({
      hiss: 0.07 + 0.93 * Math.pow(1 - sMax, 1.5),
      whistle: sMax > 0.05 && sMax < 0.97 ? 4 * sMax * (1 - sMax) : 0,
      whistleHz: 160 + det * 70,
      clarity: sMax,
      warm,
    });
  }
  setInterval(schedule, 60);

  // ------------------------------------------------------------------ tuning
  function tuneTo(f, direct) {
    target = clampF(f);
    if (direct || reduced) { freq = target; velo = 0; }
    queueSave();
  }
  function seek(dir) {
    const list = chans.map(ch => ch.def.freq).sort((a, b) => a - b);
    let f = dir > 0 ? list.find(x => x > target + 2) : list.slice().reverse().find(x => x < target - 2);
    if (f === undefined) f = dir > 0 ? list[0] : list[list.length - 1];
    if (!on) setPower(true);
    tuneTo(f, false);
  }
  function setVol(v) {
    vol = C.clamp(v, 0, 1);
    S.setVolume(vol);
    syncVol();
    queueSave();
  }
  function syncVol() { $('vol').value = String(Math.round(vol * 100)); }
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => C.store.set('radio', { freq: Math.round(target), vol: Math.round(vol * 100) / 100, custom: customSpec }), 400);
  }

  // ------------------------------------------------------------------ each frame
  let lastT = 0;
  C.loop((dt, t) => {
    lastT = t;
    warm += ((on ? 1 : 0) - warm) * (1 - Math.exp(-dt / (on ? 0.9 : 0.45)));
    if (!drag || (drag.part !== 'dial' && drag.part !== 'tuning')) {
      if (reduced) { freq = target; velo = 0; } else {
        const k = 70, cd = 2 * Math.sqrt(k);
        velo += (k * (target - freq) - cd * velo) * dt;
        freq += velo * dt;
        if (Math.abs(target - freq) < 0.05 && Math.abs(velo) < 0.5) { freq = target; velo = 0; }
      }
    }
    if (on) schedule();
    const { ch, s } = strongest();
    eye += (s - eye) * (1 - Math.exp(-dt / 0.12));
    pulse *= Math.exp(-dt / 0.12);
    const shown = ch && s > 0.03 ? ch : null;
    let show = null;
    const now = S.heard();
    if (shown) {
      const d = shown.def;
      show = { kind: d.kind === 'eca' ? 'eca' : 'grid', w: d.w, h: d.h, frames: shown.frames, now, level: s, stepDur: shown.sim.stepDur };
      // the eye flickers as notes sound
      const fr = shown.frames;
      let i = fr.length - 1;
      while (i > 0 && fr[i].t > now) i--;
      if (i >= 0 && fr[i] && fr[i].t <= now && fr[i].t !== lastHeard) {
        lastHeard = fr[i].t;
        pulse = Math.min(1, pulse + 0.3 * fr[i].ev.notes.length + 0.25 * fr[i].ev.drums.length);
      }
    }
    view.render({
      warm, freq, vol, on, sMax: on ? s : 0, eye: on ? eye : 0, pulse: on ? pulse * s : 0, show, reduced,
      hint: !everOn, hintPulse: reduced ? 0.35 : (t % 1.8) / 1.8,
    });
    updatePanels(ch, s);
  });

  // ------------------------------------------------------------------ the panels
  function updatePanels(ch, s) {
    const f = Math.round(freq);
    const tuned = ch && s > 0.5;
    const readout = `${f} kHz` + (tuned ? ` · ${ch.def.show}` : '');
    if ($('readout').textContent !== readout) $('readout').textContent = readout;
    const tune = $('tune');
    if (document.activeElement !== tune && +tune.value !== f) tune.value = String(f);
    tune.setAttribute('aria-valuetext', `${f} kHz` + (tuned ? `, ${ch.def.show}, ${ch.def.name}` : ', between stations'));
    // the now-playing card changes only when the station or how well it's tuned changes
    const status = !on ? 'off' : s > 0.85 ? 'clear' : s > 0.35 ? 'faint' : 'static';
    const key = (ch ? ch.def.id + ch.def.rule : '') + status;
    if (key !== panelKey) { panelKey = key; renderNow(ch, status); }
    // say which station it is once it's properly tuned in
    const name = on && tuned && s > 0.75 ? `${ch.def.freq} kHz, ${ch.def.show}: ${ch.def.name}.` : '';
    if (name && name !== announced) { announced = name; say(name); }
    if (!tuned) announced = '';
    canvas.setAttribute('aria-label', `A walnut table radio, ${on ? 'switched on' : 'switched off'}, tuned to ${f} kHz${tuned ? ' (' + ch.def.show + ', ' + ch.def.name + ')' : ''}.`);
  }

  function renderNow(ch, status) {
    const near = ch;
    const statusText = {
      off: 'Switched off',
      clear: 'On the air',
      faint: 'Faint: turn the dial a little further to tune it in',
      static: near ? `Between stations: the nearest is ${near.def.show}, at ${near.def.freq} kHz` : 'Between stations',
    }[status];
    $('np-status').textContent = statusText;
    $('np-status').className = 'status ' + status;
    if (!near || status === 'static') {
      $('np-title').textContent = 'Static';
      $('np-sub').textContent = `${Math.round(freq)} kHz`;
      $('np-rule').innerHTML = '';
      $('np-what').textContent = 'Nothing broadcasts here, only hiss, crackle and a whistle that falls as you come close to a station. Turn the dial towards one of the marks, or seek.';
      $('np-music').textContent = '';
      $('np-note').textContent = '';
      markList(null);
      return;
    }
    const d = near.sim.describe();
    $('np-title').textContent = d.title;
    $('np-sub').textContent = d.sub;
    $('np-rule').innerHTML = near.def.kind === 'eca' ? ruleSvg(near.def.rule) : lifeRule(near.def);
    $('np-what').textContent = d.what;
    $('np-music').textContent = d.music;
    $('np-note').textContent = d.note;
    markList(status === 'clear' ? near : null);
  }

  // Rule icons: for each of the eight neighbourhoods, the three cells above and what the middle one becomes
  function ruleSvg(rule) {
    const cs = 10, gap = 8, w = 8 * (3 * cs + gap) - gap, h = cs * 2 + 3;
    let s = `<svg viewBox="-1 -1 ${w + 2} ${h + 2}" width="${w + 2}" height="${h + 2}" role="img" aria-label="Rule ${rule} in binary is ${rule.toString(2).padStart(8, '0')}: one output for each of the eight neighbourhoods">`;
    for (let n = 7, i = 0; n >= 0; n--, i++) {
      const x0 = i * (3 * cs + gap);
      for (let b = 0; b < 3; b++) {
        const on1 = (n >> (2 - b)) & 1;
        s += `<rect x="${x0 + b * cs}" y="0" width="${cs}" height="${cs}" class="${on1 ? 'c1' : 'c0'}"/>`;
      }
      s += `<rect x="${x0 + cs}" y="${cs + 3}" width="${cs}" height="${cs}" class="${(rule >> n) & 1 ? 'c1 out' : 'c0'}"/>`;
    }
    return s + '</svg>';
  }
  function lifeRule(d) {
    if (d.kind === 'brain') return '<p class="rulebits">fire with 2 · rest one step · go dark</p>';
    const [b, s] = d.rule.slice(1).split('/S');
    return `<p class="rulebits">born with <b>${b ? b.split('').join(', ') : 'none'}</b> · survives with <b>${s ? s.split('').join(', ') : 'none'}</b></p>`;
  }

  function renderList() {
    const ul = $('list');
    ul.innerHTML = '';
    for (const ch of chans) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = ch.def.id;
      b.innerHTML = `<span class="f">${ch.def.freq}</span><span class="n">${C.esc(ch.def.show)}</span><span class="r">${C.esc(ch.def.name)}</span>`;
      b.addEventListener('click', () => { if (!on) setPower(true); tuneTo(ch.def.freq, false); });
      li.appendChild(b); ul.appendChild(li);
    }
  }
  function markList(ch) {
    for (const b of $('list').querySelectorAll('button')) b.setAttribute('aria-current', String(!!ch && b.dataset.id === ch.def.id));
  }

  let sayTimer = 0;
  function say(text) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { $('live').textContent = text; }, 120);
  }

  // ------------------------------------------------------------------ your own station
  const EXAMPLES = [['eca', '73'], ['eca', '45'], ['eca', '105'], ['eca', '184'], ['life', 'B1357/S1357'], ['life', 'B35678/S5678'], ['life', 'B368/S245'], ['life', 'B36/S125']];
  function renderOwn() {
    const cur = customDef();
    $('own-now').textContent = cur ? `On the air at ${R.CUSTOM_FREQ} kHz: ${cur.name}, played on ${R.LEADS[cur.lead]}.` : `Nothing at ${R.CUSTOM_FREQ} kHz yet.`;
    $('own-off').hidden = !cur;
    $('own-rule').placeholder = $('own-kind').value === 'eca' ? 'a number, 0 to 255' : 'like B36/S23';
  }
  function putOnAir(kind, rule) {
    const def = R.custom(kind, rule);
    const msg = $('own-msg');
    if (!def) {
      msg.textContent = kind === 'eca'
        ? 'A row rule is a whole number from 0 to 255.'
        : 'Write a grid rule as B, the neighbour counts that bring a cell to life, then /S and the counts that keep one alive: B36/S23.';
      return;
    }
    customSpec = { kind, rule: kind === 'eca' ? String(def.rule) : def.rule };
    queueSave();
    build();
    msg.textContent = '';
    if (!on) setPower(true);
    tuneTo(R.CUSTOM_FREQ, false);
    // bring the radio back into view to watch it tune in
    const r = $('stage').getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 60) $('stage').scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }
  $('own-kind').addEventListener('change', renderOwn);
  $('own').addEventListener('submit', e => {
    e.preventDefault();
    putOnAir($('own-kind').value, $('own-rule').value.trim());
  });
  $('own-off').addEventListener('click', () => {
    customSpec = null; queueSave(); build();
    $('own-msg').textContent = 'Off the air.';
  });
  const ex = $('own-examples');
  for (const [kind, rule] of EXAMPLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = kind === 'eca' ? 'Rule ' + rule : rule;
    b.addEventListener('click', () => { $('own-kind').value = kind; $('own-rule').value = rule; renderOwn(); putOnAir(kind, rule); });
    ex.appendChild(b);
  }

  // ------------------------------------------------------------------ controls
  $('power').addEventListener('click', () => setPower(!on));
  $('down').addEventListener('click', () => seek(-1));
  $('up').addEventListener('click', () => seek(1));
  $('tune').addEventListener('input', e => tuneTo(+e.target.value, true));
  $('vol').addEventListener('input', e => setVol(+e.target.value / 100));
  syncVol();

  const wrapAngle = a => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
  function local(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  canvas.addEventListener('pointerdown', e => {
    const [x, y] = local(e), h = view.hit(x, y);
    if (!h || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    // taken by the rim a knob turns round its middle; taken by the middle, up and right turn it up
    const knob = h.part === 'volume' || h.part === 'tuning';
    drag = { part: h.part, id: e.pointerId, x, y, px: x, py: y, moved: false, angle: h.angle, slide: knob && view.knobFar(h.part, x, y) < 0.5 };
    if (h.part === 'dial') tuneTo(h.freq, false);
  });
  canvas.addEventListener('pointermove', e => {
    const [x, y] = local(e);
    if (!drag) {
      const h = view.hit(x, y);
      canvas.style.cursor = !h ? 'default' : h.part === 'dial' ? 'ew-resize' : (h.part === 'volume' || h.part === 'tuning') ? 'grab' : !on ? 'pointer' : 'default';
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (drag.part === 'dial') {
      const h = view.hit(x, Math.min(Math.max(y, 0), canvas.clientHeight));
      if (h && h.part === 'dial') tuneTo(h.freq, true);
      else tuneTo(dialFreq(x), true);
    } else if (drag.part === 'tuning' || drag.part === 'volume') {
      const a = view.knobAngle(drag.part, x, y);
      let da = wrapAngle(a - drag.angle);
      // straight across the middle the angle means nothing, so go by the distance there too
      if (drag.slide || Math.abs(da) > 1.4 || view.knobFar(drag.part, x, y) < 0.4) da = (x - drag.px - (y - drag.py)) * 0.028;
      drag.angle = a; drag.px = x; drag.py = y;
      if (drag.part === 'tuning') tuneTo(target + da / (2 * Math.PI) * 360, true);
      else {
        const v = C.clamp(vol + da / (1.5 * Math.PI), 0, 1);
        if (!on && v > vol && v > 0.02) setPower(true);
        setVol(v);
        if (on && v <= 0.005) setPower(false);
      }
    }
  });
  function dialFreq(x) {
    // outside the glass, keep the needle at the nearer end
    const G = view.G, ru = (x - G.ox) / G.k;
    return 530 + (ru - 140) / 720 * 1080;
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (drag.part === 'volume') setPower(!on);
      else if (drag.part === 'dial') { if (!on) setPower(true); }
      else if (!on && drag.part !== 'tuning') setPower(true);
    }
    drag = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
  canvas.addEventListener('wheel', e => {
    const [x, y] = local(e), h = view.hit(x, y);
    if (!h || !['dial', 'tuning', 'volume'].includes(h.part)) return;
    e.preventDefault();
    const dir = (e.deltaY || e.deltaX) > 0 ? -1 : 1;
    if (h.part === 'volume') setVol(vol + dir * 0.04);
    else tuneTo(target + dir * (e.shiftKey ? 10 : 2), false);
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const dir = k === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) seek(dir); else tuneTo(Math.round(target / 5) * 5 + dir * 5, false);
      e.preventDefault();
    } else if (k === ']' || k === 'PageUp' || k === 'n' || k === 'N') { seek(1); e.preventDefault(); }
    else if (k === '[' || k === 'PageDown') { seek(-1); e.preventDefault(); }
    else if (k === '+' || k === '=') setVol(vol + 0.08);
    else if (k === '-' || k === '_') setVol(vol - 0.08);
    else if ((k === ' ' || k === 'p' || k === 'P') && !(e.target.closest && e.target.closest('button, a'))) { setPower(!on); e.preventDefault(); }
  });

  build();
  renderNow(strongest().ch, 'off');

  window.radio = {
    get state() { return { on, freq, target, vol, warm, custom: customSpec, stations: chans.map(ch => ({ id: ch.def.id, level: +strengthOf(ch).toFixed(3), step: ch.sim.step, frames: ch.frames.length })) }; },
    power: setPower, tune: f => tuneTo(f, true), seek, volume: setVol, custom: putOnAir, mute: S.mute,
  };
})();
