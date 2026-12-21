/* Terrarium — rendering and interface. */
{
  const C = window.Corner, T = window.Terrarium;
  const $ = C.$;

  // ------------------------------------------------------------------ settings
  const saved = C.store.get('terrarium:settings', {});
  const settings = Object.assign({ abundance: 1, seasonAmp: 0.55, mutScale: 1, start: 'mixed', speed: 1 }, saved);
  const saveSettings = () => C.store.set('terrarium:settings', settings);

  let world = null;
  let paused = C.reducedMotion();
  let speed = [1, 4, 16, 64].includes(settings.speed) ? settings.speed : 1;
  let tool = 'inspect';
  let selected = null, focusSp = 0;
  const cam = { x: 500, y: 320, zoom: 1, follow: false };

  // ------------------------------------------------------------------ canvases
  let grassImg = document.createElement('canvas');
  let grassCtx = null, grassData = null;
  const grassSmooth = document.createElement('canvas');
  const smoothCtx = grassSmooth.getContext('2d');
  let texture = null;
  let streamDirty = true, lastHistLen = 0;
  const canvas = $('#view');
  const fit = C.fitCanvas(canvas, { onResize: () => { clampCam(); } });
  const ctx = fit.ctx;
  const streamCanvas = $('#stream');
  const streamFit = C.fitCanvas(streamCanvas, { onResize: () => { streamDirty = true; } });
  const brainCanvas = document.createElement('canvas');
  brainCanvas.id = 'brain';
  let brainFit = null;


  function night() { return C.theme() === 'dark'; }

  // grass colour lookup (biomass 0..1.2 -> rgb), day and night
  const RAMP_DAY = C.ramp([[0, '#6e5538'], [0.12, '#80703f'], [0.35, '#86a347'], [0.65, '#5f9a3b'], [0.95, '#3f7d2e'], [1.2, '#2c6a24']]);
  const RAMP_NIGHT = C.ramp([[0, '#1d1913'], [0.12, '#242516'], [0.35, '#1f3519'], [0.65, '#1c4320'], [0.95, '#1a5226'], [1.2, '#1f6a2e']]);
  let lut = null, lutNight = null;
  function buildLut() {
    lutNight = night();
    const ramp = lutNight ? RAMP_NIGHT : RAMP_DAY;
    lut = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const c = ramp(i / 255 * 1.2);
      lut[i * 3] = c[0]; lut[i * 3 + 1] = c[1]; lut[i * 3 + 2] = c[2];
    }
  }

  function updateGrassImage() {
    if (!lut || lutNight !== night()) buildLut();
    const g = world.grass, n = g.length;
    const d = grassData.data;
    for (let i = 0; i < n; i++) {
      let v = (g[i] / 1.2 * 255) | 0;
      if (v > 255) v = 255; else if (v < 0) v = 0;
      const j = i * 4, k = v * 3;
      d[j] = lut[k]; d[j + 1] = lut[k + 1]; d[j + 2] = lut[k + 2]; d[j + 3] = 255;
    }
    grassCtx.putImageData(grassData, 0, 0);
    // upscale with a little blur so cells read as a soft field, not a grid
    if (grassSmooth.width !== world.fw * 4) { grassSmooth.width = world.fw * 4; grassSmooth.height = world.fh * 4; }
    smoothCtx.filter = 'blur(3px)';
    smoothCtx.imageSmoothingEnabled = true;
    smoothCtx.drawImage(grassImg, -4, -4, grassSmooth.width + 8, grassSmooth.height + 8);
    smoothCtx.filter = 'none';
  }

  // speckles and pebbles so the field reads as ground, rendered once per world
  function buildTexture() {
    const P = world.P, s = 1.5;
    texture = document.createElement('canvas');
    texture.width = P.W * s; texture.height = P.H * s;
    const t = texture.getContext('2d');
    t.scale(s, s);
    const r = C.rng(world.seed + ':texture');
    for (let i = 0; i < 9000; i++) {
      t.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,230,0.07)';
      t.fillRect(r() * P.W, r() * P.H, 0.8 + r() * 1.2, 0.8 + r() * 1.2);
    }
    for (let i = 0; i < 900; i++) {   // little grass tufts
      const x = r() * P.W, y = r() * P.H, h = 2 + r() * 3;
      t.strokeStyle = 'rgba(20,40,10,0.16)'; t.lineWidth = 0.7;
      t.beginPath(); t.moveTo(x, y); t.lineTo(x - 1, y - h); t.moveTo(x, y); t.lineTo(x + 1.2, y - h * 0.8); t.stroke();
    }
    for (let i = 0; i < 70; i++) {    // pebbles
      const x = r() * P.W, y = r() * P.H, rx = 2 + r() * 5, ry = rx * (0.6 + r() * 0.3), rot = r() * Math.PI;
      t.fillStyle = 'rgba(30,25,20,0.35)';
      t.beginPath(); t.ellipse(x + 1, y + 1.5, rx, ry, rot, 0, C.TAU); t.fill();
      const l = 120 + r() * 70 | 0;
      t.fillStyle = `rgb(${l},${l - 8},${l - 18})`;
      t.beginPath(); t.ellipse(x, y, rx, ry, rot, 0, C.TAU); t.fill();
      t.fillStyle = 'rgba(255,255,255,0.25)';
      t.beginPath(); t.ellipse(x - rx * 0.3, y - ry * 0.35, rx * 0.4, ry * 0.3, rot, 0, C.TAU); t.fill();
    }
  }

  // soft glow sprites for night (one per hue bucket)
  const glowCache = new Map();
  function glowSprite(hue) {
    const key = Math.round(hue / 15) % 24;
    let s = glowCache.get(key);
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, `hsla(${key * 15},90%,70%,0.55)`);
    grd.addColorStop(0.4, `hsla(${key * 15},90%,60%,0.18)`);
    grd.addColorStop(1, `hsla(${key * 15},90%,50%,0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    glowCache.set(key, s);
    return s;
  }

  // ------------------------------------------------------------------ world lifecycle
  function newWorld(seedWord) {
    const seed = seedWord || C.seedWord();
    world = new T.World(seed, { start: settings.start, abundance: settings.abundance, seasonAmp: settings.seasonAmp, mutScale: settings.mutScale });
    grassImg.width = world.fw; grassImg.height = world.fh;
    grassCtx = grassImg.getContext('2d');
    grassData = grassCtx.createImageData(world.fw, world.fh);
    buildTexture();
    selected = null; focusSp = 0;
    cam.x = world.P.W / 2; cam.y = world.P.H / 2; cam.zoom = 1; cam.follow = false;
    $('#seedlabel').textContent = 'seed ' + seed;
    $('#set-seed').value = seed;
    streamDirty = true; lastHistLen = 0;
    updateGrassImage();
    renderPanel(true);
  }

  // ------------------------------------------------------------------ camera
  function baseScale() { return Math.min((fit.w - 28) / world.P.W, (fit.h - 28) / world.P.H); }
  function scale() { return baseScale() * cam.zoom; }
  function clampCam() {
    if (!world) return;
    const k = scale(), hw = fit.w / 2 / k, hh = fit.h / 2 / k, W = world.P.W, H = world.P.H;
    cam.x = hw * 2 >= W ? W / 2 : C.clamp(cam.x, hw - 14, W - hw + 14);
    cam.y = hh * 2 >= H ? H / 2 : C.clamp(cam.y, hh - 14, H - hh + 14);
  }
  function toWorld(sx, sy) {
    const k = scale();
    return [(sx - fit.w / 2) / k + cam.x, (sy - fit.h / 2) / k + cam.y];
  }
  function zoomAt(f, sx, sy) {
    const [wx, wy] = toWorld(sx, sy);
    cam.zoom = C.clamp(cam.zoom * f, 1, 7);
    const k = scale();
    cam.x = wx - (sx - fit.w / 2) / k; cam.y = wy - (sy - fit.h / 2) / k;
    clampCam();
  }

  // ------------------------------------------------------------------ drawing
  const VIS = 1.35; // creatures are drawn a little larger than their body for legibility
  function hsl(h, s, l) { return `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`; }

  function draw(time) {
    const W = world.P.W, H = world.P.H, isNight = night();
    ctx.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0);
    ctx.clearRect(0, 0, fit.w, fit.h);
    const k = scale();
    ctx.setTransform(fit.dpr * k, 0, 0, fit.dpr * k, fit.dpr * (fit.w / 2 - cam.x * k), fit.dpr * (fit.h / 2 - cam.y * k));

    // tank shadow + soil
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, -10, -4, W + 20, H + 24, 22); ctx.fill();
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 14); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(grassSmooth, 0, 0, W, H);
    ctx.globalAlpha = isNight ? 0.5 : 1;
    ctx.drawImage(texture, 0, 0, W, H);
    ctx.globalAlpha = 1;

    // meat
    ctx.fillStyle = isNight ? '#a0524a' : '#9a3f33';
    ctx.beginPath();
    for (const m of world.meat) {
      const r = 1.5 + 3 * Math.sqrt(m.e / 60);
      ctx.moveTo(m.x + r, m.y); ctx.arc(m.x, m.y, r, 0, C.TAU);
    }
    ctx.fill();

    const px = k; // screen pixels per world unit
    const detail = px * 5 * VIS > 5;

    // night glow underlay
    if (isNight) {
      ctx.globalCompositeOperation = 'lighter';
      const ga = C.clamp(160 / (world.creatures.length + 1), 0.28, 0.9);
      for (const c of world.creatures) {
        const s = c.r * 5;
        ctx.globalAlpha = focusSp && c.sp !== focusSp ? 0.12 : ga;
        ctx.drawImage(glowSprite(c.g.hue), c.x - s, c.y - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    for (const c of world.creatures) {
      ctx.globalAlpha = focusSp && c.sp !== focusSp ? 0.22 : 1;
      drawCreature(c, time, isNight, detail);
    }
    ctx.globalAlpha = 1;

    // what the selected creature perceives
    if (selected && selected.alive) drawPerception(selected, px);

    ctx.restore();
    drawGlass(W, H, isNight);
  }

  function drawCreature(c, time, isNight, detail) {
    const r = c.r * VIS, a = c.a, ca = Math.cos(a), sa = Math.sin(a), g = c.g;
    const hue = g.hue, sat = 42 + 40 * g.diet, light = isNight ? 64 : 55;
    if (detail) {
      // tail
      const wig = Math.sin(time * 10 + c.id) * 0.6 * Math.min(1, c.v / 1.4);
      ctx.strokeStyle = hsl(hue, sat, light - 16);
      ctx.lineWidth = r * 0.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x - ca * r * 0.7, c.y - sa * r * 0.7);
      ctx.quadraticCurveTo(c.x - ca * r * 1.5 + sa * wig * r * 0.4, c.y - sa * r * 1.5 - ca * wig * r * 0.4,
        c.x - ca * r * 2.1 - sa * wig * r, c.y - sa * r * 2.1 + ca * wig * r);
      ctx.stroke();
    }
    // body
    ctx.fillStyle = hsl(hue, sat, light);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r * 1.12, r * 0.9, a, 0, C.TAU); ctx.fill();
    if (!detail) return;
    // shadow side (light comes from the upper left)
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(c.x + r * 0.18, c.y + r * 0.22, r * 0.95, r * 0.7, a, 0, C.TAU); ctx.fill();
    ctx.fillStyle = hsl(hue, sat, light + 4);
    ctx.beginPath(); ctx.ellipse(c.x - r * 0.08, c.y - r * 0.1, r * 0.92, r * 0.7, a, 0, C.TAU); ctx.fill();
    // hunters carry jaws that snap when they bite
    if (g.diet > 0.5) {
      const open = world.tick - c.bitT < 8 ? 0.55 : 0.25;
      const fx = c.x + ca * r * 1.0, fy = c.y + sa * r * 1.0;
      ctx.fillStyle = hsl(hue, 30, isNight ? 85 : 92);
      for (const sgn of [-1, 1]) {
        const ang = a + sgn * open;
        ctx.beginPath();
        ctx.moveTo(fx - sa * sgn * r * 0.35, fy + ca * sgn * r * 0.35);
        ctx.lineTo(fx + Math.cos(ang) * r * 0.75, fy + Math.sin(ang) * r * 0.75);
        ctx.lineTo(fx - sa * sgn * r * 0.05, fy + ca * sgn * r * 0.05);
        ctx.fill();
      }
    }
    // eyes look where it is going
    const ex = c.x + ca * r * 0.42, ey = c.y + sa * r * 0.42, ox = -sa * r * 0.38, oy = ca * r * 0.38;
    ctx.fillStyle = '#fbfaf2';
    ctx.beginPath();
    ctx.arc(ex + ox, ey + oy, r * 0.27, 0, C.TAU); ctx.moveTo(ex - ox + r * 0.27, ey - oy); ctx.arc(ex - ox, ey - oy, r * 0.27, 0, C.TAU);
    ctx.fill();
    ctx.fillStyle = '#16130f';
    const pfx = ca * r * 0.11, pfy = sa * r * 0.11;
    ctx.beginPath();
    ctx.arc(ex + ox + pfx, ey + oy + pfy, r * 0.14, 0, C.TAU); ctx.moveTo(ex - ox + pfx + r * 0.14, ey - oy + pfy); ctx.arc(ex - ox + pfx, ey - oy + pfy, r * 0.14, 0, C.TAU);
    ctx.fill();
    if (c.hurt > 0.5) { // flinch ring
      ctx.strokeStyle = `rgba(255,90,60,${(c.hurt - 0.5) * 1.6})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.5, 0, C.TAU); ctx.stroke();
    }
  }

  function drawPerception(c, px) {
    const R = c.g.sense, lw = 1.5 / px;
    ctx.save();
    ctx.setLineDash([6 / px, 5 / px]);
    ctx.strokeStyle = 'rgba(255,255,240,0.65)'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, C.TAU); ctx.stroke();
    ctx.setLineDash([]);
    // antennae sample points
    const reach = Math.min(R * 0.4, 48) + c.r;
    ctx.fillStyle = 'rgba(255,255,240,0.9)';
    for (const off of [-0.6, 0.6]) {
      const x = c.x + Math.cos(c.a + off) * reach, y = c.y + Math.sin(c.a + off) * reach;
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(x, y); ctx.strokeStyle = 'rgba(255,255,240,0.35)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 2.4 / px * 1.5, 0, C.TAU); ctx.fill();
    }
    if (c.tgt && c.tgt.alive) {
      ctx.strokeStyle = c.g.diet > 0.5 ? 'rgba(255,140,90,0.9)' : 'rgba(140,200,255,0.9)';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.tgt.x, c.tgt.y); ctx.stroke();
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / px;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r * VIS * 1.6, 0, C.TAU); ctx.stroke();
    ctx.restore();
  }

  function drawGlass(W, H, isNight) {
    ctx.save();
    // frame
    ctx.lineWidth = 9;
    const fg = ctx.createLinearGradient(0, 0, W, H);
    fg.addColorStop(0, isNight ? 'rgba(170,210,200,0.35)' : 'rgba(230,250,245,0.75)');
    fg.addColorStop(0.5, isNight ? 'rgba(120,160,150,0.18)' : 'rgba(190,225,215,0.45)');
    fg.addColorStop(1, isNight ? 'rgba(170,210,200,0.3)' : 'rgba(230,250,245,0.65)');
    ctx.strokeStyle = fg;
    roundRect(ctx, -4.5, -4.5, W + 9, H + 9, 18); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.8)';
    roundRect(ctx, -8, -8, W + 16, H + 16, 21); ctx.stroke();
    // inner edge shade
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    roundRect(ctx, 1, 1, W - 2, H - 2, 13); ctx.stroke();
    // reflections on the glass
    ctx.beginPath(); roundRect(ctx, 0, 0, W, H, 14); ctx.clip();
    ctx.fillStyle = isNight ? 'rgba(200,230,255,0.04)' : 'rgba(255,255,255,0.09)';
    ctx.beginPath(); ctx.moveTo(W * 0.08, 0); ctx.lineTo(W * 0.2, 0); ctx.lineTo(W * 0.02, H); ctx.lineTo(-W * 0.1, H); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W * 0.24, 0); ctx.lineTo(W * 0.27, 0); ctx.lineTo(W * 0.09, H); ctx.lineTo(W * 0.06, H); ctx.fill();
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  // ------------------------------------------------------------------ side panel
  function dietTag(d) { return d > 0.65 ? 'hunter' : d > 0.35 ? 'omnivore' : 'grazer'; }
  function speciesColor(S) { return hsl(S.hue, 55, 55); }
  function avgDiet(spId) {
    let s = 0, n = 0;
    for (const c of world.creatures) if (c.sp === spId) { s += c.g.diet; n++; }
    return n ? s / n : 0;
  }

  let lastSpeciesKey = '';
  function renderPanel(force) {
    const pop = world.creatures.length, alive = world.aliveSpecies();
    $('#s-pop').textContent = C.fmt(pop);
    $('#s-species').textContent = alive.length;
    $('#s-gen').textContent = world.maxGen;
    $('#hud-day').textContent = `Year ${world.year}, day ${world.day % Math.round(world.P.seasonLen / 100) + 1}`;
    const season = world.seasonName();
    $('#hud-season').textContent = season[0].toUpperCase() + season.slice(1) + (paused ? ' · paused' : '');
    let hunters = 0; for (const c of world.creatures) if (c.g.diet > 0.5) hunters++;
    $('#hud-pop').textContent = `${pop - hunters} grazers · ${hunters} hunters`;

    // species list (rebuilt only when it changes)
    const top = alive.slice(0, 7);
    const key = top.map(S => S.id + ':' + S.count).join(',') + '|' + focusSp;
    if (force || key !== lastSpeciesKey) {
      lastSpeciesKey = key;
      $('#species').innerHTML = top.length ? top.map(S => {
        const tag = dietTag(avgDiet(S.id));
        return `<li><button data-sp="${S.id}" aria-pressed="${focusSp === S.id}" title="Highlight ${C.esc(S.name)} in the tank">
          <span class="dot" style="background:${speciesColor(S)}"></span>
          <span class="sname">${C.esc(S.name)}</span><span class="tag ${tag}">${tag}</span><span class="count">${S.count}</span></button></li>`;
      }).join('') : '<li class="empty">Nothing lives here any more.</li>';
    }

    // notes
    const ev = world.events.slice(-8).reverse();
    $('#notes').innerHTML = ev.map(e => `<li><time>Day ${Math.floor(e.t / 100)}</time>${C.esc(e.text)}</li>`).join('');

    renderInspector();
  }

  let inspectBuiltFor = null;
  function renderInspector() {
    const box = $('#inspect');
    if (!selected) {
      if (inspectBuiltFor !== 'none') {
        box.innerHTML = '<p class="empty">Click any creature in the tank to see its body, its lineage and its brain thinking in real time.</p>';
        inspectBuiltFor = 'none';
      }
      return;
    }
    const c = selected, S = world.species.get(c.sp);
    if (inspectBuiltFor !== c) {
      inspectBuiltFor = c;
      box.innerHTML = `
        <div class="who"><span class="dot" style="background:${hsl(c.g.hue, 55, 55)}"></span>
          <b>${C.esc(S ? S.name : 'Unknown')} #${c.id}</b><span class="tag ${dietTag(c.g.diet)}">${dietTag(c.g.diet)}</span></div>
        <div class="small muted" id="i-life"></div>
        <div class="bars" id="i-bars"></div>
        <div id="i-brain-wrap"></div>
        <div class="small muted">Brain: ${T.N_IN} senses → ${T.N_HID} hidden neurons → ${T.N_OUT} actions. Lines show signals flowing right now: warm excites, cool inhibits.</div>
        <div class="row"><button id="i-follow" aria-pressed="${cam.follow}">Follow</button><button id="i-release">Let go</button></div>`;
      $('#i-brain-wrap').appendChild(brainCanvas);
      if (!brainFit) brainFit = C.fitCanvas(brainCanvas);
      else brainFit.resize();
      $('#i-follow').onclick = () => {
        cam.follow = !cam.follow;
        if (cam.follow && cam.zoom < 2.5) cam.zoom = 3;
        $('#i-follow').setAttribute('aria-pressed', cam.follow);
      };
      $('#i-release').onclick = () => { selected = null; cam.follow = false; renderInspector(); };
    }
    const tr = T.TRAITS;
    const norm = (k) => (c.g[k] - tr[k][0]) / (tr[k][1] - tr[k][0]);
    const rows = [['energy', c.alive ? Math.max(0, c.e) / c.eMax : 0, c.alive ? `${Math.max(0, c.e).toFixed(0)} / ${c.eMax.toFixed(0)}` : '—'],
      ['size', norm('size'), c.g.size.toFixed(1)], ['speed', norm('speed'), c.g.speed.toFixed(2)],
      ['senses', norm('sense'), c.g.sense.toFixed(0)], ['diet', c.g.diet, c.g.diet < 0.35 ? 'plants' : c.g.diet > 0.65 ? 'meat' : 'both']];
    $('#i-bars').innerHTML = rows.map(([n, v, txt]) =>
      `<span>${n}</span><span class="bar"><i style="width:${(C.clamp(v, 0, 1) * 100).toFixed(0)}%;${n === 'diet' ? 'background:var(--hunter)' : ''}"></i></span><span>${txt}</span>`).join('');
    const ageDays = Math.floor(c.age / 100);
    $('#i-life').textContent = c.alive
      ? `Generation ${c.gen} · ${ageDays} days old · ${c.kids} ${c.kids === 1 ? 'child' : 'children'}`
      : `Died on day ${Math.floor((c.diedAt || world.tick) / 100)}, aged ${ageDays} days, leaving ${c.kids} ${c.kids === 1 ? 'child' : 'children'}.`;
  }

  function drawBrain() {
    if (!selected || !brainFit) return;
    const c = selected, b = brainFit.ctx, w = brainFit.w, h = brainFit.h;
    b.clearRect(0, 0, w, h);
    const nI = T.N_IN, nH = T.N_HID, nO = T.N_OUT, W = c.g.w, WIH = T.W_IH;
    b.font = '13px Recursive, system-ui, sans-serif';
    let lw = 0;
    for (const s of T.INPUTS) lw = Math.max(lw, b.measureText(s).width);
    const xi = Math.ceil(lw) + 16, xo = w - 62, xh = Math.round((xi + xo) / 2);
    const yi = i => 9 + i * (h - 18) / (nI - 1);
    const yh = j => h / 2 + (j - (nH - 1) / 2) * 26;
    const yo = k => h / 2 + (k - (nO - 1) / 2) * 52;
    const warm = [255, 150, 95], cool = [120, 190, 255];
    const line = (x1, y1, x2, y2, s) => {
      const a = Math.min(0.95, Math.abs(s) * 0.45);
      if (a < 0.06) return;
      const col = s > 0 ? warm : cool;
      b.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`;
      b.lineWidth = 0.6 + Math.min(2.4, Math.abs(s));
      b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    };
    for (let j = 0; j < nH; j++) for (let i = 0; i < nI; i++) line(xi, yi(i), xh, yh(j), W[j * nI + i] * c.inp[i]);
    for (let k = 0; k < nO; k++) {
      for (let j = 0; j < nH; j++) line(xh, yh(j), xo, yo(k), W[WIH + k * (nH + 1) + j] * c.hid[j]);
    }
    const node = (x, y, v, r) => {
      const col = v > 0 ? warm : cool, m = Math.min(1, Math.abs(v));
      b.fillStyle = `rgb(${Math.round(40 + (col[0] - 40) * m)},${Math.round(55 + (col[1] - 55) * m)},${Math.round(45 + (col[2] - 45) * m)})`;
      b.beginPath(); b.arc(x, y, r, 0, C.TAU); b.fill();
      b.strokeStyle = 'rgba(255,255,255,0.35)'; b.lineWidth = 1; b.stroke();
    };
    b.font = '13px Recursive, system-ui, sans-serif';
    b.textBaseline = 'middle';
    const ink = getComputedStyle(document.body).color;
    for (let i = 0; i < nI; i++) {
      node(xi, yi(i), c.inp[i], 4.5);
      b.fillStyle = ink; b.globalAlpha = 0.45 + 0.55 * Math.min(1, Math.abs(c.inp[i]));
      b.textAlign = 'right'; b.fillText(T.INPUTS[i], xi - 9, yi(i));
      b.globalAlpha = 1;
    }
    for (let j = 0; j < nH; j++) node(xh, yh(j), c.hid[j], 6);
    for (let k = 0; k < nO; k++) {
      node(xo, yo(k), c.out[k], 8);
      b.fillStyle = ink; b.textAlign = 'left';
      b.fillText(T.OUTPUTS[k], xo + 13, yo(k) - 8);
      b.globalAlpha = 0.7; b.fillText(c.out[k].toFixed(2), xo + 13, yo(k) + 8); b.globalAlpha = 1;
    }
  }

  function drawStream() {
    const hist = world.history, sc = streamFit.ctx, w = streamFit.w, h = streamFit.h;
    sc.clearRect(0, 0, w, h);
    if (hist.length < 2) return;
    const n = hist.length, t0 = hist[0].t, t1 = hist[n - 1].t;
    // winters as faint bands
    const L = world.P.seasonLen;
    sc.fillStyle = night() ? 'rgba(160,200,255,0.06)' : 'rgba(220,240,255,0.08)';
    for (let y0 = Math.floor(t0 / L) * L; y0 < t1; y0 += L) {
      const a = Math.max(t0, y0 + 0.75 * L), bnd = Math.min(t1, y0 + L);
      if (bnd > a) sc.fillRect((a - t0) / (t1 - t0) * w, 0, (bnd - a) / (t1 - t0) * w, h);
    }
    const ids = new Set();
    for (const e of hist) for (const [id] of e.counts) ids.add(id);
    const order = Array.from(ids).sort((a, b) => a - b);
    const m = order.length, idx = new Map(order.map((id, i) => [id, i]));
    const vals = new Float32Array(n * m), tot = new Float32Array(n);
    let maxTot = 1;
    for (let t = 0; t < n; t++) {
      for (const [id, cnt] of hist[t].counts) { vals[t * m + idx.get(id)] = cnt; tot[t] += cnt; }
      if (tot[t] > maxTot) maxTot = tot[t];
    }
    const ky = (h - 10) / maxTot, kx = w / (n - 1);
    const cum = new Float32Array(n);
    for (let s = 0; s < m; s++) {
      let any = false;
      for (let t = 0; t < n; t++) if (vals[t * m + s] > 0) { any = true; break; }
      if (!any) continue;
      const S = world.species.get(order[s]);
      sc.fillStyle = S ? hsl(S.hue, 50, focusSp && focusSp !== S.id ? 30 : 55) : '#888';
      sc.beginPath();
      for (let t = 0; t < n; t++) {
        const y = h / 2 - tot[t] * ky / 2 + cum[t] * ky;
        if (t === 0) sc.moveTo(0, y); else sc.lineTo(t * kx, y);
      }
      for (let t = n - 1; t >= 0; t--) sc.lineTo(t * kx, h / 2 - tot[t] * ky / 2 + (cum[t] + vals[t * m + s]) * ky);
      sc.closePath(); sc.fill();
      for (let t = 0; t < n; t++) cum[t] += vals[t * m + s];
    }
    $('#stream-from').textContent = 'day ' + Math.floor(t0 / 100);
    $('#stream-to').textContent = 'day ' + Math.floor(t1 / 100);
  }

  // ------------------------------------------------------------------ interaction
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.offsetX, y: e.offsetY, cx: cam.x, cy: cam.y, moved: false };
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) { canvas.style.cursor = tool === 'inspect' ? 'pointer' : 'crosshair'; return; }
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (drag.moved && cam.zoom > 1) {
      const k = scale();
      cam.x = drag.cx - dx / k; cam.y = drag.cy - dy / k; cam.follow = false;
      const fb = $('#i-follow'); if (fb) fb.setAttribute('aria-pressed', 'false');
      clampCam();
    }
  });
  canvas.addEventListener('pointerup', e => {
    if (drag && !drag.moved) click(e.offsetX, e.offsetY);
    drag = null;
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY);
  }, { passive: false });

  function click(sx, sy) {
    const [x, y] = toWorld(sx, sy);
    if (x < 0 || y < 0 || x > world.P.W || y > world.P.H) return;
    if (tool === 'inspect') {
      const c = world.pick(x, y, 18 / scale() + 6);
      selected = c; cam.follow = cam.follow && !!c;
      inspectBuiltFor = null;
      renderInspector();
      if (c && window.innerWidth <= 900) { /* keep the tank in view on phones */ }
    } else if (tool === 'feed') {
      world.dropFood(x, y, 45);
      updateGrassImage();
    } else {
      world.addAt(x, y, tool);
      renderPanel(true);
    }
  }

  $('#zoom-in').onclick = () => {
    if (selected && selected.alive) { cam.zoom = C.clamp(cam.zoom * 1.5, 1, 7); cam.x = selected.x; cam.y = selected.y; clampCam(); }
    else zoomAt(1.5, fit.w / 2, fit.h / 2);
  };
  $('#zoom-out').onclick = () => { zoomAt(1 / 1.5, fit.w / 2, fit.h / 2); if (cam.zoom === 1) cam.follow = false; };

  function setPaused(p) {
    paused = p;
    $('#play').textContent = paused ? 'Play' : 'Pause';
    $('#play').classList.toggle('primary', paused);
    renderPanel();
  }
  $('#play').onclick = () => setPaused(!paused);
  for (const b of document.querySelectorAll('[data-speed]')) {
    b.onclick = () => {
      speed = +b.dataset.speed; settings.speed = speed; saveSettings();
      for (const o of document.querySelectorAll('[data-speed]')) o.setAttribute('aria-pressed', o === b);
      if (paused) setPaused(false);
    };
  }
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.onclick = () => {
      tool = b.dataset.tool;
      for (const o of document.querySelectorAll('[data-tool]')) o.setAttribute('aria-pressed', o === b);
    };
  }
  $('#reset').onclick = () => newWorld();
  $('#seed-go').onclick = () => newWorld($('#set-seed').value.trim() || undefined);
  $('#set-seed').addEventListener('keydown', e => { if (e.key === 'Enter') newWorld(e.target.value.trim() || undefined); });

  $('#species').addEventListener('click', e => {
    const b = e.target.closest('[data-sp]');
    if (!b) return;
    const id = +b.dataset.sp;
    focusSp = focusSp === id ? 0 : id;
    streamDirty = true;
    renderPanel(true);
  });

  // settings sliders
  const sliders = [
    ['abundance', 'set-abundance', 'o-abundance', v => world.P.abundance = v, v => Math.round(v * 100) + '%'],
    ['seasonAmp', 'set-season', 'o-season', v => world.P.seasonAmp = v, v => v < 0.05 ? 'none' : Math.round(v * 100) + '%'],
    ['mutScale', 'set-mut', 'o-mut', v => world.P.mutScale = v, v => '×' + v.toFixed(1)],
  ];
  for (const [key, id, oid, apply, show] of sliders) {
    const el = $('#' + id), out = $('#' + oid);
    el.value = settings[key]; out.textContent = show(settings[key]);
    el.addEventListener('input', () => {
      const v = +el.value; settings[key] = v; saveSettings();
      out.textContent = show(v); if (world) apply(v);
    });
  }
  const startSel = $('#set-start');
  startSel.value = settings.start;
  startSel.addEventListener('change', () => { settings.start = startSel.value; saveSettings(); });

  window.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
    else if (e.key === 'Escape' && selected) { e.preventDefault(); selected = null; cam.follow = false; renderInspector(); }
    else if (['1', '2', '3', '4'].includes(e.key)) document.querySelectorAll('[data-speed]')[+e.key - 1].click();
  }, true);

  C.onTheme(() => { buildLut(); updateGrassImage(); streamDirty = true; });

  // a handle for the curious (and for testing): terrarium.world in the console
  window.terrarium = {
    get world() { return world; },
    screenOf(c) { const k = scale(); return [(c.x - cam.x) * k + fit.w / 2, (c.y - cam.y) * k + fit.h / 2]; },
  };

  // ------------------------------------------------------------------ main loop
  let acc = 0, frame = 0, lastPanel = 0;
  newWorld();
  setPaused(paused);

  C.loop((dt, time) => {
    if (!paused) {
      acc += dt * 60 * speed;
      const start = performance.now();
      let steps = 0;
      while (acc >= 1) {
        world.step(); acc -= 1; steps++;
        if (performance.now() - start > 14) { acc = 0; break; }
      }
      if (steps && frame % 2 === 0) updateGrassImage();
    }
    if (cam.follow && selected) {
      if (selected.alive) { cam.x += (selected.x - cam.x) * 0.12; cam.y += (selected.y - cam.y) * 0.12; clampCam(); }
      else cam.follow = false;
    }
    draw(time);
    drawBrain();
    if (world.history.length !== lastHistLen || streamDirty) { lastHistLen = world.history.length; streamDirty = false; drawStream(); }
    if (time - lastPanel > 0.25) { lastPanel = time; renderPanel(); }
    frame++;
  });
}
