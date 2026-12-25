/* Fish — species made from a seed word: body plan, fins, colours, habits and a name, and a way
   to draw one of them at any size, angle and depth. Exposes window.Fish. */
(function () {
  'use strict';
  const C = window.Corner;
  const TAU = Math.PI * 2;

  // Families give each trait a range. L: adult body length in cm, snout to the base of the tail.
  // D: body depth as a fraction of L; belly: the share of that depth below the spine.
  // zone: preferred height in the tank (0 floor, 1 surface). speed: cruising, in body lengths a second.
  const FAMILIES = {
    tetra: { w: 3, L: [2.4, 4], D: [0.27, 0.37], belly: [0.5, 0.56], tail: ['forked'], dorsal: ['tri', 'tri', 'flag'], anal: ['long', 'tri'], adipose: true,
      school: [0.8, 1], zone: [0.35, 0.72], speed: [1.6, 2.2], group: [8, 12], life: [90, 150], breed: 'scatter',
      patterns: ['neon', 'neon', 'split', 'band1', 'plain', 'eyespot', 'stripe'], nouns: ['tetra'], ends: ['brycon', 'charax', 'odus', 'ella'] },
    danio: { w: 2, L: [3, 4.6], D: [0.19, 0.25], belly: [0.5, 0.55], tail: ['forked'], dorsal: ['tri'], anal: ['tri'],
      school: [0.6, 0.9], zone: [0.62, 0.9], speed: [2.3, 3.1], group: [7, 10], life: [100, 160], breed: 'scatter',
      patterns: ['stripes', 'stripes', 'spots', 'plain'], nouns: ['danio'], ends: ['danio', 'ichthys', 'onus'] },
    barb: { w: 2, L: [3.5, 6.2], D: [0.36, 0.46], belly: [0.52, 0.58], tail: ['forked'], dorsal: ['tri'], anal: ['tri'], scales: true,
      school: [0.5, 0.8], zone: [0.25, 0.62], speed: [1.6, 2.2], group: [6, 9], life: [120, 190], breed: 'scatter',
      patterns: ['bands', 'bands', 'spots', 'eyespot', 'plain'], nouns: ['barb'], ends: ['barbus', 'odes', 'ops'] },
    rasbora: { w: 1.5, L: [2.6, 4.4], D: [0.26, 0.33], belly: [0.5, 0.55], tail: ['forked'], dorsal: ['tri'], anal: ['tri'],
      school: [0.75, 1], zone: [0.45, 0.82], speed: [1.7, 2.3], group: [8, 12], life: [100, 150], breed: 'scatter',
      patterns: ['wedge', 'stripe', 'neon', 'split'], nouns: ['rasbora'], ends: ['bora', 'ella', 'opsis'] },
    gourami: { w: 1.5, L: [5, 8.5], D: [0.42, 0.52], belly: [0.55, 0.6], tail: ['rounded', 'truncate'], dorsal: ['long'], anal: ['long'], pelvic: 'feelers',
      school: [0, 0.15], zone: [0.6, 0.9], speed: [0.7, 1.1], group: [2, 3], life: [150, 240], breed: 'nest',
      patterns: ['stripes', 'mottled', 'plain', 'spots'], nouns: ['gourami'], ends: ['gaster', 'osphro', 'colisa'].map(e => e + 'mus') },
    angel: { w: 1, L: [5.5, 8], D: [0.64, 0.8], belly: [0.5, 0.53], tail: ['lyre', 'truncate'], dorsal: ['sail'], anal: ['sail'], pelvic: 'feelers',
      school: [0.1, 0.35], zone: [0.45, 0.78], speed: [0.6, 0.9], group: [2, 3], life: [200, 300], breed: 'site', eatsFry: 0.5,
      patterns: ['bands', 'bands', 'marbled', 'plain'], nouns: ['angelfish', 'sailfin'], ends: ['phyllum', 'soma', 'pteron'] },
    cichlid: { w: 1.2, L: [6, 10], D: [0.36, 0.46], belly: [0.52, 0.56], tail: ['rounded', 'truncate'], dorsal: ['long'], anal: ['long'],
      school: [0, 0.05], zone: [0.08, 0.42], speed: [1, 1.5], group: [1, 2], life: [200, 320], breed: 'site', eatsFry: 1, territorial: true,
      patterns: ['bands', 'spots', 'eyespot', 'marbled'], nouns: ['cichlid'], ends: ['chromis', 'acara', 'cara', 'soma'] },
    loach: { w: 1.2, L: [5, 9.5], D: [0.15, 0.2], belly: [0.42, 0.48], tail: ['forked', 'rounded'], dorsal: ['tri'], anal: ['tri'], barbels: true, bottom: true,
      school: [0.2, 0.5], zone: [0, 0.05], speed: [1, 1.5], group: [3, 5], life: [200, 300], nocturnal: true, breed: 'scatter', sinking: true,
      patterns: ['bands', 'saddles', 'stripes'], nouns: ['loach'], ends: ['botia', 'obitis', 'acanthus'] },
    catfish: { w: 1.5, L: [3.4, 5.4], D: [0.38, 0.44], belly: [0.4, 0.45], tail: ['forked'], dorsal: ['flag'], anal: ['tri'], adipose: true, barbels: true, bottom: true,
      school: [0.55, 0.85], zone: [0, 0.04], speed: [1.1, 1.5], group: [4, 6], life: [180, 280], breed: 'glass', sinking: true, gulps: true,
      patterns: ['spots', 'pepper', 'stripe', 'masked'], nouns: ['catfish'], ends: ['doras', 'oras', 'ichthys'] },
    livebearer: { w: 2, L: [2.6, 4.4], D: [0.3, 0.36], belly: [0.55, 0.6], tail: ['rounded'], maleTail: ['fan', 'lyre', 'sword', 'fan'], dorsal: ['tri'], maleDorsal: ['flag', 'long'],
      anal: ['tri'], dimorphic: true, school: [0.3, 0.55], zone: [0.55, 0.88], speed: [1.4, 1.9], group: [5, 8], life: [90, 140], breed: 'live',
      patterns: ['split', 'spots', 'plain', 'mottled'], nouns: ['livebearer'], ends: ['poecilia', 'lia', 'phorus'] },
    hatchet: { w: 0.8, L: [3, 4.4], D: [0.5, 0.6], belly: [0.74, 0.8], tail: ['forked'], dorsal: ['tri'], anal: ['long'], keel: true,
      school: [0.7, 1], zone: [0.93, 0.99], speed: [1.5, 2.1], group: [6, 9], life: [100, 160], breed: 'scatter',
      patterns: ['stripe', 'plain', 'marbled'], nouns: ['hatchetfish'], ends: ['gaster', 'pelecus', 'nella'] },
  };
  const FAMILY_LIST = Object.keys(FAMILIES);

  // colour options per family: [hue lo, hue hi, sat lo, sat hi, light lo, light hi]
  const BASES = {
    silver: [30, 60, 6, 18, 72, 82], glass: [45, 75, 12, 26, 60, 70], red: [0, 14, 62, 82, 44, 54], orange: [18, 32, 70, 88, 50, 58],
    gold: [40, 52, 62, 82, 54, 64], olive: [58, 80, 22, 38, 46, 56], blue: [205, 228, 45, 68, 46, 58], teal: [178, 196, 40, 60, 44, 54],
    rose: [338, 356, 42, 62, 62, 72], dusk: [262, 290, 22, 40, 40, 52], ink: [215, 235, 12, 24, 20, 28], sand: [32, 44, 26, 40, 62, 72],
    bronze: [28, 40, 36, 52, 42, 52], cream: [40, 52, 30, 46, 78, 86],
  };
  const FAMILY_BASES = {
    tetra: ['silver', 'glass', 'glass', 'red', 'gold', 'silver'], danio: ['gold', 'silver', 'blue', 'sand'], barb: ['gold', 'orange', 'red', 'silver', 'olive'],
    rasbora: ['rose', 'orange', 'silver', 'gold'], gourami: ['blue', 'teal', 'orange', 'dusk', 'cream'], angel: ['silver', 'gold', 'ink', 'cream'],
    cichlid: ['blue', 'gold', 'orange', 'teal', 'dusk', 'olive'], loach: ['gold', 'orange', 'sand', 'rose'], catfish: ['bronze', 'sand', 'cream', 'silver'],
    livebearer: ['orange', 'red', 'ink', 'gold', 'silver', 'blue'], hatchet: ['silver', 'glass', 'gold'],
  };
  const ACCENTS = {
    neon: [[186, 200, 85, 96, 58, 66], [200, 214, 80, 94, 56, 64], [0, 8, 82, 94, 52, 58], [44, 52, 88, 96, 60, 66]],
    dark: [[215, 240, 18, 30, 12, 20], [20, 35, 25, 40, 14, 20]],
    warm: [[0, 12, 78, 92, 48, 56], [16, 30, 82, 94, 52, 58], [42, 52, 82, 94, 56, 64]],
    cool: [[190, 215, 66, 86, 52, 62], [222, 246, 56, 78, 54, 64], [160, 178, 50, 70, 50, 58]],
    pale: [[40, 60, 20, 40, 84, 92]],
  };

  const hslRgb = (h, s, l) => {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  };
  const pickRange = (r, x) => [r.float(x[0], x[1]), r.float(x[2], x[3]), r.float(x[4], x[5])];
  const shiftL = (c, dl, ds) => [c[0], C.clamp(c[1] + (ds || 0), 0, 100), C.clamp(c[2] + dl, 0, 100)];

  // ------------------------------------------------------------------ making a species
  function makeSpecies(seed, family) {
    const r = C.rng('fish:' + seed);
    const fam = family && FAMILIES[family] ? family : r.weighted(FAMILY_LIST, FAMILY_LIST.map(f => FAMILIES[f].w));
    const F = FAMILIES[fam];
    const sp = { seed: String(seed), family: fam, F };
    sp.L = r.float(F.L[0], F.L[1]);
    sp.D = r.float(F.D[0], F.D[1]);
    sp.belly = r.float(F.belly[0], F.belly[1]);
    sp.tp = fam === 'hatchet' ? 0.34 : r.float(0.3, 0.42);          // where the body is deepest
    sp.ped = fam === 'angel' ? 0.16 : r.float(0.24, 0.36);             // tail base, as a share of full depth
    sp.snout = fam === 'loach' ? r.float(0.55, 0.7) : fam === 'catfish' ? 0.5 : r.float(0.62, 0.85);   // <1 blunt, ~1 pointed
    sp.mouth = F.bottom ? 0.14 : fam === 'hatchet' || fam === 'danio' ? -0.16 : r.float(-0.06, 0.06);   // + low, − high
    sp.tail = r.pick(F.tail);
    sp.tailLen = { forked: r.float(0.3, 0.4), rounded: r.float(0.24, 0.32), truncate: r.float(0.22, 0.3), lyre: r.float(0.42, 0.58) }[sp.tail];
    sp.tailSpread = sp.tail === 'forked' ? r.float(0.34, 0.5) * Math.max(sp.D, 0.3) / 0.33 * 0.33 : r.float(0.3, 0.4) * Math.max(sp.D, 0.32) / 0.33 * 0.33;
    sp.fork = r.float(0.35, 0.6);
    sp.dorsal = r.pick(F.dorsal);
    sp.anal = r.pick(F.anal);
    sp.finH = r.float(0.8, 1.2);
    sp.school = r.float(F.school[0], F.school[1]);
    sp.zone = r.float(F.zone[0], F.zone[1]);
    sp.speed = r.float(F.speed[0], F.speed[1]);
    sp.group = r.int(F.group[0], F.group[1]);
    sp.life = r.int(F.life[0], F.life[1]);
    sp.eatsFry = F.eatsFry || (r() < 0.25 ? 0.2 : 0);
    sp.nocturnal = !!F.nocturnal;
    if (F.dimorphic) { sp.maleTail = r.pick(F.maleTail); sp.maleDorsal = r.pick(F.maleDorsal); }

    // colours
    const baseKey = r.pick(FAMILY_BASES[fam]);
    sp.base = pickRange(r, BASES[baseKey]);
    sp.baseKey = baseKey;
    sp.back = shiftL(sp.base, -r.float(10, 20), r.float(-6, 8));
    sp.bellyC = shiftL(sp.base, r.float(10, 22), -r.float(8, 22));
    if (baseKey === 'ink') sp.bellyC = shiftL(sp.base, r.float(4, 10), 0);
    sp.pattern = r.pick(F.patterns);
    const accentSet = { neon: 'neon', split: r.pick(['warm', 'cool', 'neon']), stripe: r.chance(0.6) ? 'dark' : 'neon', stripes: r.pick(['dark', 'cool', 'warm']),
      bands: baseKey === 'ink' ? 'pale' : 'dark', band1: 'dark', spots: r.pick(['dark', 'dark', 'cool', 'warm']), pepper: 'dark', eyespot: 'dark',
      mottled: r.pick(['warm', 'cool', 'dark']), marbled: baseKey === 'ink' ? 'pale' : 'dark', saddles: 'dark', wedge: 'dark', masked: 'dark', plain: 'warm' }[sp.pattern];
    sp.accent = pickRange(r, r.pick(ACCENTS[accentSet]));
    sp.accentKey = accentSet;
    sp.finClear = r.chance(fam === 'tetra' || fam === 'rasbora' || fam === 'hatchet' || fam === 'danio' ? 0.7 : 0.35);
    sp.fin = sp.finClear ? shiftL(sp.base, 10, -10) : r.chance(0.5) ? sp.accent.slice() : shiftL(sp.base, -6, 6);
    sp.finA = sp.finClear ? r.float(0.22, 0.34) : r.float(0.55, 0.75);
    sp.finEdge = r.chance(0.35) ? (r.chance(0.5) ? [0, 0, 96] : sp.accent.slice()) : null;
    sp.tailMark = r.chance(0.3) ? r.pick(['spot', 'lobes', 'edge']) : null;
    sp.iris = r.pick([[48, 60, 62], [0, 70, 50], [210, 10, 80], [30, 40, 40]]);
    sp.sheen = r.chance(fam === 'tetra' || fam === 'danio' || fam === 'rasbora' || fam === 'hatchet' ? 0.75 : 0.35) ? r.float(0.25, 0.5) : 0;
    sp.scales = !!F.scales || r.chance(0.2);

    // pattern layout, in body units (x: tail base −0.5 … snout +0.5; y: down)
    const P = sp.pat = { kind: sp.pattern };
    if (sp.pattern === 'bands') { P.n = r.int(fam === 'loach' ? 3 : 2, fam === 'angel' ? 4 : 6); P.w = r.float(0.035, 0.075); P.skew = r.float(-0.08, 0.06); P.from = r.float(0.32, 0.38); P.to = r.float(-0.42, -0.3); }
    if (sp.pattern === 'spots' || sp.pattern === 'pepper') {
      const n = sp.pattern === 'pepper' ? r.int(36, 60) : r.int(7, 18), rad = sp.pattern === 'pepper' ? [0.008, 0.014] : [0.016, 0.034];
      P.dots = [];
      for (let i = 0; i < n; i++) P.dots.push([r.float(-0.48, 0.32), r.float(-0.6, 0.6), r.float(rad[0], rad[1])]);
    }
    if (sp.pattern === 'mottled' || sp.pattern === 'marbled') {
      P.blobs = [];
      for (let i = 0, n = r.int(5, 9); i < n; i++) {
        const cx = r.float(-0.42, 0.3), cy = r.float(-0.5, 0.5), rr = r.float(0.05, 0.11), pts = [];
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, q = rr * r.float(0.6, 1.3); pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.8]); }
        P.blobs.push(pts);
      }
    }
    if (sp.pattern === 'saddles') { P.n = r.int(3, 5); }
    if (sp.pattern === 'split') { P.at = r.float(-0.12, 0.18); P.top = r.chance(0.3); }
    if (sp.pattern === 'stripes') { P.n = r.int(2, 4); P.w = r.float(0.09, 0.14); }
    if (sp.pattern === 'stripe') { P.y = r.float(-0.05, 0.08); P.w = r.float(0.12, 0.2); }
    if (sp.pattern === 'neon') { P.y = r.float(-0.16, 0.02); P.w = r.float(0.1, 0.16); P.from = r.float(0.3, 0.42); P.to = r.float(-0.42, -0.1); P.red = r.chance(0.45) && sp.accent[0] > 150; }
    if (sp.pattern === 'wedge') { P.from = r.float(0.02, 0.15); }
    // names
    sp.genus = genusName(r, F);
    sp.epithet = epithetName(sp);
    sp.common = commonName(r, sp);
    return sp;
  }

  // ------------------------------------------------------------------ names
  const ON = ['b', 'ch', 'd', 'g', 'gl', 'h', 'k', 'l', 'm', 'n', 'ph', 'pr', 'r', 's', 'sc', 't', 'th', 'tr', 'x', 'z'];
  const NU = ['a', 'e', 'i', 'o', 'y', 'ae', 'eu', 'au'];
  const MID = ['l', 'n', 'r', 'm', 's', 'th', 'ph', 'st', 'nt', 'rc', 'lp'];
  function genusName(r, F) {
    let s = '';
    const n = r.chance(0.5) ? 2 : 1;
    for (let i = 0; i < n; i++) s += r.pick(ON) + r.pick(NU) + (i < n - 1 ? r.pick(MID) : '');
    s += r.pick(F.ends);
    s = s.replace(/([aeiouy])\1+/g, '$1').replace(/([aeiouy]{2})[aeiouy]+/g, '$1').replace(/([aeiouy])([aeiouy])(?=[aeiouy])/g, '$1');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function hueWord(c, kind) {
    const [h, s, l] = c;
    if (s < 22) return l > 70 ? (kind === 'adj' ? 'silver' : 'silver') : l < 32 ? 'black' : 'smoky';
    if (h < 14 || h >= 346) return l > 62 ? 'rosy' : 'ruby';
    if (h < 34) return l > 60 ? 'amber' : 'copper';
    if (h < 58) return l > 64 ? 'lemon' : 'golden';
    if (h < 160) return s < 40 ? 'olive' : 'jade';
    if (h < 200) return 'teal';
    if (h < 250) return l > 60 ? 'sky' : 'blue';
    if (h < 295) return 'violet';
    return 'rose';
  }
  const LAT = { ruby: 'rubens', rosy: 'roseus', copper: 'cupreus', amber: 'flavescens', golden: 'auratus', lemon: 'citrinus', olive: 'olivaceus', jade: 'viridis',
    teal: 'thalassinus', sky: 'caeruleus', blue: 'cyaneus', violet: 'ianthinus', rose: 'roseus', silver: 'argenteus', black: 'niger', smoky: 'fumosus' };
  function epithetName(sp) {
    const P = sp.pattern;
    const byPattern = { neon: 'lucidus', stripe: 'lineatus', stripes: 'striatus', bands: sp.pat.n === 5 ? 'pentazona' : 'fasciatus', band1: 'humeralis', spots: 'maculatus',
      pepper: 'pictus', split: 'bicolor', eyespot: 'ocellatus', mottled: 'marmoratus', marbled: 'marmoratus', saddles: 'sellatus', wedge: 'cuneatus', masked: 'personatus' };
    if (sp.dorsal === 'sail' && P === 'plain') return 'velifer';
    if (sp.tail === 'lyre' && P === 'plain') return 'lyratus';
    return byPattern[P] || LAT[hueWord(sp.base)] || 'elegans';
  }
  function commonName(r, sp) {
    const F = sp.F, noun = r.pick(F.nouns), base = hueWord(sp.base), acc = hueWord(sp.accent);
    const NUM = ['', '', 'two', 'three', 'four', 'five', 'six'];
    let d;
    switch (sp.pattern) {
      case 'neon': d = acc + '-lined'; break;
      case 'stripe': d = (sp.accentKey === 'dark' ? 'black' : acc) + '-striped'; break;
      case 'stripes': d = acc === base ? 'striped' : acc + '-striped'; break;
      case 'bands': d = sp.pat.n >= 3 && sp.pat.n <= 6 && r.chance(0.6) ? NUM[sp.pat.n] + '-banded' : 'banded'; break;
      case 'band1': d = 'shoulder-spot'; break;
      case 'spots': d = sp.accentKey === 'dark' ? 'spotted' : acc + '-spotted'; break;
      case 'pepper': d = 'peppered'; break;
      case 'split': d = acc + (sp.pat.top ? '-backed' : '-tailed'); break;
      case 'eyespot': d = 'eyespot'; break;
      case 'mottled': case 'marbled': d = 'marbled'; break;
      case 'saddles': d = 'saddled'; break;
      case 'wedge': d = 'wedge-marked'; break;
      case 'masked': d = 'masked'; break;
      default: d = base;
    }
    if (sp.dorsal === 'sail' && noun !== 'sailfin' && r.chance(0.3)) d = 'sailfin ' + base;
    if (sp.tail === 'lyre' && r.chance(0.4)) d = base + ' lyretail';
    const s = d + ' ' + noun;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ------------------------------------------------------------------ shape, in body units
  // The body runs from the snout at x = +0.5 to the base of the tail at x = −0.5; y points down.
  const N = 18;
  function profile(sp, t, top) {
    const tp = sp.F.keel && !top ? 0.3 : sp.tp;
    const rise = t < tp ? Math.pow(Math.sin(Math.PI / 2 * t / tp), top ? sp.snout : sp.snout * (sp.F.bottom ? 0.6 : 0.9)) : 1;
    const fall = t > tp ? 1 - (1 - sp.ped) * Math.pow(C.smoothstep(tp, 1, t), sp.F.keel && !top ? 0.55 : 0.85) : 1;
    let p = rise * fall;
    if (sp.F.bottom && !top) p = Math.min(1, p * 1.25);              // a flat belly to rest on
    if (sp.F.keel && top) p = 0.55 + 0.45 * p;                         // a straight back
    return p;
  }
  function outline(sp, male) {
    const key = male ? 'm' : 'f';
    sp._shape = sp._shape || {};
    if (sp._shape[key]) return sp._shape[key];
    const top = [], bot = [], D = sp.D;
    const up = D * (1 - sp.belly), dn = D * sp.belly;
    const my = sp.mouth * D;
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = 0.5 - t;
      const head = 1 - C.smoothstep(0, 0.35, t);                       // the mouth's height fades into the spine
      top.push([x, my * head - up * profile(sp, t, true)]);
      bot.push([x, my * head + dn * profile(sp, t, false)]);
    }
    const path = new Path2D();
    path.moveTo(top[0][0], top[0][1]);
    smooth(path, top);
    path.lineTo(bot[N][0], bot[N][1]);
    smooth(path, bot.slice().reverse());
    path.closePath();
    const S = { top, bot, path, up, dn };
    sp._shape[key] = S;
    return S;
  }
  function smooth(path, pts) {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      path.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const l = pts[pts.length - 1];
    path.lineTo(l[0], l[1]);
  }
  const at = (pts, t) => {                                             // a point on an outline at t (0 snout … 1 tail base)
    const f = C.clamp(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u];
  };

  // a fin along the back (side −1) or the belly (side +1): base from t0 to t1, its edge shaped by kind
  function finPath(S, side, kind, t0, t1, h, ripple, phase) {
    const pts = side < 0 ? S.top : S.bot, p = new Path2D();
    const steps = 7, base = [], edge = [];
    for (let k = 0; k <= steps; k++) {
      const s = k / steps, t = t0 + (t1 - t0) * s, b = at(pts, t);
      base.push(b);
      let f, back = 0;
      if (kind === 'tri') { f = s < 0.3 ? 0.25 + 0.75 * s / 0.3 : 1 - 0.85 * (s - 0.3) / 0.7; back = 0.1 * s; }
      else if (kind === 'flag') { f = s < 0.2 ? 0.3 + 0.7 * s / 0.2 : 1 - 0.8 * Math.pow((s - 0.2) / 0.8, 0.7); back = 0.12 * s; }
      else if (kind === 'sail') { f = s < 0.3 ? 0.25 + 0.75 * Math.pow(s / 0.3, 0.8) : 1 - 0.55 * Math.pow((s - 0.3) / 0.7, 1.4); back = 0.62 * Math.pow(s, 0.75); }
      else if (kind === 'long') { f = Math.min(1, 0.3 + s * 4) * (1 - 0.45 * s); back = 0.06 * s; }
      else { f = Math.sin(Math.PI * s); }
      const w = ripple ? Math.sin(phase + s * 4) * ripple * s : 0;
      edge.push([b[0] - back - w * 0.3, b[1] + side * h * (f + w)]);
    }
    p.moveTo(base[0][0], base[0][1]);
    for (const b of base) p.lineTo(b[0], b[1]);
    p.lineTo(edge[steps][0], edge[steps][1]);
    for (let k = steps - 1; k >= 0; k--) {
      const a = edge[k], b = edge[k + 1];
      p.quadraticCurveTo(b[0], b[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    p.lineTo(edge[0][0], edge[0][1]);
    p.closePath();
    return p;
  }
  // the tail fin, flapping: its sideways beat shows from the side as the fin narrowing and widening
  function tailPath(sp, S, kind, flap) {
    const p = new Path2D(), x0 = -0.5 + 0.02, yT = at(S.top, 1)[1], yB = at(S.bot, 1)[1], yc = (yT + yB) / 2;
    const k = 0.58 + 0.42 * flap, L = sp.tailLen * k, sp2 = sp.tailSpread;
    p.moveTo(x0, yT);
    if (kind === 'forked' || kind === 'lyre') {
      const ext = kind === 'lyre' ? 1.35 : 1;
      p.quadraticCurveTo(x0 - L * 0.5, yc - sp2 * 0.7, x0 - L * ext, yc - sp2 * (kind === 'lyre' ? 1.15 : 1));
      p.quadraticCurveTo(x0 - L * 0.72, yc - sp2 * 0.32, x0 - L * sp.fork, yc);
      p.quadraticCurveTo(x0 - L * 0.72, yc + sp2 * 0.32, x0 - L * ext, yc + sp2 * (kind === 'lyre' ? 1.15 : 1));
      p.quadraticCurveTo(x0 - L * 0.5, yc + sp2 * 0.7, x0, yB);
    } else if (kind === 'rounded' || kind === 'fan') {
      const f = kind === 'fan' ? 1.7 : 1, Lf = kind === 'fan' ? L * 1.5 : L;
      p.quadraticCurveTo(x0 - Lf * 0.35, yc - sp2 * f, x0 - Lf * 0.9, yc - sp2 * 0.7 * f);
      p.quadraticCurveTo(x0 - Lf * 1.12, yc, x0 - Lf * 0.9, yc + sp2 * 0.7 * f);
      p.quadraticCurveTo(x0 - Lf * 0.35, yc + sp2 * f, x0, yB);
    } else if (kind === 'sword') {
      p.quadraticCurveTo(x0 - L * 0.4, yc - sp2 * 0.9, x0 - L, yc - sp2 * 0.75);
      p.quadraticCurveTo(x0 - L * 1.04, yc, x0 - L, yc + sp2 * 0.3);
      p.lineTo(x0 - L * 1.9, yc + sp2 * 0.75);
      p.lineTo(x0 - L * 1.75, yc + sp2 * 0.95);
      p.quadraticCurveTo(x0 - L * 0.4, yc + sp2 * 0.9, x0, yB);
    } else {                                                            // truncate
      p.quadraticCurveTo(x0 - L * 0.45, yc - sp2 * 0.9, x0 - L, yc - sp2 * 0.88);
      p.quadraticCurveTo(x0 - L * 0.92, yc, x0 - L, yc + sp2 * 0.88);
      p.quadraticCurveTo(x0 - L * 0.45, yc + sp2 * 0.9, x0, yB);
    }
    p.closePath();
    return { p, L, yc };
  }

  // ------------------------------------------------------------------ colour, through water and light
  // tint: { w: [r,g,b] water colour, f: 0..1 how much of it, l: light 0..1 }
  function col(c, tint, a) {
    const rgb = c._rgb || (c._rgb = hslRgb(c[0], c[1], c[2]));
    let [r, g, b] = rgb;
    if (tint) {
      const f = tint.f, l = tint.l;
      r = (r + (tint.w[0] - r) * f) * l; g = (g + (tint.w[1] - g) * f) * l; b = (b + (tint.w[2] - b) * f) * l;
    }
    return a == null ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
  }
  // every colour a fish is drawn with, worked out once per species (and once more for plainer females)
  function palette(sp, male) {
    const key = male ? '_palM' : '_palF';
    if (sp[key]) return sp[key];
    const fem = !male;
    const base = fem ? shiftL(sp.base, 6, -28) : sp.base, back = fem ? shiftL(sp.back, 6, -26) : sp.back;
    return (sp[key] = {
      base, back, belly: fem ? shiftL(sp.bellyC, 2, -20) : sp.bellyC, accent: fem ? shiftL(sp.accent, 4, -30) : sp.accent,
      fin: fem ? shiftL(sp.fin, 8, -30) : sp.fin, gill: shiftL(base, -22, 0), edge: shiftL(back, -10, 0), barbel: shiftL(base, 8, -10), armor: shiftL(base, -16, 0),
    });
  }

  // ------------------------------------------------------------------ drawing one fish
  // o: { x, y, len (px, snout to tail base), face (+1 right, −1 left), turn (0..1 foreshortening),
  //      tilt (radians), phase (tail beat), beat (0..1 how hard), male, fry (0..1 how young),
  //      tint, alpha, glow (selected) }
  function draw(ctx, sp, o) {
    const male = sp.F.dimorphic ? !!o.male : true;
    const S = outline(sp, male);
    const K = palette(sp, male);
    const base = K.base, back = K.back, bel = K.belly, acc = K.accent, finC = K.fin;
    const tint = o.tint, fry = o.fry || 0;
    const sx = (o.face < 0 ? -1 : 1) * Math.max(0.16, 1 - (o.turn || 0));
    const phase = o.phase || 0, beat = o.beat == null ? 0.6 : o.beat;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate((o.face < 0 ? -1 : 1) * (o.tilt || 0));
    ctx.scale(o.len * sx, o.len);
    ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (1 - 0.35 * fry);
    const finA = sp.finA * (1 - 0.4 * fry);

    // fins behind the body
    const tailKind = male && sp.maleTail ? sp.maleTail : sp.tail;
    const flap = 0.5 + 0.5 * Math.cos(phase) * beat + 0.5 * (1 - beat);
    const T = tailPath(sp, S, tailKind, C.clamp(flap, 0, 1));
    ctx.fillStyle = col(finC, tint, finA * (tailKind === 'fan' ? 1.15 : 1));
    ctx.fill(T.p);
    if (sp.tailMark === 'lobes' && (tailKind === 'forked' || tailKind === 'lyre')) {
      ctx.save(); ctx.clip(T.p);
      ctx.fillStyle = col(acc, tint, 0.85);
      ctx.fillRect(-0.5 - T.L * 1.4, T.yc - sp.tailSpread * 1.2, T.L * 1.4, sp.tailSpread * 0.45);
      ctx.fillRect(-0.5 - T.L * 1.4, T.yc + sp.tailSpread * 0.75, T.L * 1.4, sp.tailSpread * 0.45);
      ctx.restore();
    } else if (sp.tailMark === 'edge') {
      ctx.save(); ctx.clip(T.p);
      ctx.fillStyle = col(acc, tint, 0.8);
      ctx.fillRect(-0.5 - T.L * 2, T.yc - 1, T.L * 0.95, 2);
      ctx.restore();
    }
    if (sp.finEdge && !fry && !o.lod) { ctx.strokeStyle = col(sp.finEdge, tint, 0.55); ctx.lineWidth = 0.012; ctx.stroke(T.p); }
    const ripple = 0.08 * (0.4 + beat * 0.6), fp = phase * 0.7;
    const dKind = male && sp.maleDorsal ? sp.maleDorsal : sp.dorsal;
    const dRange = { tri: [0.36, 0.56], flag: [0.32, 0.5], sail: [0.22, 0.62], long: [0.3, 0.86] }[dKind];
    const dH = sp.D * ({ tri: 0.42, flag: 0.62, sail: 0.82, long: 0.3 }[dKind]) * sp.finH * (male && sp.maleDorsal ? 1.35 : 1);
    ctx.fillStyle = col(finC, tint, finA);
    const dorsal = finPath(S, -1, dKind, dRange[0], dRange[1], dH, ripple, fp);
    ctx.fill(dorsal);
    const aRange = { tri: [0.6, 0.78], long: [0.5, 0.9], sail: [0.42, 0.75] }[sp.anal] || [0.6, 0.78];
    const aH = sp.D * ({ tri: 0.36, long: 0.26, sail: 0.78 }[sp.anal] || 0.36) * sp.finH;
    const anal = finPath(S, 1, sp.anal, aRange[0], aRange[1], aH, ripple, fp + 1);
    ctx.fill(anal);
    if (sp.finEdge && !fry && !o.lod) { ctx.strokeStyle = col(sp.finEdge, tint, 0.5); ctx.lineWidth = 0.01; ctx.stroke(dorsal); ctx.stroke(anal); }
    if (sp.F.adipose) { ctx.beginPath(); const a = at(S.top, 0.84); ctx.ellipse(a[0], a[1] - 0.012, 0.03, 0.022, 0, Math.PI, TAU); ctx.fill(); }
    // pelvic fins, or long feelers
    const pv = at(S.bot, 0.42);
    if (sp.F.pelvic === 'feelers') {
      ctx.strokeStyle = col(finC, tint, Math.min(0.9, finA + 0.3)); ctx.lineWidth = 0.012; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pv[0], pv[1]);
      ctx.quadraticCurveTo(pv[0] - 0.2, pv[1] + sp.D * 0.5 + Math.sin(fp) * 0.03, pv[0] - 0.42, pv[1] + sp.D * 0.75 + Math.sin(fp + 1) * 0.05);
      ctx.stroke();
    } else {
      ctx.fillStyle = col(finC, tint, finA);
      ctx.beginPath(); ctx.moveTo(pv[0] + 0.03, pv[1] - 0.005); ctx.lineTo(pv[0] - 0.09, pv[1] + sp.D * 0.32); ctx.lineTo(pv[0] - 0.05, pv[1]); ctx.closePath(); ctx.fill();
    }

    // the body: countershaded, darker above and pale below
    const g = ctx.createLinearGradient(0, -S.up, 0, S.dn);
    g.addColorStop(0, col(back, tint)); g.addColorStop(0.45, col(base, tint)); g.addColorStop(1, col(bel, tint));
    ctx.fillStyle = g;
    ctx.fill(S.path);
    const fade = o.fade || 0, lod = !!o.lod;
    if (o.gravid > 0) {                                                // a female carrying young: a fuller belly and a dark spot
      const b = at(S.bot, 0.55);
      ctx.fillStyle = col(bel, tint);
      ctx.beginPath(); ctx.ellipse(b[0] + 0.02, b[1] - S.dn * 0.25, 0.2, S.dn * (0.3 + 0.28 * o.gravid), 0, 0, TAU); ctx.fill();
    }
    ctx.save();
    ctx.clip(S.path);
    pattern(ctx, sp, S, acc, tint, fry + (1 - fry) * 0.6 * fade);
    if (sp.scales && !fry && !lod) scaleNet(ctx, S, tint);
    if (o.gravid > 0) {
      const b = at(S.bot, 0.64);
      ctx.fillStyle = col([20, 40, 14], tint, 0.6 * o.gravid);
      ctx.beginPath(); ctx.ellipse(b[0], b[1] - S.dn * 0.3, 0.05, S.dn * 0.22, 0, 0, TAU); ctx.fill();
    }
    if (sp.sheen && fade < 0.9) {                                      // a band of light that shifts as the fish turns
      const sh = ctx.createLinearGradient(0, -S.up, 0, S.dn * 0.4);
      const a = sp.sheen * (1 - fade) * (0.45 + 0.55 * Math.abs(sx)) * (0.7 + 0.3 * Math.sin(phase * 0.13 + o.x * 0.01));
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, `rgba(235,248,255,${(a * (tint ? tint.l : 1)).toFixed(3)})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(-0.6, -S.up, 1.2, S.up + S.dn * 0.4);
    }
    // gill cover
    if (!lod) {
      ctx.strokeStyle = col(K.gill, tint, 0.35); ctx.lineWidth = 0.014;
      const gt = at(S.top, 0.24), gb = at(S.bot, 0.24);
      ctx.beginPath(); ctx.moveTo(gt[0] + 0.01, gt[1] + 0.02); ctx.quadraticCurveTo(gt[0] - 0.05, (gt[1] + gb[1]) / 2, gb[0] + 0.01, gb[1] - 0.02); ctx.stroke();
    }
    ctx.restore();
    if (sp.F.armored && !fry) {
      ctx.save(); ctx.clip(S.path);
      ctx.strokeStyle = col(K.armor, tint, 0.3); ctx.lineWidth = 0.008;
      ctx.beginPath(); ctx.moveTo(0.3, 0); ctx.lineTo(-0.5, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 0.012; ctx.strokeStyle = col(K.edge, tint, 0.35);
    ctx.stroke(S.path);

    // eye
    const er = (0.06 + 0.05 * fry) * (sp.L < 4 ? 1.08 : 0.9) * Math.max(0.75, Math.min(1.25, sp.D / 0.34));
    const eye = at(S.top, 0.1), ey = eye[1] + (sp.F.bottom ? 0.6 : 0.52) * (at(S.bot, 0.1)[1] - eye[1]) * 0.55;
    const ex = eye[0] - 0.02;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(1 / Math.max(Math.abs(sx), 0.55), 1);                    // eyes stay round while the body turns
    ctx.fillStyle = col(sp.iris, tint);
    ctx.beginPath(); ctx.arc(0, 0, er, 0, TAU); ctx.fill();
    ctx.fillStyle = '#06080c';
    ctx.beginPath(); ctx.arc(er * 0.12, 0, er * 0.62, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${(0.85 * (tint ? tint.l : 1)).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(er * 0.3, -er * 0.3, er * 0.22, 0, TAU); ctx.fill();
    ctx.restore();
    // barbels
    if (sp.F.barbels) {
      const m = at(S.bot, 0.03);
      ctx.strokeStyle = col(K.barbel, tint, 0.75); ctx.lineWidth = 0.011; ctx.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        ctx.beginPath(); ctx.moveTo(m[0] - 0.01, m[1]);
        ctx.quadraticCurveTo(m[0] + 0.03, m[1] + 0.05 + k * 0.02, m[0] - 0.02 + k * 0.05, m[1] + 0.08 + Math.sin(fp + k) * 0.01);
        ctx.stroke();
      }
    }
    // pectoral fin, fluttering, on the near side
    ctx.fillStyle = col(finC, tint, Math.min(0.55, finA + 0.1));
    const pc = at(S.bot, 0.26);
    ctx.save();
    ctx.translate(pc[0] - 0.02, (pc[1] + at(S.top, 0.26)[1]) / 2 + sp.D * 0.12);
    ctx.rotate(0.5 + 0.35 * Math.sin(phase * 1.6));
    ctx.beginPath(); ctx.ellipse(-0.06, 0, 0.075, 0.03, 0, 0, TAU); ctx.fill();
    ctx.restore();
    if (o.glow) {
      ctx.strokeStyle = 'rgba(160, 230, 255, 0.9)'; ctx.lineWidth = 0.03 / Math.max(0.5, Math.abs(sx));
      ctx.stroke(S.path);
    }
    ctx.restore();
  }

  function pattern(ctx, sp, S, acc, tint, fry) {
    const P = sp.pat, up = S.up, dn = S.dn, h = up + dn;
    const a = 1 - 0.55 * Math.min(1, fry);
    switch (P.kind) {
      case 'neon': {
        const y = P.y * h, w = P.w * h;
        ctx.fillStyle = col(acc, tint, 0.3 * a);
        ctx.beginPath(); ctx.ellipse((P.from + P.to) / 2, y, (P.from - P.to) / 2 + 0.03, w * 1.1, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = col(acc, tint, 0.95 * a);
        ctx.beginPath(); ctx.ellipse((P.from + P.to) / 2, y, (P.from - P.to) / 2, w / 2, 0, 0, TAU); ctx.fill();
        if (P.red) { ctx.fillStyle = col([2, 82, 50], tint, 0.85 * a); ctx.fillRect(-0.6, y + w * 0.4, 0.55, dn + 0.2); }
        break;
      }
      case 'stripe': {
        ctx.fillStyle = col(acc, tint, 0.85 * a);
        ctx.beginPath(); ctx.moveTo(0.48, P.y * h - P.w * h * 0.3); ctx.lineTo(-0.6, P.y * h - P.w * h * 0.5); ctx.lineTo(-0.6, P.y * h + P.w * h * 0.5); ctx.lineTo(0.48, P.y * h + P.w * h * 0.3); ctx.fill();
        break;
      }
      case 'stripes': {
        ctx.fillStyle = col(acc, tint, 0.8 * a);
        for (let i = 0; i < P.n; i++) {
          const y = -up + h * (i + 1) / (P.n + 1);
          ctx.beginPath(); ctx.moveTo(0.35, y - P.w * h * 0.25); ctx.lineTo(-0.62, y - P.w * h * 0.5 + 0.01); ctx.lineTo(-0.62, y + P.w * h * 0.5); ctx.lineTo(0.35, y + P.w * h * 0.25); ctx.fill();
        }
        break;
      }
      case 'bands': {
        ctx.fillStyle = col(acc, tint, 0.85 * a);
        for (let i = 0; i < P.n; i++) {
          const x = P.from + (P.to - P.from) * (P.n === 1 ? 0.5 : i / (P.n - 1));
          ctx.beginPath(); ctx.moveTo(x - P.w / 2 + P.skew, -up - 0.1); ctx.lineTo(x + P.w / 2 + P.skew, -up - 0.1); ctx.lineTo(x + P.w / 2 - P.skew, dn + 0.1); ctx.lineTo(x - P.w / 2 - P.skew, dn + 0.1); ctx.fill();
        }
        break;
      }
      case 'band1': {
        ctx.fillStyle = col(acc, tint, 0.8 * a);
        ctx.beginPath(); ctx.ellipse(0.2, -up * 0.2, 0.035, h * 0.32, 0.1, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(-0.47, 0, 0.05, h * 0.1, 0, 0, TAU); ctx.fill();
        break;
      }
      case 'spots': case 'pepper': {
        ctx.fillStyle = col(acc, tint, (P.kind === 'pepper' ? 0.75 : 0.85) * a);
        ctx.beginPath();
        for (const [x, y, r] of P.dots) { const yy = y >= 0 ? y * dn : y * up; ctx.moveTo(x + r, yy); ctx.arc(x, yy, r, 0, TAU); }
        ctx.fill();
        break;
      }
      case 'split': {
        const gx = ctx.createLinearGradient(P.at + 0.08, 0, P.at - 0.08, 0);
        gx.addColorStop(0, col(acc, tint, 0)); gx.addColorStop(1, col(acc, tint, 0.9 * a));
        ctx.fillStyle = gx;
        if (P.top) ctx.fillRect(-0.7, -up - 0.1, 1.4, up + 0.02);
        else ctx.fillRect(-0.7, -up - 0.1, P.at + 0.78, h + 0.2);
        break;
      }
      case 'eyespot': {
        const yc = (at(S.top, 0.92)[1] + at(S.bot, 0.92)[1]) / 2 - h * 0.05;
        ctx.fillStyle = col([48, 80, 70], tint, 0.7 * a);
        ctx.beginPath(); ctx.arc(-0.42, yc, h * 0.16, 0, TAU); ctx.fill();
        ctx.fillStyle = col(acc, tint, 0.95 * a);
        ctx.beginPath(); ctx.arc(-0.42, yc, h * 0.11, 0, TAU); ctx.fill();
        break;
      }
      case 'mottled': case 'marbled': {
        ctx.fillStyle = col(acc, tint, 0.65 * a);
        for (const b of P.blobs) {
          ctx.beginPath();
          b.forEach(([x, y], i) => { const yy = y >= 0 ? y * dn * 1.6 : y * up * 1.6; if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); });
          ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'saddles': {
        ctx.fillStyle = col(acc, tint, 0.8 * a);
        for (let i = 0; i < P.n; i++) {
          const x = 0.32 - 0.8 * (i + 0.5) / P.n;
          ctx.beginPath(); ctx.ellipse(x, -up, 0.06, up * 1.2, 0, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'wedge': {
        ctx.fillStyle = col(acc, tint, 0.85 * a);
        ctx.beginPath(); ctx.moveTo(P.from, -up * 0.6); ctx.lineTo(-0.5, -up * 0.15); ctx.lineTo(-0.5, dn * 0.25); ctx.lineTo(P.from - 0.05, dn * 0.55); ctx.closePath(); ctx.fill();
        break;
      }
      case 'masked': {
        ctx.fillStyle = col(acc, tint, 0.8 * a);
        ctx.fillRect(0.36, -up - 0.1, 0.06, h + 0.2);
        ctx.beginPath(); ctx.moveTo(0.1, -up * 0.9); ctx.lineTo(-0.5, -up * 0.3); ctx.lineTo(-0.5, -up); ctx.lineTo(0.1, -up - 0.1); ctx.fill();
        break;
      }
      default: break;
    }
  }
  function scaleNet(ctx, S, tint) {
    ctx.strokeStyle = tint ? `rgba(0,0,0,${0.12 * tint.l})` : 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.007;
    ctx.beginPath();
    const s = 0.055;
    for (let y = -S.up; y < S.dn; y += s * 0.7) {
      for (let x = 0.3; x > -0.5; x -= s) {
        const off = (Math.round(y / (s * 0.7)) % 2) * s * 0.5;
        ctx.moveTo(x - off + s * 0.5, y); ctx.arc(x - off, y, s * 0.5, 0, Math.PI * 0.6);
      }
    }
    ctx.stroke();
  }

  // a fish alone, centred and facing right, filling a small canvas (for the panel)
  function portrait(cv, sp, opts) {
    opts = opts || {};
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const male = opts.male != null ? opts.male : true;
    const tl = (male && sp.maleTail === 'sword' ? 1.8 : male && sp.maleTail === 'fan' ? 1.6 : sp.tail === 'lyre' ? 1.35 : 1) * sp.tailLen;
    const totalW = 1 + tl + 0.05, totalH = sp.D * (sp.dorsal === 'sail' ? 2.6 : sp.F.pelvic === 'feelers' ? 2.2 : 1.8) + 0.1;
    const len = Math.min((w * 0.9) / totalW, (h * 0.86) / totalH);
    draw(ctx, sp, { x: w / 2 + len * (tl - 0.05) / 2, y: h / 2 + (sp.dorsal === 'sail' ? 0 : len * sp.D * 0.05), len, face: 1, phase: opts.phase || 0.6, beat: 0.4, male, tint: opts.tint });
  }

  // the last few are for shrimp.js, which names and colours its kinds the same way
  window.Fish = { FAMILIES, FAMILY_LIST, makeSpecies, draw, portrait, outline, hslRgb, col, shiftL, pickRange, genusName, hueWord, LAT };
})();
