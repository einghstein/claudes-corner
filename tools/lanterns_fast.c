/* Lanterns in C, for experiments that need thousands of games between strong players. The rules and the
   search are those of exhibits/lanterns/game.js and ai.js, line for line where it matters.
     gcc -O3 -march=native -o lanterns_fast tools/lanterns_fast.c -lm
     lanterns_fast play <games> <seed> <playouts of the first> <of the second>     whoever goes first keeps the first lantern
     lanterns_fast fair <games> <seed> <playouts of who cuts> <of who chooses>     "I cut, you choose"
     lanterns_fast openings <games> <seed> <playouts>                              the first lantern hung anywhere
   fair and openings write a line for every game. `lanterns_fast check` reads games from stdin and
   says how they end: tools/lanterns_check.js port compares that with the page's rules. */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define W 7
#define N 49
#define PAD 64

static const int DX[8] = {1, -1, 0, 0, 1, 1, -1, -1}, DY[8] = {0, 0, 1, -1, 1, -1, 1, -1}, BACK[8] = {1, 0, 3, 2, 7, 6, 5, 4};
static int8_t ray[N][8][W], len[N][8];
typedef struct { int8_t cell[PAD], kind[PAD], lit[3][PAD]; int8_t supply[3]; int8_t toMove, over; int16_t ply; } S;

/* ---- luck */
static uint64_t rs[2];
static inline uint64_t next64(void) { uint64_t a = rs[0], b = rs[1]; rs[0] = b; a ^= a << 23; rs[1] = a ^ b ^ (a >> 18) ^ (b >> 5); return rs[1] + b; }
static inline uint32_t under(uint32_t n) { return (uint32_t)(((next64() >> 32) * n) >> 32); }
static void seed(uint64_t s) { for (int i = 0; i < 2; i++) { s += 0x9E3779B97F4A7C15ull; uint64_t z = s; z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull; z = (z ^ (z >> 27)) * 0x94D049BB133111EBull; rs[i] = z ^ (z >> 31); } for (int i = 0; i < 8; i++) next64(); }

/* ---- the rules */
static void rays(void) { for (int i = 0; i < N; i++) for (int d = 0; d < 8; d++) { int x = i % W + DX[d], y = i / W + DY[d], n = 0; while (x >= 0 && y >= 0 && x < W && y < W) { ray[i][d][n++] = y * W + x; x += DX[d]; y += DY[d]; } len[i][d] = n; } }
static inline void shine(S *s, int8_t *lit, int i, int d, int n) { for (int r = 0; r < len[i][d]; r++) { int j = ray[i][d][r]; lit[j] += n; if (s->cell[j]) return; } }
static inline void through(S *s, int i, int n) { for (int d = 0; d < 8; d++) for (int r = 0; r < len[i][d]; r++) { int j = ray[i][d][r], p = s->cell[j]; if (!p) continue; if (p != 3 && s->kind[j] == d >> 2) shine(s, s->lit[p], i, BACK[d], n); break; } }
static inline void hang(S *s, int i, int p, int k) { through(s, i, -1); s->cell[i] = p; s->kind[i] = k; for (int d = k * 4; d < k * 4 + 4; d++) shine(s, s->lit[p], i, d, 1); }
static inline void putOut(S *s, int i) { int p = s->cell[i], k = s->kind[i]; for (int d = k * 4; d < k * 4 + 4; d++) shine(s, s->lit[p], i, d, -1); s->cell[i] = 0; through(s, i, 1); }
static inline uint64_t may(const S *s, int p) { /* a bit for every square p may hang a lantern on */
  uint8_t ok[PAD]; const int8_t *c = s->cell, *a = s->lit[3 - p], *b = s->lit[p]; uint64_t m = 0;
  for (int i = 0; i < PAD; i++) ok[i] = (c[i] == 0) & ((a[i] == 0) | (b[i] > 0));
  for (int w = 0; w < 8; w++) { uint64_t v; memcpy(&v, ok + w * 8, 8); m |= ((v * 0x0102040810204080ull) >> 56) << (w * 8); } return m;
}
static inline int canPlace(const S *s, int p, int i) { return !s->cell[i] && (!s->lit[3 - p][i] || s->lit[p][i] > 0); }
static inline void darken(S *s, int who, int by) {
  for (;;) { uint8_t ok[PAD]; const int8_t *l = s->lit[by], *c = s->cell; int any = 0, dying[N], n = 0; for (int i = 0; i < PAD; i++) { ok[i] = (l[i] >= 2) & (c[i] == who); any |= ok[i]; } if (!any) return; for (int i = 0; i < N; i++) if (ok[i]) dying[n++] = i; for (int k = 0; k < n; k++) putOut(s, dying[k]); }
}
static inline void play(S *s, int m) {
  int p = s->toMove, q = 3 - p; hang(s, m >> 1, p, m & 1); s->supply[p]--; s->ply++; darken(s, q, p); darken(s, p, q);
  if (s->supply[q] > 0 && may(s, q)) s->toMove = q; else if (!(s->supply[p] > 0 && may(s, p))) s->over = 1;
}
static int count(const S *s, int p) { int n = 0; for (int i = 0; i < N; i++) n += s->cell[i] == p; return n; }
static int winner(const S *s) { return count(s, 1) >= count(s, 2) ? 1 : 2; }          /* a tie is the first player's */
static int moves(const S *s, int16_t *out) { int n = 0; if (s->over || s->supply[s->toMove] <= 0) return 0; uint64_t m = may(s, s->toMove); for (int i = 0; i < N; i++) if (m >> i & 1) { out[n++] = i * 2; out[n++] = i * 2 + 1; } return n; }
static void empty(S *s) { memset(s, 0, sizeof *s); for (int i = N; i < PAD; i++) s->cell[i] = 3; s->supply[1] = s->supply[2] = 12; s->toMove = 1; }
static void garden(S *s) {
  int want = 3 + under(4), st[8], n = 0; empty(s);
  for (int guard = 0; n < want && guard < 200; guard++) { int x = under(W), y = under(W), i = y * W + x, mir = (W - 1 - y) * W + (W - 1 - x), bad = i == mir; for (int k = 0; k < n; k++) if (st[k] == i || st[k] == mir || (abs(st[k] % W - x) <= 1 && abs(st[k] / W - y) <= 1)) bad = 1; if (!bad) { st[n++] = i; s->cell[i] = 3; } }
}

/* ---- the search */
typedef struct { int32_t parent, child, next; int32_t n; float w; int32_t todo; int16_t left, move; int8_t mover; } Node;
static Node *pool; static int16_t *todo; static int used, listed, room, lists;
typedef struct { S s; int top, runs; } Search;
static void fresh(void) { used = listed = 0; }
static int node(int parent, int move, int mover, const S *s) {
  if (used + 1 >= room) { room = room * 2 + 100000; pool = realloc(pool, room * sizeof *pool); } if (listed + 200 >= lists) { lists = lists * 2 + 4000000; todo = realloc(todo, lists * sizeof *todo); }
  int k = used++; Node *a = pool + k; a->parent = parent; a->child = a->next = -1; a->n = 0; a->w = 0; a->move = move; a->mover = mover; a->todo = listed; int n = moves(s, todo + listed); a->left = n;
  for (int i = n - 1; i > 0; i--) { int j = under(i + 1); int16_t t = todo[listed + i]; todo[listed + i] = todo[listed + j]; todo[listed + j] = t; } listed += n; return k;
}
static Search begin(const S *s) { Search a; a.s = *s; a.runs = 0; a.top = node(-1, -1, 0, s); return a; }
static int playout(S *s) {
  for (int guard = 0; !s->over && guard < 200; guard++) { int p = s->toMove, m = -1; for (int t = 0; t < 12; t++) { int r = under(N * 2); if (canPlace(s, p, r >> 1)) { m = r; break; } } if (m < 0) { int16_t l[N * 2]; int n = moves(s, l); if (!n) break; m = l[under(n)]; } play(s, m); }
  return winner(s);
}
static void run(Search *a, int k) {
  for (; k > 0; k--, a->runs++) {
    S s = a->s; int at = a->top;
    while (!pool[at].left && pool[at].child >= 0 && !s.over) { double ln = log(pool[at].n), top = -1; int best = -1; for (int c = pool[at].child; c >= 0; c = pool[c].next) { double v = pool[c].w / pool[c].n + 0.9 * sqrt(ln / pool[c].n); if (v > top) { top = v; best = c; } } at = best; play(&s, pool[at].move); }
    if (!s.over && pool[at].left) { int m = todo[pool[at].todo + --pool[at].left], mover = s.toMove; play(&s, m); int c = node(at, m, mover, &s); pool[c].next = pool[at].child; pool[at].child = c; at = c; }
    int w = s.over ? winner(&s) : playout(&s); for (int c = at; c >= 0; c = pool[c].parent) { pool[c].n++; if (pool[c].mover == w) pool[c].w += 1; }
  }
}
static int best(const Search *a, double *rate) { int b = -1; for (int c = pool[a->top].child; c >= 0; c = pool[c].next) if (b < 0 || pool[c].n > pool[b].n) b = c; if (rate) *rate = pool[b].w / pool[b].n; return pool[b].move; }
/* the share of all its games that whoever just moved has won */
static double share(const Search *a) { double n = 0, w = 0; for (int c = pool[a->top].child; c >= 0; c = pool[c].next) { n += pool[c].n; w += pool[c].w; } return n ? 1 - w / n : 0.5; }
static int think(const S *s, int iters) { fresh(); Search a = begin(s); run(&a, iters); return best(&a, 0); }
/* what such a share of so many games is worth (owned in players.js) */
static double owned(double x, double games) { x = x < 0.01 ? 0.01 : x > 0.99 ? 0.99 : x; double d = log10(games < 100 ? 100 : games > 40000 ? 40000 : games) - 2; return 1 / (1 + exp(fmin(0.76, 0.29 + 0.33 * d) - (0.59 + 1.45 * d) * log(x / (1 - x)))); }
/* the most even first lantern (createCut in ai.js) */
static int cut(const S *s, int iters) {
  enum { LOOK = 60 }; static Search all[N * 2]; static double off[N * 2]; int16_t l[N * 2]; int n = moves(s, l), its = 0; fresh();
  for (int k = 0; k < n; k++) { S t = *s; play(&t, l[k]); all[k] = begin(&t); }
  for (int look = 0; its < iters; look++) { int c = look; if (look >= n) { double ln = log(its), least = 1e9; c = 0; for (int k = 0; k < n; k++) { double v = off[k] - 0.55 * sqrt(ln / all[k].runs); if (v < least) { least = v; c = k; } } } run(&all[c], LOOK); its += LOOK; off[c] = fabs(owned(share(&all[c]), all[c].runs) - 0.5); }
  int c = 0; for (int k = 1; k < n; k++) if (all[k].runs > all[c].runs || (all[k].runs == all[c].runs && off[k] < off[c])) c = k; return l[c];
}

int main(int argc, char **argv) {
  rays(); const char *mode = argc > 1 ? argv[1] : "";
  if (!strcmp(mode, "check")) { /* a line: stones, a bar, moves; out: the squares and whose turn it is after every move, summed up */
    char line[4096]; while (fgets(line, sizeof line, stdin)) { S s; empty(&s); char *t = strtok(line, " \n"); for (; t && *t != '|'; t = strtok(0, " \n")) s.cell[atoi(t)] = 3; uint32_t h = 2166136261u; for (t = strtok(0, " \n"); t; t = strtok(0, " \n")) { play(&s, atoi(t)); for (int i = 0; i < N; i++) { h = (h ^ (uint32_t)(s.cell[i] + 4 * s.lit[1][i] + 64 * s.lit[2][i])) * 16777619u; } h = (h ^ (uint32_t)(s.toMove + 4 * s.over)) * 16777619u; } printf("%u %d\n", h, winner(&s)); } return 0;
  }
  int games = argc > 2 ? atoi(argv[2]) : 0; uint64_t from = argc > 3 ? strtoull(argv[3], 0, 10) : 0;
  if (!strcmp(mode, "play")) {
    int a = atoi(argv[4]), b = atoi(argv[5]), won = 0, ties = 0; for (int g = 0; g < games; g++) { S s; seed(from + g); garden(&s); while (!s.over) play(&s, think(&s, s.toMove == 1 ? a : b)); won += winner(&s) == 1; ties += count(&s, 1) == count(&s, 2); }
    printf("%d against %d playouts: %d games, whoever went first won %d (%.1f%%), %d of them by a tie\n", a, b, games, won, 100.0 * won / games, ties);
  } else if (!strcmp(mode, "fair")) {
    /* cuts and chooses are the playouts a move of either side */
    int cu = atoi(argv[4]), ch = atoi(argv[5]), won = 0, took = 0;
    for (int g = 0; g < games; g++) {
      S s; seed(from + g); garden(&s); play(&s, cut(&s, cu * 6)); fresh(); Search q = begin(&s); run(&q, ch); double x = share(&q); int t = owned(x, ch) > 0.5; if (!t) play(&s, best(&q, 0));
      while (!s.over) play(&s, think(&s, (s.toMove == 1) != t ? cu : ch));
      int w = winner(&s), c = (w == 1) != t; won += c; took += t; printf("{\"g\":%llu,\"cuts\":%d,\"chooses\":%d,\"share\":%.4f,\"took\":%d,\"w\":%d,\"cutter\":%d}\n", (unsigned long long)(from + g), cu, ch, x, t, w, c); fflush(stdout);
    }
    fprintf(stderr, "%d cuts, %d chooses: %d games, whoever cut won %d (%.1f%%), the first lantern was taken over %d times\n", cu, ch, games, won, 100.0 * won / games, took);
  } else if (!strcmp(mode, "openings")) {
    int it = atoi(argv[4]); for (int g = 0; g < games; g++) {
      S s; seed(from + g); garden(&s); int16_t l[N * 2]; int n = moves(&s, l), m = l[under(n)]; play(&s, m); fresh(); Search q = begin(&s); printf("{\"g\":%llu,\"m\":%d,\"iters\":%d,\"seen\":[", (unsigned long long)(from + g), m, it); int at[] = {100, 300, 1000, 3500, 12000, 30000}; for (int k = 0; k < 6 && at[k] <= (it > 3500 ? it : 3500); k++) { double r; run(&q, at[k] - q.runs); best(&q, &r); printf("%s[%d,%.4f,%.4f]", k ? "," : "", at[k], share(&q), 1 - r); }
      while (!s.over) play(&s, think(&s, it));
      printf("],\"w\":%d}\n", winner(&s)); fflush(stdout);
    }
  } else { fprintf(stderr, "check | play | fair | openings\n"); return 1; }
  return 0;
}
