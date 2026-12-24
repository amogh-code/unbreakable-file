// node test/run.mjs: the attacks from the test page, the hash against Node's own, and everyday use.
import fs from 'node:fs'; import crypto from 'node:crypto'; import U from '../unbreakable.js'; import { ATTACKS } from '../attacks.mjs';
let bad = 0; const is = (what, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, more); };
const pics = fs.readdirSync(new URL('../plates/', import.meta.url)).filter(f => f.endsWith('.webp')).sort();
const read = f => new Uint8Array(fs.readFileSync(new URL('../plates/' + f, import.meta.url)));
const file = pics[0] ? read(pics[0]) : new Uint8Array(crypto.randomBytes(90000)), other = pics[1] ? read(pics[1]) : new Uint8Array(crypto.randomBytes(70000)), small = file.slice(0, 4000);
const err = async f => { try { await f(); return null; } catch (e) { return e.code; } };
for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100001]) { const b = new Uint8Array(crypto.randomBytes(n)); if (U._parts.hex(U._parts.sha(b)) !== crypto.createHash('sha256').update(b).digest('hex')) is('SHA-256 of ' + n, false); }
is('SHA-256 agrees with Node', !bad);
for (const a of ATTACKS) { const r = await a.run(U, { file, other, small }); is(a.expect.padEnd(7) + ' ' + a.name, r.whole === (a.expect === 'holds'), r.say); }
const s = await U.smash('chai', { pieces: 5, lose: 3, name: 'list.txt', type: 'text/plain' });
let m = await U.mend(s.pieces.slice(3)); is('name, type and text come back', m.name === 'list.txt' && m.type === 'text/plain' && m.text() === 'chai' && m.size === 4);
is('same file, same pieces', (await U.smash('chai', { pieces: 5, lose: 3, name: 'list.txt', type: 'text/plain' })).id === s.id);
const f = await U.refill(s.pieces.slice(2, 4)); is('refill makes the same pieces', f.made.join() === '1,2,5' && f.pieces.every((p, i) => !Buffer.compare(p, s.pieces[i])));
const l = await U.look([...s.pieces.slice(0, 1), 'hello', new Uint8Array(9)]); is('look', l.files.length === 1 && l.files[0].got.join() === '1' && l.files[0].short === 1 && l.unknown === 1, JSON.stringify(l.files[0]).slice(0, 90));
is('one piece, 255 pieces, lose none', (await U.mend((await U.smash('x', { pieces: 1, lose: 0 })).pieces)).text() === 'x' && (await U.mend((await U.smash(small, { pieces: 255, lose: 254 })).pieces.slice(200, 201))).size === 4000 && (await U.mend((await U.smash(small, { pieces: 9, lose: 0 })).pieces)).size === 4000);
is('File and Blob', (await U.mend((await U.smash(new File(['hi'], 'a.txt', { type: 'text/plain' }))).pieces.map(p => new Blob([p])))).name === 'a.txt');
is('errors have codes', await err(() => U.mend([])) === 'no-pieces' && await err(() => U.mend(null)) === 'bad-input' && await err(() => U.smash({})) === 'bad-input' && await err(() => U.smash('a', { pieces: 300 })) === 'bad-number' && await err(() => U.smash('a', { pieces: 3, lose: 3 })) === 'bad-number' && await err(async () => U.mend([...(await U.smash('a')).pieces, ...(await U.smash('b')).pieces])) === 'two-files');
const big = new Uint8Array(3e6).map((_, i) => i * i >> 7), bs = await U.smash(big, { onProgress() {} }); is('long files go in slices', !Buffer.compare((await U.mend(bs.pieces.slice(6))).bytes, big));
console.log(bad ? bad + ' BAD' : 'All good.'); process.exit(bad ? 1 : 0);
