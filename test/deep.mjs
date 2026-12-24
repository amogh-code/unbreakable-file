// node test/deep.mjs: the long runs, side by side, about a minute. Writes results.json. The Go part needs Go.
import U from '../unbreakable.js'; import crypto from 'node:crypto'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { choose } from '../attacks.mjs';
const me = fileURLToPath(import.meta.url), here = new URL('.', import.meta.url), part = process.argv[2], R = n => Math.floor(Math.random() * n), bytes = n => new Uint8Array(crypto.randomBytes(n)), { grid, invert, mul, labels, sha } = U._parts;
const eq = (a, b) => a.length === b.length && !Buffer.compare(a, b), shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const parts = {
  /** Every way to keep just enough pieces, for every size up to 14, and for 20 pieces of which 10 are needed. */
  ways() {
    let ways = 0, bad = 0; const one = (k, n) => { const g = grid(k, n), f = bytes(k), all = g.map(r => r.reduce((v, c, i) => v ^ mul(c, f[i]), 0)); for (const p of choose(n, k)) { ways++; try { const m = invert(p.map(i => g[i])); for (let r = 0; r < k; r++) if (m[r].reduce((v, c, i) => v ^ mul(c, all[p[i]]), 0) !== f[r]) { bad++; break; } } catch (e) { bad++; } } };
    for (let n = 1; n <= 14; n++) for (let k = 1; k <= n; k++) one(k, n); one(10, 20); return { ways, bad };
  },
  /** Random files, random settings, random harm. If a sum by hand says it can be mended, it must be. It must never hand back wrong bytes. */
  async harm() {
    const end = Date.now() + 40000; let files = 0, could = 0, mended = 0, refused = 0, wrong = 0, missed = 0;
    while (Date.now() < end) {
      const n = 1 + R(R(5) ? 20 : 80), lose = R(n), f = bytes(R(4) ? R(3000) : R(60000)), s = await U.smash(f, { pieces: n, lose }), L = labels(s.pieces[0])[0], off = L.hs + L.S * 8, dead = s.pieces.map(() => new Uint8Array(L.S));
      const p = s.pieces.map((x, i) => { if (Math.random() < lose / n * .55) { dead[i].fill(1); return null; } return x; }), hits = R(L.S * n * .16 + 2);
      for (let h = 0; h < hits; h++) { const i = R(n), q = R(L.S); if (!p[i]) continue; const o = off + q * L.B, z = Math.min(L.B, L.data - q * L.B); p[i][o + R(z)] ^= 1 + R(255); if (!dead[i][q]) dead[i][q] = 2; else { const c = p[i].subarray(o, o + z); c[0] ^= 1 + R(255); } }
      const can = Array.from({ length: L.S }, (_, q) => dead.filter(d => !d[q]).length).every(k => k >= L.k); files++; if (can) could++;
      try { const r = await U.mend(shuffle(p.filter(Boolean))); if (eq(r.bytes, f)) mended++; else wrong++; } catch (e) { if (can) missed++; else refused++; }
    } return { files, could, mended, refused, wrong, missed };
  },
  /** Forged pieces with the real id and every code worked out again, next to just enough honest ones. */
  async forged() {
    const end = Date.now() + 40000; let sets = 0, wrong = 0, missed = 0, fakes = 0;
    while (Date.now() < end) {
      const n = 3 + R(12), lose = 1 + R(n - 1), f = bytes(1 + R(9000)), evil = f.slice(); for (let i = 0; i < 1 + R(40); i++) evil[R(evil.length)] ^= 1 + R(255); if (eq(evil, f)) continue;
      const a = (await U.smash(f, { pieces: n, lose })).pieces, b = (await U.smash(evil, { pieces: n, lose })).pieces, order = shuffle(a.map((_, i) => i));
      const heap = order.map((i, q) => { if (q < n - lose) return a[i]; fakes++; const L = labels(a[i])[0], y = b[i].slice(), e = y.length - L.hs; y.set(a[i].subarray(0, L.hs), 0); y.set(a[i].subarray(a[i].length - L.hs), e); if (R(2)) y.set(y.subarray(L.hs, L.hs + L.S * 8), y.length - L.hs - L.S * 8); return y; });
      sets++; try { const r = await U.mend(shuffle(heap), { id: undefined }); if (!eq(r.bytes, f)) wrong++; } catch (e) { missed++; }
    } return { sets, fakes, wrong, missed };
  },
  /** The same pieces from Go's library, and our pieces rebuilt by it. */
  async go() {
    const chunks = []; for (let t = 0; t < 1000; t++) { const n = 2 + R(t % 20 ? 28 : 200), k = 1 + R(n - 1), s = await U.smash(bytes(R(20000)), { pieces: n, lose: n - k }), L = labels(s.pieces[0])[0], o = L.hs + L.S * 8; chunks.push(Buffer.from(Uint32Array.of(k, n, L.data).buffer), ...s.pieces.map(p => p.subarray(o, o + L.data))); }
    return new Promise((f, no) => { const g = spawn('go', ['run', '.'], { cwd: fileURLToPath(new URL('go/', here)), stdio: ['pipe', 'pipe', 'inherit'] }); let out = ''; g.stdout.on('data', d => { out += d; }); g.on('close', () => { try { f(JSON.parse(out)); } catch (e) { no(e); } }); g.stdin.end(Buffer.concat(chunks)); });
  },
  async speed() {
    const o = {}; for (const mb of [10, 100]) { const f = bytes(mb * 1e6); let t = performance.now(); const s = await U.smash(f, { worker: false }); o['smash' + mb] = +((performance.now() - t) / 1000).toFixed(2); t = performance.now(); const m = await U.mend(s.pieces.slice(6), { worker: false }); o['mend' + mb] = +((performance.now() - t) / 1000).toFixed(2); if (!eq(m.bytes, f)) throw new Error('speed run came back wrong'); o.space = +(s.stored / s.size).toFixed(3); } return o;
  },
};
if (part) console.log(JSON.stringify(await parts[part]()));
else {
  const run = p => new Promise((f, no) => { const c = spawn(process.execPath, [me, p], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; c.stdout.on('data', d => { o += d; }); c.on('close', () => { try { f([p, JSON.parse(o)]); } catch (e) { no(new Error(p + ' failed')); } }); });
  const speed = await run('speed'), rest = await Promise.all(['ways', 'harm', 'forged', 'go'].map(run)), out = { date: new Date().toISOString().slice(0, 10), command: 'node test/deep.mjs', version: U.version, ...Object.fromEntries([speed, ...rest]) };
  console.log(out); const bad = out.ways.bad + out.harm.wrong + out.harm.missed + out.forged.wrong + out.forged.missed + (out.go.sets - out.go.same) + (out.go.sets - out.go.rebuilt); console.log(bad ? 'BAD ' + bad : 'All good.');
  if (!bad) fs.writeFileSync(new URL('../results.json', here), JSON.stringify(out, null, 1) + '\n'); process.exit(bad ? 1 : 0);
}
