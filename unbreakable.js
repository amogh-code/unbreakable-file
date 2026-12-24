/*! Unbreakable File 1.0.0, MIT licence. https://amogh-code.github.io/unbreakable-file/
    Break a file into pieces. Lose some. Any few that are left make the whole file again.
    Reed-Solomon erasure coding (Reed and Solomon, 1960), with the same number table as Backblaze's
    JavaReedSolomon and klauspost/reedsolomon. Not encryption: the pieces can be read. */
(function (root, make) {
  const api = make(make);
  if (typeof module === 'object' && module.exports) { module.exports = api; module.exports.default = api; }
  else root.Unbreakable = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function make(self) {
  'use strict';
  const VERSION = '1.0.0';

  // ---------- SHA-256 ----------
  const K = new Int32Array(64), H0 = new Int32Array(8), W = new Int32Array(64);
  { let n = 2, c = 0; const part = x => (x - Math.floor(x)) * 4294967296 | 0;
    while (c < 64) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (p) { if (c < 8) H0[c] = part(Math.sqrt(n)); K[c++] = part(Math.cbrt(n)); } n++; } }

  function squeeze(h, b, o, end) {
    let A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
    for (; o < end; o += 64) {
      for (let i = 0, j = o; i < 16; i++, j += 4) W[i] = b[j] << 24 | b[j + 1] << 16 | b[j + 2] << 8 | b[j + 3];
      for (let i = 16; i < 64; i++) {
        const x = W[i - 15], y = W[i - 2];
        W[i] = (((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) + W[i - 7] | 0) + (((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + W[i - 16] | 0) | 0;
      }
      let a = A, b2 = B, c = C, d = D, e = E, f = F, g = G, k = H;
      for (let i = 0; i < 64; i++) {
        const t = (k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) | 0) + ((g ^ e & (f ^ g)) + (K[i] + W[i] | 0) | 0) | 0;
        const u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b2 | c & (a | b2)) | 0;
        k = g; g = f; f = e; e = d + t | 0; d = c; c = b2; b2 = a; a = t + u | 0;
      }
      A = A + a | 0; B = B + b2 | 0; C = C + c | 0; D = D + d | 0; E = E + e | 0; F = F + f | 0; G = G + g | 0; H = H + k | 0;
    }
    h[0] = A; h[1] = B; h[2] = C; h[3] = D; h[4] = E; h[5] = F; h[6] = G; h[7] = H;
  }
  const tail = new Uint8Array(192);
  /** Hash b[from..to) followed by the few bytes in `extra`. */
  function finish(h, b, from, to, extra, total, size) {
    const left = to - from & 63, whole = to - left; if (whole > from) squeeze(h, b, from, whole);
    let n = 0; for (let i = whole; i < to; i++) tail[n++] = b[i];
    if (extra) for (let i = 0; i < extra.length; i++) tail[n++] = extra[i];
    tail[n++] = 128; while (n % 64 !== 56) tail[n++] = 0;
    const bits = total * 8; let hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    for (let i = 3; i >= 0; i--) { tail[n + i] = hi & 255; hi >>>= 8; tail[n + 4 + i] = lo & 255; lo >>>= 8; }
    squeeze(h, tail, 0, n + 8);
    const out = new Uint8Array(size || 32); for (let i = 0; i < out.length; i++) out[i] = h[i >> 2] >>> 24 - (i & 3) * 8; return out;
  }
  const sha = (b, extra, size) => finish(H0.slice(), b, 0, b.length, extra, b.length + (extra ? extra.length : 0), size);
  function* shaSlow(b, step) {                      // same answer, with pauses for long input
    const h = H0.slice(), S = 1 << 18; let o = 0;
    while (b.length - o > S) { squeeze(h, b, o, o + S); o += S; step(S); yield; }
    step(b.length - o); return finish(h, b, o, b.length, null, b.length);
  }

  // ---------- Numbers that wrap round at 256: add is XOR, multiply uses two lookup lists ----------
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  const pow = (a, n) => n === 0 ? 1 : a === 0 ? 0 : EXP[LOG[a] * n % 255];
  function invert(m) {
    const n = m.length, a = m.map((r, i) => { const x = new Uint8Array(2 * n); x.set(r); x[n + i] = 1; return x; });
    for (let c = 0; c < n; c++) {
      let p = c; while (p < n && !a[p][c]) p++;
      if (p === n) throw new Error('singular');
      if (p !== c) { const t = a[p]; a[p] = a[c]; a[c] = t; }
      const s = EXP[255 - LOG[a[c][c]]]; if (s !== 1) for (let j = c; j < 2 * n; j++) a[c][j] = mul(a[c][j], s);
      for (let r = 0; r < n; r++) { const f = a[r][c]; if (r !== c && f) { const lf = LOG[f], x = a[r], y = a[c]; for (let j = c; j < 2 * n; j++) if (y[j]) x[j] ^= EXP[LOG[y[j]] + lf]; } }
    }
    return a.map(r => r.slice(n));
  }
  const times = (a, b) => a.map(r => { const o = new Uint8Array(b[0].length); for (let j = 0; j < o.length; j++) { let v = 0; for (let i = 0; i < r.length; i++) v ^= mul(r[i], b[i][j]); o[j] = v; } return o; });
  const tables = new Map();
  /** n rows of k numbers. Any k rows can be turned back. The first k rows leave the file as it is. */
  function grid(k, n) {
    const key = k * 256 + n; if (tables.has(key)) return tables.get(key);
    const v = Array.from({ length: n }, (_, r) => Uint8Array.from({ length: k }, (_, c) => pow(r, c)));
    const g = times(v, invert(v.slice(0, k))); if (tables.size > 20) tables.clear(); tables.set(key, g); return g;
  }
  // Four rows at a time: one lookup gives four answers packed in one 32-bit number.
  const PART = 8192, acc = new Uint32Array(PART);
  function mixer(rows) {
    const sets = [];
    for (let r = 0; r < rows.length; r += 4) sets.push(Array.from(rows[r], (_, c) => {
      const t = new Uint32Array(256), f = [0, 1, 2, 3].map(q => rows[r + q] ? rows[r + q][c] : 0);
      if (f.some(Boolean)) for (let x = 1; x < 256; x++) t[x] = mul(f[0], x) | mul(f[1], x) << 8 | mul(f[2], x) << 16 | mul(f[3], x) << 24;
      return t;
    }));
    /** ins and outs are [array, offset] pairs. Reading past the end of an array counts as 0. */
    return (ins, outs, len) => {
      for (let from = 0; from < len; from += PART) {
        const L = Math.min(PART, len - from);
        for (let s = 0; s < sets.length; s++) {
          acc.fill(0, 0, L);
          for (let c = 0; c < ins.length; c++) {
            const t = sets[s][c], a = ins[c][0], o = ins[c][1] + from, m = Math.min(L, a.length - o);
            for (let i = 0; i < m; i++) acc[i] ^= t[a[o + i]];
          }
          for (let q = 0; q < 4 && s * 4 + q < outs.length; q++) {
            const w = outs[s * 4 + q], a = w[0], o = w[1] + from, sh = q * 8;
            for (let i = 0; i < L; i++) a[o + i] = acc[i] >>> sh;
          }
        }
      }
    };
  }

  // ---------- What a piece looks like ----------
  // label | 8-byte code for every block | the blocks | the same codes again | the same label again
  // label: UNBR, version, need, pieces, number, block size, steps, end?, length(6), id(32), hash of the file(32), steps x 32, check(8)
  const BASE = 81, MAGIC = [85, 78, 66, 82], TAG = 8;
  const hex = b => Array.from(b, x => (x + 256).toString(16).slice(1)).join('');
  const same = (a, b, n = a.length) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };
  const sizes = (k, len, log) => { const data = Math.ceil(len / k), B = 1 << log; return { data, B, S: Math.ceil(data / B) }; };
  const stepsFor = n => Math.ceil(Math.log2(n));
  const six = (b, o, v) => { for (let i = 5; i >= 0; i--) { b[o + i] = v % 256; v = Math.floor(v / 256); } };
  const blockTag = (b, from, to, s, i) => finish(H0.slice(), b, from, to, [s >>> 24, s >>> 16 & 255, s >>> 8 & 255, s & 255, i], to - from + 5, TAG);
  const pair = (a, b) => { const x = new Uint8Array(65); x[0] = 1; x.set(a, 1); x.set(b, 33); return sha(x); };
  const leafOf = (tags, i) => sha(tags, [i]);
  const nameIt = (k, n, log, len, fh, top) => { const x = new Uint8Array(14 + 9 + 64); x.set([117, 110, 98, 114, 101, 97, 107, 97, 98, 108, 101, 32, 49, 10]); x[14] = k; x[15] = n; x[16] = log; six(x, 17, len); x.set(fh, 23); x.set(top, 55); return sha(x); };
  const climb = (leaf, i, steps) => { let h = leaf; for (const s of steps) { h = i & 1 ? pair(s, h) : pair(h, s); i >>= 1; } return h; };

  function fail(code, say, more) { const e = new Error(say); e.code = code; Object.assign(e, more); return e; }

  function* smashing(file, k, n, step) {
    const len = file.length; let log = 8; while (log < 16 && Math.ceil(len / k) / (1 << log) > 64) log++;
    const { data, B, S } = sizes(k, len, log), depth = stepsFor(n), hs = BASE + depth * 32 + 8, size = 2 * (hs + S * TAG) + data;
    const out = Array.from({ length: n }, () => new Uint8Array(size)), at = hs + S * TAG;
    for (let i = 0; i < k; i++) out[i].set(file.subarray(Math.min(len, i * data), Math.min(len, (i + 1) * data)), at);
    const mix = n > k ? mixer(grid(k, n).slice(k)) : null, leaves = [];
    for (let s = 0; s < S; s++) {
      const L = Math.min(B, data - s * B), o = at + s * B;
      if (mix) mix(out.slice(0, k).map(p => [p, o]), out.slice(k).map(p => [p, o]), L);
      for (let i = 0; i < n; i++) out[i].set(blockTag(out[i], o, o + L, s, i), hs + s * TAG);
      step(L * n); yield;
    }
    for (let i = 0; i < n; i++) { out[i].copyWithin(at + data, hs, at); leaves.push(leafOf(out[i].subarray(hs, at), i)); }
    const rows = [leaves.concat(Array.from({ length: (1 << depth) - n }, () => new Uint8Array(32)))];
    while (rows[rows.length - 1].length > 1) { const r = rows[rows.length - 1], u = []; for (let i = 0; i < r.length; i += 2) u.push(pair(r[i], r[i + 1])); rows.push(u); }
    const fh = yield* shaSlow(file, step), id = nameIt(k, n, log, len, fh, rows[depth][0]);
    for (let i = 0; i < n; i++) for (const end of [0, 1]) {
      const h = new Uint8Array(hs); h.set(MAGIC); h.set([1, k, n, i, log, depth, end], 4); six(h, 11, len); h.set(id, 17); h.set(fh, 49);
      for (let d = 0, j = i; d < depth; d++, j >>= 1) h.set(rows[d][j ^ 1], BASE + d * 32);
      h.set(sha(h.subarray(0, hs - 8), null, 8), hs - 8); out[i].set(h, end ? size - hs : 0);
    }
    return { id: hex(id), need: k, lose: n - k, pieces: out };
  }

  /** Find every label in some bytes, even with junk before, between or after. */
  function labels(b) {
    const found = [];
    for (let o = b.indexOf(85); o >= 0 && o + BASE + 8 <= b.length; o = b.indexOf(85, o + 1)) {
      if (b[o + 1] !== 78 || b[o + 2] !== 66 || b[o + 3] !== 82 || b[o + 4] !== 1) continue;
      const k = b[o + 5], n = b[o + 6], i = b[o + 7], log = b[o + 8], depth = b[o + 9], hs = BASE + depth * 32 + 8;
      if (depth > 8 || o + hs > b.length || !same(sha(b.subarray(o, o + hs - 8), null, 8), b.subarray(o + hs - 8, o + hs))) continue;
      let len = 0; for (let j = 11; j < 17; j++) len = len * 256 + b[o + j];
      if (!k || k > n || i >= n || depth !== stepsFor(n) || log < 8 || log > 16 || !len) continue;
      const z = sizes(k, len, log), size = 2 * (hs + z.S * TAG) + z.data;
      found.push({ k, n, i, log, len, depth, hs, size, ...z, id: hex(b.subarray(o + 17, o + 49)), key: hex(b.subarray(o + 17, o + 81)) + [k, n, log, len].join(), fh: b.slice(o + 49, o + 81),
        steps: Array.from({ length: depth }, (_, d) => b.slice(o + BASE + d * 32, o + BASE + d * 32 + 32)), base: b[o + 10] ? o + hs - size : o });
      o += hs - 1;
    }
    return found;
  }

  /** Read one copy of piece i, block by block, at one or more places it could start. */
  function readCopy(b, L, i, bases, steps) {
    const good = new Array(L.S).fill(-1), codes = L.S * TAG, where = L.hs + codes; let n = 0, sure = false;
    let lists = []; for (const base of bases) lists.push(base + L.hs, base + where + L.data);   // where a list of codes could start
    if (steps) for (const q of lists) if (q >= 0 && q + codes <= b.length && hex(nameIt(L.k, L.n, L.log, L.len, L.fh, climb(leafOf(b.subarray(q, q + codes), i), i, steps))) === L.id) { lists = [q]; sure = true; break; }
    for (let s = 0; s < L.S; s++) {
      const size = Math.min(L.B, L.data - s * L.B);
      look: for (const base of bases) {
        const o = base + where + s * L.B; if (o < 0 || o + size > b.length) continue;
        const t = blockTag(b, o, o + size, s, i);
        for (const l of lists) { const q = l + s * TAG; if (q >= 0 && q + TAG <= b.length && same(t, b.subarray(q, q + TAG))) { good[s] = o; n++; break look; } }
      }
    }
    return { b, i, good, n, sure };
  }

  /** Sort a heap of bytes into files, pieces and good blocks. */
  function* sorting(heap, step) {
    const files = new Map(), blank = [];
    const file = L => { let f = files.get(L.key); if (!f) files.set(L.key, f = { L, copies: [], sure: false }); return f; };
    for (let x = 0; x < heap.length; x++) {
      const b = heap[x], groups = new Map();
      for (const l of labels(b)) { const q = l.key + '/' + l.i; if (!groups.has(q)) groups.set(q, { l, bases: [] }); const g = groups.get(q); if (!g.bases.includes(l.base) && g.bases.length < 6) g.bases.push(l.base); }
      if (!groups.size) blank.push(x);
      for (const { l, bases } of groups.values()) { const f = file(l), c = readCopy(b, l, l.i, bases, l.steps); c.from = x; f.copies.push(c); if (c.sure) f.sure = true; yield; }
      step(b.length); yield;
    }
    // Both labels gone: another piece of the same file knows the layout. Try each number until the codes fit.
    const unknown = [];
    for (const x of blank) {
      let hit = null; const b = heap[x];
      for (const f of files.values()) { const L = f.L, bases = [...new Set([0, b.length - L.size])];
        for (let i = 0; i < L.n && !hit; i++) for (let s = 0; s < Math.min(L.S, 12) && !hit; s++) for (const base of bases) {
          const o = base + L.hs + L.S * TAG + s * L.B, e = o + Math.min(L.B, L.data - s * L.B); if (o < 0 || e > b.length) continue;
          const t = blockTag(b, o, e, s, i);
          if ([base + L.hs, base + L.hs + L.S * TAG + L.data].some(l => l >= 0 && l + (s + 1) * TAG <= b.length && same(t, b.subarray(l + s * TAG, l + s * TAG + TAG)))) { const c = readCopy(b, L, i, bases, null); c.from = x; c.bare = true; f.copies.push(c); hit = c; break; }
        } if (hit) break; }
      if (!hit) unknown.push(x); yield;
    }
    // Two labels that share an id but disagree about the file: only the proven one counts.
    const list = [...files.values()], proven = new Set(list.filter(f => f.sure).map(f => f.L.id));
    const kept = list.filter(f => f.sure || !proven.has(f.L.id));
    for (const f of kept) {
      const { L } = f; f.best = Array.from({ length: L.n }, () => new Array(L.S).fill(null)); f.seen = new Set(f.copies.map(c => c.i));
      for (const c of f.copies.slice().sort((a, b) => b.sure - a.sure)) for (let s = 0; s < L.S; s++) if (c.good[s] >= 0 && !f.best[c.i][s]) f.best[c.i][s] = c;
      f.left = Array.from({ length: L.S }, (_, s) => f.best.reduce((n, p) => n + (p[s] ? 1 : 0), 0));
      f.low = Math.min(...f.left); f.whole = f.best.map(p => p.every(Boolean)); f.good = f.whole.filter(Boolean).length;
    }
    return { files: kept, unknown, forged: list.length - kept.length };
  }

  const count = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function report(f) {
    const { L } = f, got = [], missing = [], damaged = [];
    for (let i = 0; i < L.n; i++) if (!f.seen.has(i)) missing.push(i + 1); else { got.push(i + 1); if (!f.whole[i]) damaged.push(i + 1); }
    return { id: L.id, need: L.k, lose: L.n - L.k, total: L.n, size: L.len, got, missing, damaged, canMend: f.low >= L.k, short: Math.max(0, L.k - f.low), blocks: f.best.map(p => p.map(c => c ? 1 : 0)) };
  }
  function tooFew(f) {
    const r = report(f), sound = r.got.length - r.damaged.length;
    const say = r.got.length < r.need ? `${count(r.need - r.got.length, 'piece')} short. This file needs any ${r.need} of its ${r.total} pieces, and ${r.got.length} ${r.got.length === 1 ? 'is' : 'are'} here.`
      : `Too much is damaged. ${count(r.got.length, 'piece')} of ${r.total} came, ${sound} in good shape, and one spot is left on only ${f.low}. It takes ${r.need}.`;
    return fail('too-few', say, { short: r.short, report: r });
  }

  function* mending(heap, id, step) {
    const all = yield* sorting(heap, step);
    let list = all.files;
    if (!list.length) throw fail('no-pieces', heap.length ? 'None of these are pieces of a file.' : 'There are no pieces here.');
    if (id) { list = list.filter(f => f.L.id === id); if (!list.length) throw fail('wrong-file', 'These are pieces of another file, not the one you asked for.'); }
    const can = list.filter(f => f.low >= f.L.k);
    if (!can.length) throw tooFew(list.reduce((a, b) => b.low / b.L.k > a.low / a.L.k ? b : a));
    if (new Set(can.map(f => f.L.id)).size > 1) throw fail('two-files', `These pieces make ${can.length} different files. Say which one with { id }.`, { ids: [...new Set(can.map(f => f.L.id))] });
    let wrong; for (const f of can) { try { return yield* mendOne(f, all, step); } catch (e) { if (e.code !== 'forged') throw e; wrong = e; } } throw wrong;
  }

  function* mendOne(f, all, step) {
    const { L } = f, g = grid(L.k, L.n), whole = new Uint8Array(L.k * L.data);
    // Pieces that could not prove they belong are used last, and then every way round until the hash fits.
    const shaky = []; for (let i = 0; i < L.n; i++) if (f.best[i].some(c => c && !c.sure)) shaky.push(i);
    const tries = [[]]; for (const a of shaky) tries.push([a]); for (let a = 0; a < shaky.length; a++) for (let b = a + 1; b < shaky.length; b++) tries.push([shaky[a], shaky[b]]);
    let used, rebuilt;
    for (const skip of tries.slice(0, 200)) {
      const mixers = new Map(); used = new Set(); rebuilt = 0; let ok = true;
      for (let s = 0; s < L.S && ok; s++) {
        const size = Math.min(L.B, L.data - s * L.B), pick = [];
        const has = i => f.best[i][s] && !skip.includes(i), sure = i => f.best[i][s].sure;
        for (let i = 0; i < L.n && pick.length < L.k; i++) if (has(i) && sure(i)) pick.push(i);
        for (let i = 0; i < L.n && pick.length < L.k; i++) if (has(i) && !sure(i)) pick.push(i);
        if (pick.length < L.k) { ok = false; break; }
        pick.sort((a, b) => a - b); const gone = [], here = pick.filter(i => i < L.k);
        for (const i of pick) used.add(i);
        for (const i of here) { const c = f.best[i][s]; whole.set(c.b.subarray(c.good[s], c.good[s] + size), i * L.data + s * L.B); }
        for (let i = 0; i < L.k; i++) if (!here.includes(i)) gone.push(i);
        if (gone.length) {
          const q = pick.join(); if (!mixers.has(q)) { const inv = invert(pick.map(i => g[i])); mixers.set(q, mixer(gone.map(i => inv[i]))); }
          mixers.get(q)(pick.map(i => { const c = f.best[i][s]; return [c.b.subarray(0, c.good[s] + size), c.good[s]]; }), gone.map(i => [whole, i * L.data + s * L.B]), size);
          rebuilt += gone.length * size;
        }
        step(size * L.k); yield;
      }
      if (!ok) continue;
      const file = whole.subarray(0, L.len);
      if (!same(yield* shaSlow(file, step), L.fh)) continue;
      // Nothing proved the id yet: break the result again and see if it earns the same one.
      if (!f.sure && (yield* smashing(file, L.k, L.n, step)).id !== L.id) continue;
      const r = report(f);
      return { file, id: L.id, need: L.k, lose: L.n - L.k, used: [...used].sort((a, b) => a - b).map(i => i + 1), missing: r.missing, damaged: r.damaged, rebuilt, strangers: all.unknown.length + all.forged + all.files.filter(x => x.L.id !== L.id).reduce((n, x) => n + x.copies.length, 0) };
    }
    throw fail('forged', 'Some of these pieces were changed on purpose, and there are not enough honest ones to make up for it.', { report: report(f) });
  }

  // ---------- File name and type travel inside, so they survive too ----------
  const enc = new TextEncoder(), dec = new TextDecoder();
  function wrap(bytes, about) { const m = enc.encode(JSON.stringify(about)), out = new Uint8Array(4 + m.length + bytes.length); six(out, 0, 0); out[2] = m.length >> 8; out[3] = m.length & 255; out.set(m, 4); out.set(bytes, 4 + m.length); return out; }
  function unwrap(all) { const n = all[2] << 8 | all[3]; let about = {}; try { about = JSON.parse(dec.decode(all.subarray(4, 4 + n))); } catch (e) { /* made by another tool */ } return { about, bytes: all.slice(4 + n) }; }

  async function bytesOf(x, what) {
    if (typeof x === 'string') return enc.encode(x);
    if (x instanceof Uint8Array) return x;
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    if (x instanceof ArrayBuffer) return new Uint8Array(x);
    if (x && typeof x.arrayBuffer === 'function') return new Uint8Array(await x.arrayBuffer());
    if (x && x.bytes instanceof Uint8Array) return x.bytes;
    throw fail('bad-input', `${what} can be text, a File, a Blob, an ArrayBuffer or a Uint8Array.`);
  }
  const MARK = 'unbreakable:', AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const BA = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) BA[AB.charCodeAt(i)] = i;
  function toText(b) { let s = [], p = ''; for (let i = 0; i < b.length; i += 3) { const v = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); p += AB[v >> 18] + AB[v >> 12 & 63] + (i + 1 < b.length ? AB[v >> 6 & 63] : '') + (i + 2 < b.length ? AB[v & 63] : ''); if (p.length > 8000) { s.push(p); p = ''; } } return MARK + s.join('') + p; }
  function fromText(t) {
    const out = []; for (const part of t.split(MARK).slice(1)) { const b = []; let v = 0, n = 0; for (let i = 0; i < part.length; i++) { const c = part.charCodeAt(i), x = c < 128 ? BA[c] : -1; if (x < 0) continue; v = v << 6 | x; n += 6; if (n >= 8) { n -= 8; b.push(v >> n & 255); v &= (1 << n) - 1; } } out.push(Uint8Array.from(b)); }
    return out;
  }
  async function heapOf(pieces) {
    if (pieces && pieces.pieces) pieces = pieces.pieces;
    if (typeof pieces === 'string' || pieces instanceof Uint8Array || pieces instanceof ArrayBuffer || (pieces && typeof pieces.arrayBuffer === 'function')) pieces = [pieces];
    if (!pieces || typeof pieces[Symbol.iterator] !== 'function') throw fail('bad-input', 'Give a list of pieces.');
    const heap = []; for (const p of pieces) { if (p == null) continue; if (typeof p === 'string') heap.push(...fromText(p)); else { const b = await bytesOf(p, 'A piece'); if (dec.decode(b.subarray(0, MARK.length)) === MARK) heap.push(...fromText(dec.decode(b))); else heap.push(b); } }
    return heap;
  }

  // ---------- Big jobs go to a worker made from this same function, so the page keeps moving ----------
  const jobs = { smash: (a, step) => smashing(a.file, a.k, a.n, step), mend: (a, step) => mending(a.heap, a.id, step), look: (a, step) => sorting(a.heap, step) };
  const tidy = (kind, out) => kind === 'look' ? { files: out.files.map(report), unknown: out.unknown.length + out.forged } : out;
  function drain(kind, a) { const g = jobs[kind](a, () => {}); let r; do r = g.next(); while (!r.done); return tidy(kind, r.value); }
  async function slices(kind, a, total, tell) {
    let done = 0, t = Date.now(); const g = jobs[kind](a, n => { done += n; });
    for (;;) { const r = g.next(); if (r.done) { if (tell) tell(1); return tidy(kind, r.value); }
      if (Date.now() - t > 12) { if (tell) tell(Math.min(.99, done / total)); await new Promise(f => setTimeout(f)); t = Date.now(); } }
  }
  let blobUrl = null, noWorker = typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL || typeof window === 'undefined';
  function inWorker(kind, a, total, tell) {
    return new Promise((yes, no) => {
      let w; const quit = e => { noWorker = true; if (w) w.terminate(); no(e || new Error('no worker')); };
      try { if (!blobUrl) blobUrl = URL.createObjectURL(new Blob([`(f => f(f)._serve())(${self})`], { type: 'text/javascript' })); w = new Worker(blobUrl); } catch (e) { return quit(e); }
      w.onerror = e => { e.preventDefault(); quit(); };
      w.onmessage = ({ data: m }) => { if (m.part != null) { if (tell) tell(m.part); return; } w.terminate(); if (m.err) { const e = new Error(m.err.message); Object.assign(e, m.err.more); yes({ err: e }); } else { if (tell) tell(1); yes({ out: m.out }); } };
      w.postMessage({ kind, a, total });
    });
  }
  function _serve() {
    onmessage = ({ data: { kind, a, total } }) => {
      let done = 0, told = 0;
      try { const g = jobs[kind](a, n => { done += n; const p = Math.min(.99, done / total); if (p - told > .02) { told = p; postMessage({ part: p }); } }); let r; do r = g.next(); while (!r.done);
        const out = tidy(kind, r.value), hand = out.pieces ? out.pieces.map(p => p.buffer) : out.file ? [out.file.buffer] : []; postMessage({ out }, hand);
      } catch (e) { postMessage({ err: { message: e.message, more: { code: e.code || 'broken', short: e.short, report: e.report, ids: e.ids } } }); }
    };
  }
  async function run(kind, a, size, total, opt) {
    const tell = opt && opt.onProgress;
    if (size < 400000) { const r = drain(kind, a); if (tell) tell(1); return r; }
    if (!noWorker && !(opt && opt.worker === false)) { let r; try { r = await inWorker(kind, a, total, tell); } catch (e) { r = null; } if (r) { if (r.err) throw r.err; return r.out; } }
    return slices(kind, a, total, tell);
  }

  // ---------- The five verbs ----------
  /** Break a file. { pieces: how many, lose: how many may go missing, name, type, onProgress } */
  async function smash(file, opt = {}) {
    const n = opt.pieces === undefined ? 14 : opt.pieces, lose = opt.lose === undefined ? Math.max(0, Math.min(n - 1, Math.floor(n * 3 / 7))) : opt.lose;
    if (!Number.isInteger(n) || n < 1 || n > 255) throw fail('bad-number', 'Choose between 1 and 255 pieces.');
    if (!Number.isInteger(lose) || lose < 0 || lose >= n) throw fail('bad-number', `With ${count(n, 'piece')}, you can choose to lose 0 to ${n - 1}.`);
    const bytes = await bytesOf(file, 'The file'), about = {}, name = opt.name || file.name, type = opt.type || file.type;
    if (typeof file === 'string') about.text = 1; if (name) about.name = String(name).slice(0, 500); if (type) about.type = String(type).slice(0, 200);
    const all = wrap(bytes, about), out = await run('smash', { file: all, k: n - lose, n }, all.length, all.length * (1 + n / (n - lose)), opt);
    out.size = bytes.length; out.stored = out.pieces.reduce((s, p) => s + p.length, 0); return out;
  }
  /** Put a file back together from whatever is left, in any order. { id, onProgress } */
  async function mend(pieces, opt = {}) {
    const heap = await heapOf(pieces), size = heap.reduce((s, p) => s + p.length, 0);
    const r = await run('mend', { heap, id: opt.id }, size, size * 2.2, opt), { about, bytes } = unwrap(r.file); delete r.file;
    const bits = []; if (r.missing.length) bits.push(`${r.missing.length} missing`); if (r.damaged.length) bits.push(`${r.damaged.length} damaged`); if (r.strangers) bits.push(`${r.strangers} not from this file`);
    return Object.assign(r, { bytes, name: about.name || '', type: about.type || (about.text ? 'text/plain' : ''), size: bytes.length, text: () => dec.decode(bytes), blob: () => new Blob([bytes], { type: about.type || (about.text ? 'text/plain;charset=utf-8' : 'application/octet-stream') }),
      say: 'Whole again, every byte checked.' + (bits.length ? ' ' + bits.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : '') });
  }
  /** What have I got? One entry for each file these pieces belong to. */
  async function look(pieces, opt) { const heap = await heapOf(pieces), size = heap.reduce((s, p) => s + p.length, 0); return run('look', { heap }, size, size, opt); }
  /** Make the lost and damaged pieces again, exactly as they were. `made` has their numbers. */
  async function refill(pieces, opt = {}) {
    const heap = await heapOf(pieces), size = heap.reduce((s, p) => s + p.length, 0);
    const r = await run('mend', { heap, id: opt.id }, size, size * 2.2, opt), n = r.need + r.lose;
    const out = await run('smash', { file: r.file, k: r.need, n }, r.file.length, r.file.length * (1 + n / r.need), opt);
    out.made = r.missing.concat(r.damaged).sort((a, b) => a - b); out.stored = out.pieces.reduce((s, p) => s + p.length, 0); return out;
  }
  /** A piece as plain letters, for a message or a sheet of paper. mend() reads it back. */
  function text(piece) { if (!(piece instanceof Uint8Array)) throw fail('bad-input', 'Give one piece.'); return toText(piece); }

  return { version: VERSION, smash, mend, look, refill, text, _serve, _parts: { sha, hex, mul, grid, invert, labels, sizes, blockTag } };
});
