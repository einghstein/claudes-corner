#!/usr/bin/env python3
"""Can the words of the Globe's voice be understood? Nobody listens to this project's sounds while it is
being made, so a listener made of arithmetic does. It learns words from two other talking machines on
this computer (flite, whose voices were built from recordings of people, and espeak-ng) and then has to
say which word the Globe's voice said. The same exam for those machines shows what a good mark is.

    python3 tools/voice_check.py [words] [inside] [quick]       about half a minute each
    python3 tools/voice_check.py picture out.png shathi zobao   the same words side by side

"words" are 69 short ones that differ in one sound, "inside" are consonants between two vowels,
"quick" leaves out the exam of the other machines.

Needs numpy, scipy, libespeak-ng, libflite and Deno (matplotlib for pictures). Plays nothing."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import ctypes as ct, functools, json, re, subprocess, sys, time
from collections import Counter
from math import gcd
from multiprocessing import Pool
import numpy as np
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__)); RATE = 16000


# ---------------------------------------------------------------- the three machines
def at16(x, rate):
    if rate == RATE: return x
    g = gcd(int(rate), RATE); return resample_poly(x, RATE // g, int(rate) // g)

def sounds(word): return re.findall('sh|ch|th|kh|zh|ts|dh|[a-zY]', word)      # Y is the vowel in "tür"
ESPEAK = {'th': 'T', 'dh': 'D', 'sh': 'S', 'zh': 'Z', 'kh': 'x', 'ch': 'tS', 'j': 'dZ', 'y': 'j', 'Y': 'y', 'r': '*'}
# the recorded voices only speak well when they read real words, so each word has an English one that sounds like it
C1 = 'p t k b d g f v dh s z sh h ch j m n l w y'.split(); C2 = [c for c in C1 if c != 'dh']; FRAMES = ['k n', 'r d', 'n t', 's d', 'b t', 'sh t']
WORDS = [c + 'i' for c in C1] + [c + 'u' for c in C2] + [f.replace(' ', v) for f in FRAMES for v in 'aeiou']
READ = dict(zip(WORDS, ('pea tea key bee dee ghee fee vee thee see zee she he chee gee me knee lee we ye  poo too coo boo do goo foo voo sue zoo shoe who chew jew moo new loo woo you  '
    'con ken keen cone coon  rod red reed rode rude  knot net neat note newt  sod said seed sowed sued  bot bet beat boat boot  shot shet sheet shoat shoot').split()))

@functools.lru_cache(None)
def espeak_lib():
    lib = ct.CDLL('libespeak-ng.so.1'); heard = []; call = ct.CFUNCTYPE(ct.c_int, ct.POINTER(ct.c_short), ct.c_int, ct.c_void_p)
    @call
    def take(wav, n, events):
        if n > 0 and wav: heard.append(np.ctypeslib.as_array(wav, (n,)).copy())
        return 0
    rate = lib.espeak_Initialize(2, 0, None, 0); lib.espeak_SetSynthCallback(take); return lib, heard, take, rate

def espeak(word, voice):
    lib, heard, _, rate = espeak_lib(); heard.clear()
    if lib.espeak_SetVoiceByName(voice.encode()): raise SystemExit('espeak has no voice ' + voice)
    lib.espeak_SetParameter(1, 150, 0)
    say = ('[[' + ''.join(ESPEAK.get(s, s) for s in sounds(word)) + ']]').encode()
    lib.espeak_Synth(say, len(say) + 1, 0, 1, 0, 0x101, None, None); lib.espeak_Synchronize()
    return at16(np.concatenate(heard) / 32768.0, rate)

class Wave(ct.Structure): _fields_ = [('type', ct.c_char_p), ('rate', ct.c_int), ('n', ct.c_int), ('channels', ct.c_int), ('samples', ct.POINTER(ct.c_short))]

@functools.lru_cache(None)
def flite_lib(voice):
    lib = ct.CDLL('libflite.so.1', mode=ct.RTLD_GLOBAL)
    for part in ('usenglish', 'cmulex'): ct.CDLL(f'libflite_{part}.so.1', mode=ct.RTLD_GLOBAL)
    lib.flite_init(); lib.flite_text_to_wave.restype = ct.POINTER(Wave); lib.flite_text_to_wave.argtypes = [ct.c_char_p, ct.c_void_p]
    get = getattr(ct.CDLL(f'libflite_cmu_us_{voice}.so.1'), f'register_cmu_us_{voice}'); get.restype = ct.c_void_p; get.argtypes = [ct.c_char_p]; return lib, get(None)

def flite(word, voice):
    lib, v = flite_lib(voice); w = lib.flite_text_to_wave(READ.get(word, word).encode(), v).contents; return at16(np.ctypeslib.as_array(w.samples, (w.n,)) / 32768.0, w.rate)

def globe(words, speaker, more=None):
    out = subprocess.run(['nice', 'deno', 'run', '-A', HERE + '/voice_render.js'], input=json.dumps([[w, speaker, 'family of ' + speaker, more] for w in words]).encode(), capture_output=True, check=True).stdout
    n = int.from_bytes(out[:4], 'little'); notes = json.loads(out[4:4 + n]); x = np.frombuffer(out[4 + n:], np.float32).astype(float)
    return [(d, at16(x[d['at']:d['at'] + d['n']], d['rate'])) for d in notes]


# ---------------------------------------------------------------- the listener
def trim(x, db=32):                             # recordings of people carry a faint noise that belongs to no word
    e = np.array([np.sqrt(np.mean(x[i:i + 160] ** 2)) for i in range(0, len(x) - 160, 80)]); on = np.where(e > e.max() * 10 ** (-db / 20))[0]
    return x[max(0, on[0] * 80 - 160): on[-1] * 80 + 320]

def bank(size, n=28, lo=90, hi=7000, fft=512):  # an ear hears pitch in bands that get wider upwards; a small throat shifts all of them
    mel = lambda f: 1127 * np.log(1 + f / 700); p = 700 * (np.exp(np.linspace(mel(lo), mel(hi), n + 2) / 1127) - 1) * size; f = np.arange(fft // 2 + 1) * RATE / fft
    return np.array([np.clip(np.minimum((f - p[i]) / (p[i + 1] - p[i]), (p[i + 2] - f) / (p[i + 2] - p[i + 1])), 0, None) for i in range(n)])
SIZES = [0.86, 0.92, 0.98, 1.04, 1.1, 1.16]; BANDS, KEEP, FLOOR = [bank(s) for s in SIZES], 13, 1e-4
SHAPE = np.array([[np.cos(np.pi * k * (n + 0.5) / 28) for n in range(28)] for k in range(KEEP)]) * np.sqrt(2 / 28)
LIFT = np.concatenate([[1], 1 + 6 * np.sin(np.pi * np.arange(1, KEEP) / 22)])

def ear(x):                                     # the shape of the spectrum, 125 times a second, once for each size of throat
    x = trim(x); x = np.append(x[0], x[1:] - 0.97 * x[:-1]); n, hop = 400, 128; out = []
    if len(x) < n + 8 * hop: x = np.pad(x, (0, n + 8 * hop - len(x)))
    p = np.abs(np.fft.rfft(x[np.arange(0, len(x) - n, hop)[:, None] + np.arange(n)] * np.hamming(n), 512)) ** 2
    for b in BANDS: e = p @ b.T; c = np.log(e + e.max() * FLOOR) @ SHAPE.T; c[:, 0] = (c[:, 0] - c[:, 0].max()) * 0.35; out.append(c * LIFT)
    return out

def used_to(words):                             # one gets used to a voice: its average colour stops mattering
    a = np.concatenate(words); m, s = a.mean(0), a.std(0) + 1e-6; out = []
    for w in words:
        g = (w - m) / s; p = np.pad(g, ((2, 2), (0, 0)), 'edge'); out.append(np.hstack([g, 2.2 * (2 * (p[4:] - p[:-4]) + p[3:-1] - p[1:-3]) / 10]).astype(np.float32))
    return out

class Memory:                                   # many remembered words; how far is each from this one, however fast it is said?
    def __init__(s, words):
        s.n, s.len = len(words), np.array([len(w) for w in words]); s.m = s.len.max(); s.all = np.concatenate(words); s.sq = (s.all ** 2).sum(1)
        s.k, s.j = np.repeat(np.arange(s.n), s.len), np.concatenate([np.arange(n) for n in s.len])
    def far(s, t):
        n, d = len(t), np.full((len(t), s.n, s.m), 1e3, np.float32); d[:, s.k, s.j] = np.sqrt(np.maximum(0, (t ** 2).sum(1)[:, None] + s.sq - 2 * t @ s.all.T))
        D = np.full((n + 2, s.n, s.m + 2), 1e9, np.float32); D[1, :, 1] = 0
        for i in range(n):
            a = D[i + 1, :, 1:-1] + 2 * d[i]; a[:, 1:] = np.minimum(a[:, 1:], D[i + 1, :, 1:-2] + 2 * d[i, :, :-1] + d[i, :, 1:])
            if i: a = np.minimum(a, D[i, :, 1:-1] + 2 * d[i - 1] + d[i])
            D[i + 2, :, 2:] = a
        return D[n + 1, np.arange(s.n), s.len + 1] / (n + s.len)

PEOPLE = ['flite slt', 'flite rms', 'flite awb', 'flite kal16']; ROBOTS = ['espeak sq', 'espeak sq+f2', 'espeak eo+m3', 'espeak es+f4', 'espeak fi', 'espeak it+m5']; MINE = ['globe ' + c for c in 'abcdef']

def learn(job):                                 # what a voice sounds like, for each size of throat it may have
    voice, words, more = job; kind, name = voice.split(' ', 1)
    heard = [ear(x) for _, x in globe(words, name, more)] if kind == 'globe' else [ear((flite if kind == 'flite' else espeak)(w, name)) for w in words]
    return [used_to([h[k] for h in heard]) for k in range(len(SIZES))]

VOICES = {}
def exam(job):                                  # one voice says every word; which of its set does the listener take it for?
    voice, teachers, sets = job; first = teachers[0]; teachers = [t for t in teachers if t != voice]; heard, close, some = {}, [], range(0, len(VOICES[voice][0]), 7)
    def size(v): return int(np.argmin([sum(Memory([VOICES[first][2][w]]).far(VOICES[v][k][w])[0] for w in some) for k in range(len(SIZES))])) if v != first else 2
    known = {t: VOICES[t][size(t)] for t in teachers}; mine = VOICES[voice][size(voice)]
    for s in sets:
        mem = Memory([known[t][w] for t in teachers for w in s])
        for i, w in enumerate(s):
            d = mem.far(mine[w]).reshape(len(teachers), len(s)); d = (d - d.mean(1, keepdims=True)).mean(0); heard[w] = s[int(d.argmin())]; close += [d[k] > d[i] for k in range(len(s)) if k != i]
    return heard, float(np.mean(close))

def part(title, words, groups, names, jobs, more):   # groups: {name: (sets of words to choose among, what tells the words of a set apart)}
    global VOICES; t0 = time.time(); sets = [s for g, _ in groups.values() for s in g]
    with Pool(4) as pool: VOICES = dict(zip(names, pool.map(learn, [(v, words, more) for v in names], 1)))
    with Pool(4) as pool: marks = [pool.map_async(exam, [(v, teach, sets) for v in who], 1) for _, who, teach in jobs]; marks = [m.get() for m in marks]
    print(title + ': how many of 100 are understood, choosing among ' + ', '.join(f'{len(g[0])} {n}' for n, (g, _) in groups.items()) + '; and one of two that differ in one sound')
    for (name, who, _), m in zip(jobs, marks): print(f'  {name:52}' + '  '.join(f'{n} {np.mean([[h[w] == w for s in g for w in s] for h, _ in m]) * 100:3.0f}' for n, (g, _) in groups.items()) + f'   pairs {np.mean([c for _, c in m]) * 100:5.1f}   ' + ' '.join(f'{np.mean([h[w] == w for w in h]) * 100:.0f}' for h, _ in m))
    for (name, who, teach), m in zip(jobs, marks):
        if who is not MINE: continue
        print('  what the Globe\'s sounds are taken for, taught by ' + ('people' if teach is PEOPLE else 'espeak'))
        for n, (g, tell) in groups.items():
            for k in sorted({t for l in tell for t in l}, key=lambda k: (len(k), k)): print(f'    {k:3}', ' '.join(f'{a}{c}' for a, c in Counter(l[s.index(h[s[l.index(k)]])] for h, _ in m for s, l in zip(g, tell) if k in l).most_common(5)), end='' if len(k) < 9 else '\n')
            print()
    print(f'  {time.time() - t0:.0f} s')

PEOPLE = ['flite rms', 'flite slt', 'flite awb', 'flite kal16']; ROBOTS = ['espeak sq', 'espeak sq+f2', 'espeak eo+m3', 'espeak es+f4', 'espeak fi', 'espeak it+m5']; MINE = ['globe ' + c for c in 'abcdef']
def words(more=None, quick=False):
    a, b = len(C1), len(C1) + len(C2); groups = {'consonants': ([list(range(a)), list(range(a, b))], [C1, C2]), 'vowels': ([list(range(b + i * 5, b + i * 5 + 5)) for i in range(len(FRAMES))], [list('aeiou')] * len(FRAMES))}
    jobs = [('real voices, by someone who knows real voices', PEOPLE, PEOPLE), ('espeak, by the same', ROBOTS, PEOPLE), ('THE GLOBE, by the same', MINE, PEOPLE), ('espeak, by someone who knows espeak', ROBOTS, ROBOTS), ('real voices, by the same', PEOPLE, ROBOTS), ('THE GLOBE, by the same', MINE, ROBOTS)]
    part('Words', WORDS, groups, PEOPLE + ROBOTS + MINE, [j for j in jobs if j[1] is MINE or not quick], more)

def inside(more=None, quick=False):
    C = 'p t k q b d g f v th dh s z sh zh kh h ts ch j m n l r w y'.split(); V = 'aiu'; jobs = [('espeak, by someone who knows espeak', ROBOTS, ROBOTS), ('THE GLOBE, by the same', MINE, ROBOTS)]
    part('Inside a word', [v + c + v for v in V for c in C], {'consonants': ([list(range(i * len(C), i * len(C) + len(C))) for i in range(3)], [C] * 3)}, ROBOTS + MINE, [j for j in jobs if j[1] is MINE or not quick], more)

def picture(out, words):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(3, len(words), figsize=(5.2 * len(words), 9), squeeze=False)
    def show(a, x, title):
        x = trim(x); x = np.append(x[0], x[1:] - 0.95 * x[:-1]); n = 160; s = 20 * np.log10(np.array([np.abs(np.fft.rfft(x[i:i + n] * np.hanning(n), 512)) for i in range(0, len(x) - n, 32)]).T + 1e-6)
        a.imshow(s, origin='lower', aspect='auto', cmap='gray_r', vmin=s.max() - 55, vmax=s.max(), extent=[0, len(x) / RATE, 0, 8]); a.set_title(title, fontsize=10)
    for j, (d, x) in enumerate(globe(words, 'a')):
        show(ax[0, j], x, 'the Globe: ' + d['word']); show(ax[1, j], espeak(d['word'], 'sq'), 'espeak'); show(ax[2, j], flite(d['word'], 'slt'), 'flite')
        for s, a, b in d['marks']: ax[0, j].text((a + b) / 2 - 0.03, 7.5, s, color='r', fontsize=11)
    plt.tight_layout(); plt.savefig(out, dpi=62)

if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['picture']: picture(args[1], args[2:])
    else:
        quick = 'quick' in args; more = next((json.loads(a) for a in args if a.startswith('{')), None)
        for p in [a for a in args if a in ('words', 'inside')] or ['words', 'inside']: globals()[p](more, quick)
