import { ATTACKS } from './attacks.mjs'; import { squares } from './ui.js';
const U = window.Unbreakable, $ = id => document.getElementById(id), cards = new Map(); let env = null, running = false;
for (const a of ATTACKS) {
  const li = document.createElement('li'); if (a.expect === 'through') li.className = 'through';
  li.innerHTML = '<div class="shot"><canvas role="img"></canvas><span class="mark"></span></div><h3></h3><p class="saw" aria-live="polite"></p>' + (a.instead ? '<p class="instead"></p>' : '') + '<button class="plain" disabled>Run this one</button>';
  li.querySelector('h3').textContent = a.name; if (a.instead) li.querySelector('.instead').textContent = a.instead; const c = { li, view: null }; cards.set(a.id, c);
  li.querySelector('button').onclick = async () => { if (running) return; lock(true); await one(a); lock(false); }; $(a.expect).append(li); new ResizeObserver(() => draw(c)).observe(li.querySelector('canvas'));
}
function draw(c) { squares(c.li.querySelector('canvas'), c.view || { blocks: Array.from({ length: 14 }, () => Array(24).fill(1)), need: 8 }); }
/** What is really left, as the file itself reports it. */
async function view(heap) {
  const all = { blocks: Array.from({ length: 14 }, () => Array(24).fill(0)), need: 8, gone: Array(14).fill(true) }; if (!heap || !heap.length) return all;
  const f = (await U.look(heap)).files.filter(x => x.total === 14).sort((a, b) => b.got.length - a.got.length)[0]; if (!f) return all;
  const S = f.blocks[0].length, step = Math.max(1, S / 64); return { need: f.need, gone: f.blocks.map((_, i) => !f.got.includes(i + 1)), blocks: f.blocks.map(b => Array.from({ length: Math.min(S, 64) }, (_, s) => b.slice(Math.floor(s * step), Math.max(Math.floor(s * step) + 1, Math.floor((s + 1) * step))).every(Boolean) ? 1 : 0)) };
}
const lock = v => { running = v; $('all').disabled = v; for (const b of document.querySelectorAll('.list button')) b.disabled = v; };
async function one(a) {
  const c = cards.get(a.id), li = c.li, saw = li.querySelector('.saw'), mark = li.querySelector('.mark'); li.classList.remove('done', 'wrong'); saw.textContent = 'Running';
  let ok = false, r = null; try { r = await a.run(U, env, async (n, last) => { saw.textContent = n.toLocaleString('en') + ' ways so far'; if (last) { c.view = await view(last.heap); draw(c); } }); ok = r.whole === (a.expect === 'holds'); c.view = await view(r.heap); draw(c); saw.textContent = r.say; } catch (e) { saw.textContent = 'The test itself broke: ' + e.message; }
  mark.textContent = !ok ? 'Not what we said' : a.expect === 'holds' ? 'Whole' : a.mark; li.classList.add('done'); li.classList.toggle('wrong', !ok); return ok;
}
$('all').onclick = async () => {
  if (running) return; lock(true); let n = 0, right = 0; for (const x of cards.values()) x.li.classList.remove('done');
  for (const a of ATTACKS) { $('status').textContent = `${++n} of ${ATTACKS.length}: ${a.name}`; if (await one(a)) right++; await new Promise(f => setTimeout(f, 60)); }
  $('status').textContent = right === ATTACKS.length ? 'All 18 went as we said. It survived 11, and seven killed it.' : `${ATTACKS.length - right} did not go as we said. Please tell us which browser you use.`; lock(false);
};
(async () => { try { const get = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()); const file = await get('plates/iznik.webp'); env = { file, other: await get('plates/rider.webp'), small: file.slice(0, 4000) }; lock(false); } catch (e) { $('status').textContent = 'The test pictures did not load. Check your connection and reload.'; } })();
fetch('results.json').then(r => r.json()).then(r => {
  const f = x => x.toLocaleString('en'); $('nums').innerHTML = [[f(r.ways.ways), 'ways to lose pieces, every one worked out. None failed.'], [f(r.harm.files), `files with random damage. All ${f(r.harm.could)} that could be mended were. It refused the rest, and never gave back a wrong byte.`], [f(r.forged.fakes), 'forged pieces slipped in. None got into a file.'], [`${f(r.go.same)} of ${f(r.go.sets)}`, 'sets of pieces match the ones made by a well-known Go library, byte for byte.']].map(([a, b]) => `<div><b>${a}</b><p>${b}</p></div>`).join('');
  $('ran').textContent = `Run on ${r.date} with ${r.command}. On that server, 100 MB took ${r.speed.smash100} seconds to break and ${r.speed.mend100} to mend. Not tried yet: real phones, Safari and Firefox.`;
}).catch(() => { $('ran').textContent = 'The saved results did not load.'; });
