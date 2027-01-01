/* Games box: Songbird. A mechanical bird sings the beginning of a tune; you play it back on the steel comb, and it sings a
   little more. tunes.js finds the tune, birdbox.js draws the box, the sounds are those of the Music box. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, S = G.sound, B = window.Birdbox, { words } = G, Cap = s => s[0].toUpperCase() + s.slice(1);
  const MOST = { five: 3, eight: 3, ear: 3, two: 2 }, WHO = ['Silver', 'Brass'], ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  const notes = n => `${words(n)} ${n === 1 ? 'note' : 'notes'}`, every = n => (n === 1 ? 'the one note' : n === 2 ? 'both notes' : `all ${words(n)}`);

  // ------------------------------------------------------------------ sounds: the Music box's comb, and a whistle for the bird
  let synth = null;
  function voice() { if (!synth && window.BoxSynth) { try { synth = window.BoxSynth.create(); } catch (e) { synth = null; } } if (synth) synth.resume(); return synth; }
  const pluck = (midi, vel, wait = 0) => { if (synth && S.on) synth.pluck(midi, synth.now + wait, vel, 0); };
  // the bird's voice, an octave above the comb and well behind it: a whistle that slides into its note and wavers a little
  function whistle(midi, dur, wait = 0, vol = 0.03, from = 0.95) {
    if (!synth || !S.on) return; const ac = synth.ctx, t = synth.now + Math.max(0, wait), f = 440 * Math.pow(2, (midi + 12 - 69) / 12), o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), m = ac.createGain(), end = t + Math.max(0.09, dur);
    o.frequency.setValueAtTime(f * from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); l.frequency.value = 6.2; m.gain.setValueAtTime(0, t); m.gain.linearRampToValueAtTime(f * 0.009, t + 0.22); l.connect(m); m.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol, Math.max(t + 0.03, end - 0.06)); g.gain.linearRampToValueAtTime(0, end); o.connect(g); g.connect(ac.destination); o.start(t); l.start(t); o.stop(end + 0.02); l.stop(end + 0.02);
  }

  function open(host) {
    const still = host.reduced, rnd = C.rng('bird:' + Math.random());
    let w = 1, h = 1, L = null, bed = null, night = false;
    // the tune, how far it goes this time, and how much of that has been played back
    let level = 'five', seed = '', tune = null, n = 5, k = 0, len = 0, at = 0, left = [3], slips = 0, missed = false, phase = 'ready', T = 0, st = 0, next = 0, heard = 0, who = 0, when = [], done = false, resumed = false, kept = '';
    // how things stand in the box
    let pins = [], pos = 0, posTo = 0, lit = -1, over = -1, ring = [], glow = [], lid = 0, lidTo = 0, hood = 0, hoodTo = 0, face = 1, faceTo = 1, beak = 0, flap = 0, head = 0, headTo = 0, hop = 0, blink = 0, blinkT = 2, turnKey = 0, fly = null, said = '', saidT = 0, coat = 0, speed = 0, nowT = 0;
    const two = () => level === 'two', ear = () => level === 'ear', all = () => (two() ? Math.max(12, tune.notes.length + 2) : tune.steps), known = () => (k ? tune.bits[k - 1] : 0), lane = i => B.dot(n, i);

    // ------------------------------------------------------------------ words
    function speak(html, secs = 0) { said = html; saidT = secs; place(); }
    function place() {
      if (!L) return; if (!said) return host.bubble(''); const b = L.bird; if (phase === 'ready') return host.bubble(said, b.x, b.y - b.ry * 0.1, 220);
      const s = L.small ? -1 : 1, room = L.small ? b.x - b.rx * 0.95 - L.x - 8 : 190; host.bubble(said, b.x, b.y - L.back * 0.42, room); const z = host.bubbleSize(); host.bubble(said, b.x + s * (b.rx * 0.98 + 8 + z.w / 2), b.y - L.back * 0.42, room);
    }
    function tell() {
      const total = tune.notes.length, fresh = two() ? 0 : len - known(), c = two() ? left[who] : left[0], cherries = c ? `${Cap(words(c))} ${c === 1 ? 'cherry' : 'cherries'} left.` : 'The dish is empty: one more slip, and the lid shuts.';
      host.count(phase === 'ready' ? (two() ? 'Two players' : `${total} notes`) : phase === 'turn' ? (two() ? `${WHO[who]}, ${at} of ${len}` : `${at} of ${len} notes`) : phase === 'over' ? (two() ? `${total} notes` : `${known()} of ${total} notes`) : phase === 'encore' ? 'The whole tune' : two() ? `${len} notes` : `Round ${k + 1} of ${tune.bits.length}`);
      if (phase === 'ready' && ear() && !S.on) host.say('<b>The sound is off.</b> <span class="muted">You need it for this one.</span>');
      else if (phase === 'ready') host.say(resumed ? `<b>${two() ? WHO[who] + ' is next' : `Round ${k + 1} of ${tune.bits.length}`}.</b> <span class="muted">Wind it up, and it goes on.</span>` : '<b>Wind it up when you’re ready.</b> <span class="muted">Until then you can try the teeth.</span>');
      else if (phase === 'sing' || phase === 'back' || phase === 'wind') host.say(two() ? `<b>${WHO[who]} begins.</b>` : `<b>Listen.</b> <span class="muted">${Cap(k ? `${notes(fresh)} more, ${words(len)} in all` : notes(len))}.</span>`);
      else if (phase === 'turn') host.say(two() ? (at < len ? `<b>${WHO[who]}: play ${every(len)}</b><span class="muted">, then add one of your own.</span>` : `<b>${WHO[who]}: now add ${len ? 'one' : 'the first note'}.</b>`) : `<b>Your turn.</b> <span class="muted">${Cap(every(len))}, from the start. ${cherries}</span>`);
      else if (phase === 'encore') host.say(`<b>The whole of it</b><span class="muted">${tune.acc ? ', with the second comb' : ''}.</span>`);
      else if (phase === 'over') host.say(two() ? `<b>${Cap(notes(total))}</b> <span class="muted">of your own.</span>` : known() === total ? '<b>You know it by heart.</b>' : `<b>${Cap(notes(known()))} by heart</b> <span class="muted">of ${words(total)}.</span>`);
      host.actions(phase === 'ready' ? [{ id: 'wind', label: resumed ? 'Wind it up again' : 'Wind it up', primary: true, press: wind }]
        : phase === 'sing' || phase === 'back' ? [{ id: 'skip', label: 'I know it already', press: skip }]
          : phase === 'turn' && !two() ? [{ id: 'again', label: 'Hear it again, for a cherry', off: !left[0], press: again }]
            : phase === 'over' || phase === 'encore' ? [{ id: 'hear', label: phase === 'encore' ? 'Stop' : 'Hear the whole tune', press: () => (phase === 'encore' ? finish() : encore()) }, ...(two() ? [] : [{ id: 'same', label: 'The same tune again', press: () => host.same() }])] : []);
    }
    function go(p) { phase = p; T = 0; tell(); }

    // ------------------------------------------------------------------ the course of things
    function begin(lv, s, state) {
      level = lv; seed = s; tune = two() ? { notes: (state ? state.seq : []).map((tooth, i) => ({ t: i, tooth, dur: 1 })), comb: Tunes.FIVE, steps: 12, sp: 0.4, bits: [], title: '', bar: 4 } : Tunes.make(s, lv);
      n = tune.comb.length; k = state ? state.k : 0; left = state ? state.left.slice() : two() ? [MOST.two, MOST.two] : [MOST[lv]]; slips = state ? state.slips : 0; who = state ? state.who : 0; len = two() ? tune.notes.length : tune.bits[k]; at = 0; done = false; resumed = !!state && (k > 0 || slips > 0 || two() && len > 0); kept = ''; when = [];
      const r = C.rng('coat:' + s); coat = r.int(0, B.COATS.length - 1); pins = []; pos = posTo = 0; lit = -1; ring = []; glow = []; lid = lidTo = 0; hood = hoodTo = ear() ? 1 : 0; face = faceTo = 1; beak = flap = head = headTo = hop = 0; fly = null; missed = false; speed = 0; turnKey = 0;
      if (w > 1) lay(); phase = 'ready'; speak(`<p><b>${resumed ? 'Wind it up again' : 'Wind it up'}</b></p>`); tell();
    }
    function wind() { if (phase !== 'ready') return; voice(); host.begun(); speak(''); for (let i = 0; i < 8; i++) setTimeout(() => { if (phase === 'wind') S.tick(); }, 90 * i); go('wind'); }
    function sing() { pins = []; lit = -1; missed = false; next = heard = 0; st = -0.3; at = 0; go('sing'); }
    function spinBack() { pins = []; lit = -1; posTo = 0; at = 0; S.tick(); go('back'); }
    function skip() { if (phase !== 'sing' && phase !== 'back') return; yours(); }
    function yours() { pins = []; posTo = 0; at = 0; lit = ear() ? tune.notes[0].tooth : -1; missed = false; when = []; speed = 0; headTo = 0.28; faceTo = L && L.small ? -1 : 1; go('turn'); speak(two() ? `<p><b>${WHO[who]}</b></p>${len ? `<p>${Cap(words(len))}, then one more</p>` : ''}` : '<p><b>Your turn</b></p>'); }
    function again() { if (phase !== 'turn' || two() || !left[0]) return; left[0]--; eat(); speak(''); spinBack(); host.keep(); }
    function turnDone() { headTo = 0; hop = 1; flap = 1; lit = -1; speak(''); if (S.on) { whistle(tune.comb[n - 1], 0.07, 0.06, 0.022, 0.8); whistle(tune.comb[n - 1] + 2, 0.09, 0.18, 0.022, 0.8); } go('good'); }
    function onward() {
      if (two()) { who = 1 - who; len = tune.notes.length; host.keep(); yours(); return; }
      k++; if (k >= tune.bits.length) { k = tune.bits.length; rhythm(); host.keep(); encore(true); return; }
      len = tune.bits[k]; note(known()); host.keep(); spinBack();
    }
    const note = v => { const b = host.book; b.far = b.far || {}; if (v > (b.far[level] || 0)) b.far[level] = v; };
    // did you keep time? what you left between the notes against what's written, whatever your pace
    function rhythm() {
      const a = []; for (let i = 1; i < when.length; i++) a.push(Math.log2(Math.max(0.02, when[i] - when[i - 1]) / (tune.notes[i].t - tune.notes[i - 1].t))); if (a.length < 6) return; const mid = a.slice().sort((x, y) => x - y)[a.length >> 1], off = a.reduce((s, x) => s + Math.min(1.5, Math.abs(x - mid)), 0) / a.length;
      kept = off < 0.17 ? ' You kept time like a clock.' : off < 0.3 ? ' You kept time rather well, too.' : '';
    }
    // the whole of it, with the second comb: after the last round, or asked for
    function encore(won) { done = !!won; pins = []; lit = -1; next = heard = 0; st = -0.5; at = 0; len = tune.notes.length; hoodTo = 0; lidTo = 1; headTo = 0; speak(''); posTo = 0; go('encore'); }
    function finish() { speed = 0; if (!done) { go('over'); if (!two() && known() < tune.notes.length || two()) lidTo = 0; return; } done = false; go('over'); win(); }
    function win() {
      note(tune.notes.length); const t = tune, kind = t.styleName.toLowerCase(), word = `In the Music box, the word “${C.esc(t.word)}” as ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind} plays ${t.whole ? 'the whole piece' : 'what lies between'}.`;
      host.over({ title: slips ? `By heart, with ${words(slips)} ${slips === 1 ? 'slip' : 'slips'}` : 'By heart, without a slip', text: `“${C.esc(t.title)}”, ${notes(t.notes.length)} in ${t.keyName}.${kept} ${word}`, solved: true, clean: !slips, score: slips, again: 'Another tune' });
    }
    function lose() {
      if (two()) { const b = host.book; b.long = Math.max(b.long || 0, len); tell(); host.over({ title: `${WHO[1 - who]} wins`, text: `${WHO[who]} lost the thread at the ${ORD[at + 1] || (at + 1) + 'th'} of ${notes(len)}.`, solved: false, again: 'Another game' }); return; }
      const v = known(), best = (host.book.far || {})[level] || 0; note(v); tell();
      host.over({ title: v ? `${Cap(notes(v))} by heart` : 'The lid is shut', text: `The tune has ${words(tune.notes.length)}.${best > v ? ` Your best ${({ five: 'on five teeth', eight: 'on eight teeth', ear: 'by ear' })[level]} is ${words(best)}.` : ''} It’s easier the second time.`, solved: false, same: true, again: 'The same tune again' });
    }

    // ------------------------------------------------------------------ hands
    function sound(i, vel = 0.85, wait) { pluck(tune.comb[i], vel, wait); }
    function swing(i, a = 1) { ring[i] = { a, t: 0 }; glow[i] = a; }
    function press(i) {
      if (i < 0 || i >= n) return; voice();
      if (phase === 'ready' || phase === 'over') { sound(i); swing(i); return; }
      if (phase === 'sing' || phase === 'back' || phase === 'wind') { ring[i] = { a: 0.35, t: 0 }; S.tap(); if (phase === 'sing') speak('<p>Let it sing first</p>', 1.2); return; }
      if (phase !== 'turn') return;
      if (two() && at === len) { tune.notes.push({ t: len, tooth: i, dur: 1 }); right(i); turnDone(); return; }
      if (i === tune.notes[at].tooth) { right(i); if (two() ? false : at === len) turnDone(); else { tell(); if (two() && at === len) speak('<p><b>Now add one</b></p>'); } return; }
      wrong(i);
    }
    function right(i) { sound(i); swing(i); when.push(nowT); pins.push({ t: tune.notes[at].t, lane: i, c: lane(i) }); posTo = tune.notes[at].t; at++; lit = -1; missed = false; faceTo = i < n / 2 - 0.01 ? -1 : 1; head = -0.16; if (at === 1 || said) speak(''); }
    function wrong(i) {
      const want = tune.notes[at].tooth; sound(i, 0.6); ring[i] = { a: 0.6, t: 0 }; faceTo = L.small ? -1 : 1; const where = want > i ? 'Higher' : 'Lower';
      if (ear() && !missed) { missed = true; headTo = want > i ? -0.3 : 0.45; speak(`<p><b>${where}</b></p>`); host.say(`<b>${where}.</b> <span class="muted">The first miss at a note is free.</span>`); return; }
      S.bad(); slips++; when = []; lit = want; headTo = 0.28; const c = two() ? who : 0; if (!left[c]) { at = Math.max(0, at); headTo = 0; speak('<p><b>That was the last</b></p>'); lidTo = 1; go('lost'); return; }
      left[c]--; eat(); speak(`<p><b>It’s ${want + 1}</b></p>`); tell(); host.keep();
    }
    function eat() { const c = two() ? who : 0, d = c === 0 && two() ? L.other : L.dish, [x, y, r] = B.berryAt(L, d, left[c], two() ? 2 : 3); fly = { x, y, r, t: 0 }; faceTo = d === L.other ? -1 : 1; }

    // ------------------------------------------------------------------ time
    function step(dt) {
      T += dt; const ease = (a, b, v) => a + (b - a) * (still ? 1 : 1 - Math.exp(-v * dt));
      if (phase === 'wind') { turnKey += dt * 7; if (T > 0.45) lidTo = 1; if (T > 1.15) { if (two()) yours(); else sing(); } }
      else if (phase === 'back') { if (T > 0.5) sing(); }
      else if (phase === 'sing' || phase === 'encore') {
        const was = st; st += dt; const N = tune.notes, sp = tune.sp, enc = phase === 'encore'; speed = 1; turnKey += dt * 0.5;
        // the sounds are ordered a little ahead of their time, so that they come exactly
        for (; next < len && N[next].t * sp < st + 0.09; next++) { const q = N[next], wait = Math.max(0, q.t * sp - st); sound(q.tooth, q.vel || 0.85, wait); whistle(tune.comb[q.tooth], Math.min(0.5, q.dur * sp * 0.8), wait); }
        for (; heard < len && N[heard].t * sp <= st; heard++) { const q = N[heard]; beak = 1; if (!ear() || enc) { swing(q.tooth); pins.push({ t: q.t, lane: q.tooth, c: lane(q.tooth) }); } faceTo = enc ? (Math.floor(q.t / tune.bar) % 2 ? -1 : 1) : ear() ? faceTo : q.tooth < n / 2 - 0.01 ? -1 : 1; head = -0.1 - (ear() && !enc ? 0 : 0.22 * q.tooth / n); if (enc && q.t % tune.bar === 0) { flap = 1; hop = 0.7; } }
        if (enc && tune.acc) for (const q of tune.acc) { const a = q.t * sp; if (a >= was + 0.09 && a < st + 0.09 || was < -0.45 && a < 0) pluck(q.midi, q.vel, Math.max(0, a - st)); if (a > was && a <= st) pins.push({ t: q.t, lane: C.clamp((q.midi - 55) / 30, 0, 1) * (n - 1), c: [41, 60, 70], small: true }); }
        pos = posTo = Math.max(0, st / sp); const end = N.length ? N[len - 1].t * sp : 0, tail = enc ? 1.5 : Math.min(0.75, Math.max(0.4, (N[len - 1] ? N[len - 1].dur : 1) * sp)); if (st > end + tail) { speed = 0; if (enc) finish(); else yours(); }
      } else if (phase === 'good') { if (T > 0.75) onward(); }
      else if (phase === 'lost') { if (T > 1.0) lidTo = 0; if (T > 1.9) { speak(''); S.wood(0.5); lit = -1; go('over'); lose(); } }
      if (phase !== 'sing' && phase !== 'encore') pos = ease(pos, posTo, phase === 'back' ? 11 : 16);
      lid = ease(lid, lidTo, 7); hood = ease(hood, hoodTo, 5); face = ease(face, faceTo, 13); beak = Math.max(0, beak - dt * 5.5); head = ease(head, headTo, 7); flap = still ? 0 : Math.max(0, flap - dt * 1.5); hop = still ? 0 : Math.max(0, hop - dt * 1.9); blinkT -= dt; if (blinkT < 0) { blink = 1; blinkT = rnd.float(1.8, 5); } blink = Math.max(0, blink - dt * 7);
      for (let i = 0; i < n; i++) { if (ring[i]) { ring[i].t += dt; if (ring[i].t > 1.6) ring[i] = null; } if (glow[i]) glow[i] = Math.max(0, glow[i] - dt * (glow[i] > 0.75 ? 1.5 : 2.4)); }
      if (fly) { fly.t += dt / 0.6; if (fly.t >= 1) { fly = null; beak = 1; head = -0.45; S.plop(0.35); } } if (saidT > 0 && (saidT -= dt) <= 0) speak('');
    }
    // only the well with the drum and the comb, the back with the bird, and the key ever change: each is painted when something in it does
    let fullPaint = true, shade = null, rest = [], seen = [];
    function paint(g) {
      if (!L) return; const d = host.dpr, awake = phase === 'turn' || phase === 'ready' || phase === 'over', b = L.bird; if (fullPaint) { fullPaint = false; seen = []; g.clearRect(0, 0, w, h); g.drawImage(bed, 0, 0, w, h); if (shade) g.drawImage(shade, 0, 0, w, h); }
      const area = (k, sig, x, y, a, c, draw, after) => { const now = sig.join(); if (seen[k] === now) return; seen[k] = now; const X = Math.max(0, Math.floor(x * d)), Y = Math.max(0, Math.floor(y * d)), W = Math.min(bed.width, Math.ceil((x + a) * d)) - X, H = Math.min(bed.height, Math.ceil((y + c) * d)) - Y; if (W < 1 || H < 1) return; const to = im => g.drawImage(im, X, Y, W, H, X / d, Y / d, W / d, H / d); g.save(); g.beginPath(); g.rect(X / d, Y / d, W / d, H / d); g.clip(); to(bed); draw(); if (shade) to(shade); if (after) after(); g.restore(); };
      const lively = i => ring[i] && !still || glow[i] > 0.005 || over === i || lit === i;
      area(0, [pos, hood, speed, over, lit, awake, pins.length, glow.map(x => (x ? x.toFixed(3) : 0)), !still && ring.some(Boolean) ? nowT : 0], L.rec.x - 3, L.rec.y - 3, L.rec.w + 7, L.rec.h + 7, () => { B.wheels(g, L, pos, all(), speed); B.pins(g, L, pins, pos, all()); B.hood(g, L, hood); B.comb(g, L, still ? [] : ring, glow, over, lit, awake, lively, rest[+awake]); }, () => { if (night) B.lights(g, L, glow, lit); });
      area(1, [lid, face, beak, head, flap && nowT, hop, blink, fly && fly.t, said, phase === 'turn', k, who, left], L.x, L.y - 34, L.W, L.back + 31, () => {
        if (!two()) { B.rounds(g, L, Math.min(k, tune.bits.length), tune.bits.length); B.dish(g, L, L.dish, left[0], 3); }
        else for (const c of [0, 1]) { const e = c ? L.dish : L.other, on = who === c && phase === 'turn', r = L.dish.r; if (on) { const z = g.createRadialGradient(e.x, e.y, r * 0.5, e.x, e.y, r * 1.7); z.addColorStop(0, 'rgba(255,224,150,.55)'); z.addColorStop(1, 'rgba(255,224,150,0)'); g.fillStyle = z; g.fillRect(e.x - r * 1.7, e.y - r * 1.7, r * 3.4, r * 3.4); } B.dish(g, L, e, left[c], 2, c ? '#b8862f' : '#8d979f'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${L.small ? 13 : 16}px Recursive, sans-serif`; g.fillStyle = on ? '#ffe7b0' : 'rgba(230,200,150,.75)'; g.fillText(WHO[c], e.x, e.y - r * 1.22); }
        B.birdIn(g, L, lid, { face, open: beak, flap: flap * (0.55 + 0.45 * Math.sin(nowT * 34)), head, up: C.clamp((lid - 0.62) / 0.3, 0, 1) + (hop > 0 ? 0.13 * Math.abs(Math.sin(hop * 9)) : 0), blink, coat, seed });
        if (fly) { const q = fly.t, X = C.lerp(fly.x, b.x + face * 34 * b.s, q), Y = C.lerp(fly.y, b.y - 62 * b.s, q) - Math.sin(q * Math.PI) * L.back * 0.35; B.cherry(g, X, Y, fly.r * (1 - 0.35 * q), q < 0.9); }
      }, () => { if (said && phase !== 'ready') { const s = L.small ? -1 : 1, z = host.bubbleSize(), y = b.y - L.back * 0.42, x = b.x + s * (b.rx * 0.98 + 8); if (z.w) { g.fillStyle = night ? '#262a20' : '#fffdf5'; g.beginPath(); g.moveTo(x + s * 6, y - 8); g.lineTo(x - s * 13, y + 3); g.lineTo(x + s * 6, y + 9); g.fill(); } } });
      area(2, [still ? 0 : turnKey], L.key.x - 30 * L.key.s, L.y + L.H - 7, 60 * L.key.s, 40 * L.key.s, () => B.key(g, L, still ? 0.4 : turnKey + 0.4));
    }
    function lay() { fullPaint = true; L = B.layout(w, h, n); night = C.theme() === 'dark'; bed = B.bed(L, two() ? {} : { title: tune.title, key: `${tune.title.startsWith(tune.styleName) ? 'in' : tune.styleName + ' in'} ${tune.keyName}` }, host.dpr); shade = night ? B.shade(L, host.dpr) : null; rest = [B.resting(L, false, host.dpr), B.resting(L, true, host.dpr)]; }
    const onLid = p => { const b = L.bird; return Math.abs(p.x - b.x) < b.rx * 1.25 && p.y > b.y - L.back * 0.7 && p.y < b.y + b.ry * 1.5 || Math.hypot(p.x - L.key.x, p.y - L.key.y) < 34; };

    return {
      taps: true, start(lv, s) { begin(lv, s); }, resize(a, b) { w = a; h = b; if (tune) { lay(); place(); } }, theme() { lay(); },
      save() { return phase === 'over' || done ? { over: true } : { level, seed, k, left, slips, who, seq: two() ? tune.notes.map(q => q.tooth) : undefined }; },
      load(s) { if (!s || s.over || !MOST[s.level] || !Array.isArray(s.left)) return false; begin(s.level, s.seed, s); return !!tune && (two() || k < tune.bits.length); },
      frame(g, dt, t) { nowT = t; step(Math.min(dt, 0.1)); paint(g); },
      down(p) { const i = B.toothAt(L, p.x, p.y); if (i >= 0) { press(i); return; } if (onLid(p)) { if (phase === 'ready') wind(); else if (phase === 'sing' || phase === 'back') skip(); else if (phase === 'encore') finish(); } },
      hover(p) { const i = p ? B.toothAt(L, p.x, p.y) : -1; over = phase === 'turn' || phase === 'ready' || phase === 'over' ? i : -1; host.canvas.style.cursor = over >= 0 || p && onLid(p) && /ready|sing|back|encore/.test(phase) ? 'pointer' : ''; },
      key(e) { if (/^[1-9]$/.test(e.key)) { if (!e.repeat) press(+e.key - 1); return true; } if (e.key === ' ' || e.key === 'Enter') { if (phase === 'ready') wind(); else if (phase === 'sing' || phase === 'back') skip(); else if (phase === 'encore') finish(); return true; } if (e.key.toLowerCase() === 'h' && phase === 'turn') { again(); return true; } return false; },
      close() { host.canvas.style.cursor = ''; },
      // for the tests
      get phase() { return phase; }, get tune() { return tune; }, get at() { return at; }, get len() { return len; }, get k() { return k; }, get left() { return left; }, get slips() { return slips; }, get who() { return who; }, get lit() { return lit; }, get L() { return L; }, press, spot: i => [L.cx + (i + 0.5) * L.cw, (L.tip + L.low) / 2],
    };
  }

  G.add({
    id: 'songbird', name: 'Songbird', line: 'A mechanical bird sings a tune bit by bit. Play it back by heart.', timed: false,
    label: 'A walnut box with an enamel bird under its lid, a drum with pins and a steel comb. The teeth of the comb are played with the mouse, a finger, or the number keys.',
    goal: '<p>The bird sings the beginning of a tune. Play it back on the comb, and it sings a little more, until you know all of it by heart.</p>',
    rules: `<p>Press the teeth, or the keys <kbd>1</kbd> to <kbd>8</kbd>. Take your time: only the order counts.</p><ul><li>A wrong tooth costs a cherry, and the right one lights up. Hearing it all again costs a cherry, too.</li><li>When the dish is empty, the next slip shuts the lid.</li><li>If you know it already, press the bird or <kbd>Space</kbd> and begin.</li><li>By ear, nothing lights up and the drum is covered. You are shown the first tooth, and at your first miss the bird only says “higher” or “lower”.</li><li>Two players make up their own tune: each plays all of it and adds a note.</li></ul>`,
    notes: `<h2>Where the tunes come from</h2><p>They are the Music box’s. It writes a piece for any word, and the bird borrows a phrase of it, one that comes home at its end. The box then has just the teeth the phrase needs, as a real one would: in a cylinder box, every tooth is made for the tunes it has to play.</p><p>Seven or eight notes in any old order are as many as most people can keep in mind. Twenty are easier if they make a tune, because a tune repeats itself: bars three and four often say again what bars one and two said, a little higher or lower.</p><h2>Birds in boxes</h2><p>Boxes like this were made in Switzerland from about 1785. The bird in them, hardly bigger than a thumb, sang with one tiny whistle: a piston slid up and down in it to change the note, and a bellows blew. The steel comb came a little later, in 1796, from a watchmaker in Geneva named Antoine Favre.</p>`,
    levels: [{ id: 'five', name: 'Five teeth', about: 'a short tune' }, { id: 'eight', name: 'Eight teeth', about: 'a whole phrase' }, { id: 'ear', name: 'By ear', about: 'nothing lights up' }, { id: 'two', name: 'Two players', about: 'you make the tune up' }],
    word: true, daily: true, dailyLevel: 'eight', newTitle: 'Another tune', newLabel: 'A new tune', dayText: s => (s ? `Today’s, by heart with ${words(s)} ${s === 1 ? 'slip' : 'slips'}` : 'Today’s, by heart without a slip'),
    tally(b, l) { if (l === 'two') return b.long ? `longest: ${b.long} notes` : ''; const d = (b.done || {})[l], f = (b.far || {})[l]; return d ? `${d} by heart` : f ? `best: ${f} notes` : ''; },
    record(b) { const d = Object.values(b.done || {}).reduce((a, x) => a + x, 0), f = Math.max(0, ...Object.values(b.far || {})); return d ? `${d} ${d === 1 ? 'tune' : 'tunes'} by heart` : f ? `best: ${f} notes` : ''; },
    icon: B.icon,
    open,
  });
})();
