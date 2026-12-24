/* Sketch: what every moving drawing in the notebook needs. define(name, { h, touch, make })
   registers one; mount(name, host) brings it to life inside a .sketch element holding a
   canvas, a .tools row and a .say line. A drawing is 400 units wide and h high whatever its
   size on screen. It only runs while its page is open. Exposes window.Sketch. */
(function () {
  'use strict';
  const C = window.Corner, defs = new Map(), W = 400;

  function mount(name, host) {
    const def = defs.get(name), canvas = host.querySelector('canvas'), tools = host.querySelector('.tools'), say = host.querySelector('.say');
    const ctx = window.Pencil.on(canvas), P = window.Pencil.create(ctx), H = def.h, reduced = C.reducedMotion();
    let unit = 0, dirty = true, on = false, looping = false, raf = 0, last = 0, clock = 0, grabbed = null;
    canvas.style.aspectRatio = `${W} / ${H}`;
    canvas.style.touchAction = def.touch || 'manipulation';

    const button = (label, fn, o) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; if (o && o.cls) b.className = o.cls; if (o && o.label) b.setAttribute('aria-label', o.label);
      b.addEventListener('click', () => { fn(b); draw(); });
      (o && o.into || tools).appendChild(b);
      return b;
    };
    const api = {
      W, H, P, ctx, reduced, tools, host,
      rng: C.rng(def.seed || name),
      button,
      check(label, value, fn) {
        const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = value;
        l.className = 'tick'; l.append(i, document.createTextNode(label));
        i.addEventListener('change', () => { fn(i.checked); draw(); });
        tools.appendChild(l);
        return i;
      },
      choice(label, items, value, fn) {
        const f = document.createElement('fieldset'), g = document.createElement('legend'); f.className = 'choice'; g.textContent = label; f.appendChild(g);
        items.forEach(([v, text]) => {
          const l = document.createElement('label'), i = document.createElement('input'); i.type = 'radio'; i.name = name + '-' + label.replace(/\W/g, ''); i.checked = v === value; l.className = 'tick'; l.append(i, document.createTextNode(text));
          i.addEventListener('change', () => { if (i.checked) { fn(v); draw(); } });
          f.appendChild(l);
        });
        tools.appendChild(f);
        return f;
      },
      range(label, min, max, step, value, fn, ends) {
        const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); i.type = 'range'; Object.assign(i, { min, max, step }); i.value = value;
        l.className = 'slide'; s.textContent = label; l.append(s);
        const w = document.createElement('span'); w.className = 'ends';
        if (ends) { const a = document.createElement('small'), b = document.createElement('small'); a.textContent = ends[0]; b.textContent = ends[1]; w.append(a, i, b); } else w.append(i);
        l.append(w);
        i.addEventListener('input', () => { fn(+i.value); draw(); });
        tools.appendChild(l);
        return i;
      },
      say(text) { if (say.textContent !== text) say.textContent = text; },
      redraw() { dirty = true; if (on && !looping) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } },
      // keep calling draw(P, t, dt) until told to stop
      run(yes) { looping = !!yes; if (looping && on) { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); } },
      get running() { return looping; },
      get t() { return clock; },
      // which wobble to draw living things with: it changes a few times a second
      get boil() { return reduced ? 0 : Math.floor(clock * 4) % 3; },
    };
    const s = def.make(api);

    function draw(dt) {
      if (!unit) return;
      dirty = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(unit, 0, 0, unit, 0, 0);
      P.begin(unit, 0);
      s.draw(P, clock, dt || 0);
    }
    function frame(now) {
      if (!on) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      if (looping) { clock += dt; if (s.step) s.step(dt, clock); draw(dt); if (looping) raf = requestAnimationFrame(frame); }
      else if (dirty) draw(0);
    }
    const fit = C.fitCanvas(canvas, { maxDpr: 2, onResize(w, h, dpr) { unit = w > 4 ? canvas.width / W : 0; if (unit) { if (s.resize) s.resize(unit); if (on) draw(0); } } });

    const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const [x, y] = at(e);
      if (s.down && s.down(x, y, e) !== false) { grabbed = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (x1) { /* ignore */ } e.preventDefault(); }
      if (!looping) draw(0);
    });
    canvas.addEventListener('pointermove', e => {
      const [x, y] = at(e);
      if (grabbed === e.pointerId) { if (s.drag) s.drag(x, y, e); if (!looping) api.redraw(); }
      else if (s.hover && e.pointerType === 'mouse') { const c = s.hover(x, y); canvas.style.cursor = c || 'default'; if (!looping && s.hoverDraws) api.redraw(); }
    });
    const up = e => { if (grabbed !== e.pointerId) return; grabbed = null; const [x, y] = at(e); if (s.up) s.up(x, y, e); if (!looping) draw(0); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (grabbed == null && s.leave) { s.leave(); if (!looping) api.redraw(); } });

    return {
      name, api, sketch: s, canvas,
      show() { if (on) return; on = true; last = 0; if (fit.resize) fit.resize(); if (s.show) s.show(); draw(0); if (looping) raf = requestAnimationFrame(frame); },
      hide() { if (!on) return; on = false; cancelAnimationFrame(raf); if (s.hide) s.hide(); },
      draw,
    };
  }

  window.Sketch = { define: (name, def) => defs.set(name, def), mount, has: n => defs.has(n), height: n => defs.get(n).h, names: () => [...defs.keys()], W };
})();
