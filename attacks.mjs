// Every attack on the test page, shared with test/run.mjs so that a wrong claim fails there too.
// expect: 'holds' means the file must come back byte for byte. 'through' means the attack must work.
const rnd = n => Math.floor(Math.random() * n);
const junk = n => Uint8Array.from({ length: n }, () => rnd(256));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const pause = () => new Promise(f => setTimeout(f));
/** Where block s of a piece starts, and how long it is. */
function place(U, piece, s) { const L = U._parts.labels(piece)[0]; return [L.hs + L.S * 8 + s * L.B, Math.min(L.B, L.data - s * L.B), L]; }
function scratch(U, piece, s) { const [o, n] = place(U, piece, s); piece.set(junk(Math.min(n, 40)), o + rnd(Math.max(1, n - 40))); }
export function* choose(n, k, from = 0, got = []) { if (got.length === k) { yield got; return; } for (let i = from; i <= n - (k - got.length); i++) yield* choose(n, k, i + 1, got.concat(i)); }

/** Try to mend, and say what really came out. */
async function tryMend(U, heap, file, opt) {
  try { const r = await U.mend(heap, opt); return { heap, whole: same(r.bytes, file), wrong: !same(r.bytes, file), say: r.say, r }; }
  catch (e) { return { heap, whole: false, wrong: false, say: e.message, code: e.code }; }
}
const all = async (U, file, opt) => (await U.smash(file, { pieces: 14, lose: 6, ...opt })).pieces;

export const ATTACKS = [
  { id: 'six', expect: 'holds', name: 'Throw away six pieces, in every possible way.', async run(U, { small }, tick) {
    const p = await all(U, small); let n = 0, bad = 0, last;
    for (const gone of choose(14, 6)) { const heap = p.filter((_, i) => !gone.includes(i)); last = await tryMend(U, heap, small); if (!last.whole) bad++; if (++n % 60 === 0) { if (tick) tick(n, last); await pause(); } }
    return { ...last, whole: !bad, say: `${n.toLocaleString('en')} ways tried, ${bad} failed.` };
  } },
  { id: 'scratch', expect: 'holds', name: 'Scratch every single piece.', async run(U, { file }) {
    const p = await all(U, file), S = place(U, p[0], 0)[2].S, hits = new Array(S).fill(0);
    for (const x of p) for (let t = 0; t < Math.floor(S * .3); t++) { const s = rnd(S); if (hits[s] < 6) { hits[s]++; scratch(U, x, s); } }
    return tryMend(U, p, file);
  } },
  { id: 'saw', expect: 'holds', name: 'Saw the front off six, and the back off six more.', async run(U, { file }) {
    const p = await all(U, file);
    return tryMend(U, p.map((x, i) => i < 6 ? x.slice(x.length * .45 | 0) : i < 12 ? x.slice(0, x.length * .55 | 0) : x), file);
  } },
  { id: 'labels', expect: 'holds', name: 'Rip the labels off thirteen pieces and mix them up.', async run(U, { file }) {
    const p = await all(U, file), hs = place(U, p[0], 0)[2].hs;
    for (const x of p.slice(0, 13)) { x.set(junk(hs), 0); x.set(junk(hs), x.length - hs); }
    return tryMend(U, shuffle(p), file);
  } },
  { id: 'wedge', expect: 'holds', name: 'Push rubbish into the middle of every piece.', async run(U, { file }) {
    const p = await all(U, file), S = place(U, p[0], 0)[2].S, step = Math.max(1, Math.floor(S / 15));
    return tryMend(U, p.map((x, i) => { const [o, n] = place(U, x, (i + 1) * step % S), at = o + rnd(n); return join(x.slice(0, at), junk(1 + rnd(900)), x.slice(at)); }), file);
  } },
  { id: 'lump', expect: 'holds', name: 'Glue eight pieces into one lump, with rubbish in between.', async run(U, { file }) {
    const p = shuffle(await all(U, file)).slice(0, 8); return tryMend(U, [join(junk(777), ...p.flatMap(x => [x, junk(rnd(500))]))], file);
  } },
  { id: 'mixed', expect: 'holds', name: 'Hide them among pieces of other files.', async run(U, { file, other }) {
    const p = shuffle(await all(U, file)).slice(0, 8), q = shuffle(await all(U, other)).slice(0, 7), z = shuffle(await all(U, 'Dentist, Tuesday, 4 pm')).slice(0, 5);
    return tryMend(U, shuffle([...p, ...q, ...z, junk(5000)]), file);
  } },
  { id: 'forge', expect: 'holds', name: 'Slip in six perfect forgeries, with every code worked out again.', async run(U, { file }) {
    const p = shuffle(await all(U, file)), evil = file.slice(); evil.set(junk(evil.length >> 1), evil.length >> 2);
    const f = await all(U, evil), { sha, labels } = U._parts;
    const fakes = p.slice(8).map(x => { const L = labels(x)[0], y = f[L.i].slice(), real = x.slice(0, L.hs - 8); y.set(real, 0); y.set(real, y.length - L.hs); y[y.length - L.hs + 10] = 1;
      y.set(sha(y.subarray(0, L.hs - 8), null, 8), L.hs - 8); y.set(sha(y.subarray(y.length - L.hs, y.length - 8), null, 8), y.length - 8); return y; });
    return tryMend(U, shuffle([...p.slice(0, 8), ...fakes]), file);
  } },
  { id: 'twice', expect: 'holds', name: 'Leave eight pieces, each as two ruined copies.', async run(U, { file }) {
    const p = shuffle(await all(U, file)).slice(0, 8), S = place(U, p[0], 0)[2].S;
    return tryMend(U, shuffle(p.flatMap(x => { const a = x.slice(), b = x.slice(); for (let s = 0; s < S; s++) scratch(U, Math.random() < .5 ? a : b, s); return [a, b]; })), file);
  } },
  { id: 'letter', expect: 'holds', name: 'Send eight pieces as a chat message, quoted and wrapped.', async run(U, { small }) {
    const p = shuffle(await all(U, small)).slice(0, 8), msg = p.map(x => U.text(x).replace(/.{60}/g, '$&\n> ')).join('\n\n> ');
    return { ...await tryMend(U, [msg], small), heap: p };
  } },
  { id: 'tiny', expect: 'holds', name: 'Break one letter into fourteen pieces. Then break nothing.', async run(U) {
    const a = shuffle(await all(U, 'A')).slice(0, 8), one = await tryMend(U, a, Uint8Array.of(65)), none = await tryMend(U, shuffle(await all(U, '')).slice(0, 8), new Uint8Array(0));
    return { ...one, whole: one.whole && none.whole };
  } },

  { id: 'seven', expect: 'through', mark: 'Lost', name: 'Throw away seven.', instead: 'Choose how many you can lose before you break it. More safety takes more space.', async run(U, { file }) {
    return tryMend(U, shuffle(await all(U, file)).slice(0, 7), file);
  } },
  { id: 'line', expect: 'through', mark: 'Lost', name: 'Scratch the same spot on seven pieces.', instead: 'Check now and then with look(), and make bad pieces again with refill().', async run(U, { file }) {
    const p = await all(U, file), S = place(U, p[0], 0)[2].S, s = rnd(S); for (const x of shuffle(p).slice(0, 7)) scratch(U, x, s); return tryMend(U, p, file);
  } },
  { id: 'fire', expect: 'through', mark: 'Lost', name: 'Burn the one folder that holds all fourteen.', instead: 'Put the pieces in different places. That is the whole trick.', async run(U, { file }) {
    await all(U, file); return tryMend(U, [], file);
  } },
  { id: 'peek', expect: 'through', mark: 'Read', name: 'Read one stolen piece.', instead: 'Lock the file with a password first, then break it.', async run(U) {
    const note = 'Nani’s safe is behind the calendar. The code is 4417. Please don’t tell Raghu, he tells everyone. '.repeat(8), p = (await U.smash(note, { pieces: 14, lose: 6 })).pieces;
    const seen = new TextDecoder().decode(p[0]).replace(/[^\x20-\x7e’]+/g, ' '), i = seen.indexOf('Nani'), got = i >= 0 && seen.includes('4417');
    return { heap: [p[0]], whole: !got, wrong: false, say: got ? `Piece 1 says: “${seen.slice(i, i + 53)}”` : 'Nothing readable.' };
  } },
  { id: 'swap', expect: 'through', mark: 'Fooled', name: 'Swap the whole set for another file’s.', instead: 'Keep the file’s id and ask for it: mend(pieces, { id }). Then this fails.', async run(U, { file, other }) {
    const real = await U.smash(file), fake = await U.smash(other), r = await tryMend(U, fake.pieces, file), pinned = await tryMend(U, fake.pieces, file, { id: real.id });
    return { ...r, whole: !(r.wrong && pinned.code === 'wrong-file'), say: r.wrong ? 'It mends perfectly, into the wrong file.' : r.say };
  } },
  { id: 'half', expect: 'through', mark: 'Lost', name: 'Cut the power halfway through saving a new version.', instead: 'Save the new set completely before you delete the old one.', async run(U, { file }) {
    const now = file.slice(); now[now.length >> 1] ^= 1; const a = await all(U, file), b = await all(U, now); return tryMend(U, b.map((x, i) => i < 7 ? x : a[i]), file);
  } },
  { id: 'before', expect: 'through', mark: 'Spoiled', name: 'Damage the file before it is broken.', instead: 'Open the file once before you break it.', async run(U, { file }) {
    const ill = file.slice(); ill.set(junk(200), ill.length >> 1); const r = await tryMend(U, await all(U, ill), file);
    return { ...r, say: r.wrong ? 'The damage comes back too, perfectly kept.' : r.say };
  } },
];
