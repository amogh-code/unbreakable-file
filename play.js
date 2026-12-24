import { Floor, load, picture } from './plate.js'; import { PLATES, ROUND } from './plates.js'; import { squares, space, save, zip, sound } from './ui.js';
const U = window.Unbreakable, $ = id => document.getElementById(id), small = matchMedia('(max-width:900px)');
let tab = 'smash', now = null, set = null, bits = null, health = null, n = 14, lose = 6, mended = null, busy = false, steps = [null, null], turn = 0;
const floor = new Floor($('floor'), {
  spot: (w, h) => small.matches ? { x: w / 2, y: h / 2, r: Math.min(w * .42, h * .44) } : { x: (w - 18) / 2, y: h * .51, r: Math.min((w - 18) * .4, h * .38) },
  block: (w, h) => small.matches ? [] : [[0, 0, w, 62, 't'], [0, h - 84, Math.min(320, w * .4), 84, 'b'], [w - 18, 0, 40, h, 'r']],
  on: { smash: () => { sound.smash(); changed(); }, change: changed, clink: (v, r) => sound.clink(v * .6, r), ink, pick: () => tell(), turn: j => tell(j), tap: () => tab === 'yours' && !set && $('mine').click() },
});
window.__floor = floor; window.__play = { get bits() { return bits; }, get health() { return health; } };   // for test/pages.mjs
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], w = k => words[k] || String(k), W = k => w(k).replace(/^./, c => c.toUpperCase()), s = (k, x) => `${w(k)} ${x}${k === 1 ? '' : 's'}`;
function say(h, p, a, go, b, also) { if ($('big').textContent !== h) $('big').textContent = h; $('sub').textContent = p; const put = (el, t) => { el.hidden = !t; el.disabled = false; if (t) el.textContent = t; }; put($('do'), a); put($('also'), b); steps = [go, also]; $('do').parentElement.hidden = !a && !b; }
$('do').onclick = () => !busy && steps[0] && steps[0](); $('also').onclick = () => !busy && steps[1] && steps[1]();
const hitSomewhere = () => { floor.smash(Math.random() * .7 - .35, Math.random() * .7 - .35); if (small.matches) scrollTo({ top: 0, behavior: 'smooth' }); };

// ---------- the file on the plate ----------
function dish(name, size, bare) {                             // a plain plate with the file's name painted on it
  const c = document.createElement('canvas'); c.width = c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#eef1ec'; g.fillRect(0, 0, 900, 900); g.strokeStyle = g.fillStyle = '#2c4c9c'; for (const [r, l] of [[415, 16], [392, 4], [292, 5]]) { g.lineWidth = l; g.beginPath(); g.arc(450, 450, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 36; i++) { g.save(); g.translate(450, 450); g.rotate(i * Math.PI / 18); g.translate(0, -342); g.beginPath(); g.ellipse(0, 0, 9, 27, i % 2 ? .5 : -.5, 0, 7); g.fillStyle = i % 2 ? '#2c4c9c' : '#22766d'; g.fill(); g.restore(); }
  g.fillStyle = '#2c4c9c'; g.textAlign = 'center'; if (bare) { g.font = '110px Modak'; g.fillText(name, 450, 485); return c; } let f = 120; const dot = name.lastIndexOf('.'), a = dot > 0 ? name.slice(0, dot) : name, b = dot > 0 ? name.slice(dot) : ''; const cut = a.length > 22 ? a.slice(0, 20) + '…' : a; do g.font = `${f -= 4}px Modak, sans-serif`; while (g.measureText(cut).width > 500 && f > 24); g.fillText(cut, 450, 455); g.font = '58px Modak, sans-serif'; g.fillText(b.slice(0, 12), 450, 530); g.font = '600 36px Anek, sans-serif'; g.fillText(space(size), 450, 590); return c;
}
async function faceOf(blob, name) { if (/^image\/(?!svg)/.test(blob.type)) try { const i = await picture(blob); if (i.width) return i; } catch (e) { /* not a picture after all */ } return dish(name, blob.size); }
async function lay(x) {
  const me = ++turn; now = x; busy = true; mended = null; say(tab === 'yours' ? 'Breaking it.' : 'One moment.', x.blob.size > 4e6 ? 'Working out the pieces.' : '');
  try {
    const face = x.face || (x.face = await faceOf(x.blob, x.name)), made = await U.smash(x.blob, { pieces: n, lose, name: x.name, type: x.blob.type, onProgress: p => { if (me === turn && x.blob.size > 4e6) $('sub').textContent = `Working out the pieces: ${Math.round(p * 100)}%.`; } });
    if (me !== turn) return; set = made; bits = set.pieces.map(p => p); await document.fonts.load('20px Modak'); if (me !== turn) return;
    floor.n = n; floor.need = set.need; floor.bytes = set.pieces; floor.lay(face, x.rim || ROUND); fresh(); busy = false; ready();
  } catch (e) { if (me === turn) { busy = false; say('That didn’t work.', e.message || 'The file could not be read.', 'Try again', () => lay(x)); } }
}
function fresh() { const L = U._parts.labels(set.pieces[0])[0]; health = { L, dead: set.pieces.map(() => new Uint8Array(L.S)), off: L.hs + L.S * 8 }; }
/** A stretch of a piece, from a to b along its width, is scribbled over: its bytes are really ruined. */
function ink(j, a, b) {
  const { L, off, dead } = health; if (bits[j] === set.pieces[j]) bits[j] = set.pieces[j].slice(); const from = Math.max(0, Math.floor(a * L.data)), to = Math.min(L.data, Math.max(from + 1, Math.ceil(b * L.data))); if (from >= L.data || to <= 0) return;
  for (let i = from; i < to; i++) bits[j][off + i] = set.pieces[j][off + i] ^ (1 + Math.floor(Math.random() * 255)); for (let q = Math.floor(from / L.B); q <= Math.floor((to - 1) / L.B); q++) dead[j][q] = 1; paint();
}
const gone = () => floor.shards.length ? floor.shards.map(x => x.gone || x.away) : set.pieces.map(() => false);
function weakest() { const g = gone(), { L, dead } = health; let low = 1e9, dry = 0, ruined = 0; for (let q = 0; q < L.S; q++) { let k = 0; for (let i = 0; i < dead.length; i++) if (!g[i] && !dead[i][q]) k++; if (k < low) low = k; if (k < L.k) dry++; ruined += dead.length - k; } return { low, dry, ruined: ruined / (L.S * dead.length) }; }
let due = 0; function paint() { if (!due) due = requestAnimationFrame(() => { due = 0; if (!set || $('inside').hidden) return; squares($('grid'), { blocks: health.dead.map(d => Array.from(d, x => 1 - x)), need: set.need, gone: gone(), pick: floor.pick }); tell(); }); }
new ResizeObserver(() => paint()).observe($('grid'));
const pc = x => (x * 100 < 10 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%';
function tell(j) {
  if (!set) return; const m = weakest(); $('ruined').textContent = pc(m.ruined); const p = floor.pick >= 0 ? floor.pick : j;
  if (p >= 0 && p !== undefined) { $('weak').textContent = p < set.need ? `Piece ${p + 1} is a plain slice of the file.` : `Piece ${p + 1} is a mix of all ${set.need} slices.`; return; }
  $('weak').innerHTML = m.low < set.need ? `<i class="key" style="background:#ebb84f"></i>A yellow row has fewer than ${set.need} good squares. It can’t be mended.` : `One column is one piece. Every row needs ${set.need} good squares. The worst has ${m.low}.`;
}

// ---------- what to do next ----------
function ready() {
  show(); const p = now.say || '', price = (n / (n - lose)).toFixed(2).replace(/\.?0+$/, '');
  if (tab === 'smash') say('Smash the plate.', `${p ? p + '. ' : ''}Any ${w(n - lose)} of ${n} pieces will mend it, for ${price} times the space.`, 'Smash it', hitSomewhere);
  else if (tab === 'beat') say('Smash it first.', 'Then ruin the pieces with a black marker. Every mark destroys real bytes.', 'Smash it', hitSomewhere);
  else say(`${n} pieces, ready.`, `Any ${w(n - lose)} of them make ${now.name} again. Keep them in different places.`, 'Save them all', saveAll, 'Practise', hitSomewhere);
}
function changed() {
  if (!set || busy || floor.state !== 'broken') return paint(); show(); paint(); const left = floor.left(), out = n - left, spare = lose - out;
  if (tab === 'beat') { const m = weakest(); return say('Now kill it.', m.ruined === 0 ? 'Scribble on the pieces. Ruin as little as you can, but stop it from mending.' : `${pc(m.ruined)} is ruined. Enough?`, 'Try to mend it', mend, m.ruined ? 'Clean them' : '', clean); }
  if (spare > 0 && out === 0) say(`Now lose ${w(lose)}.`, 'Flick pieces off the floor, or tap one to see its back.', `Sweep ${w(lose)} away`, sweep, 'Mend it', mend);
  else if (spare > 0) say(`${W(left)} left.`, `You can lose ${s(spare, 'more piece')}.`, 'Mend it', mend, `Sweep ${w(spare)} away`, sweep);
  else if (spare === 0) say('Mend it.', out ? `${W(out)} gone. ${W(left)} left, exactly enough.` : 'You chose to lose none. Flick one away and see.', 'Mend it', mend, left ? 'Lose one more' : '', () => floor.sweep(1));
  else say(left ? `${W(left)} left.` : 'All gone.', `It needs ${w(set.need)}. Try it anyway.`, 'Mend it', mend, 'Bring one back', back);
}
const sweep = () => floor.sweep(lose - (n - floor.left())), back = () => { floor.unmend(); floor.back1(floor.shards.findIndex(x => x.gone)); };
function clean() { bits = set.pieces.slice(); fresh(); for (const x of floor.shards) x.marks = []; floor.cut(); floor.unmend(); floor.wake(); changed(); }
async function mend() {
  busy = true; const m = weakest(), g = gone(), here = bits.filter((_, i) => !g[i]); let r = null, why; try { r = await U.mend(here); } catch (e) { why = e; }
  if (small.matches) scrollTo({ top: 0, behavior: 'smooth' });
  const face = r && (r.name === now.name ? await faceOf(r.blob(), r.name) : null); say('Hold on.', 'The pieces are finding their places.'); $('do').parentElement.hidden = false; $('do').hidden = false; $('do').disabled = true; $('do').textContent = 'Mending';
  await floor.mend(face); busy = false; $('do').disabled = false; mended = r;
  if (tab === 'beat') {
    if (r) say('Still alive.', m.ruined ? `You ruined ${pc(m.ruined)}, and it lost nothing. Look for the thinnest row.` : 'You didn’t ruin anything.', 'Try again', again);
    else { const old = +(read() || 2), best = Math.min(old, m.ruined); keep(best); $('best').textContent = pc(best); const least = (lose + 1) / (n * health.L.S); say('You killed it.', m.ruined < least * 4 ? `With only ${pc(m.ruined)}. The least possible is ${pc(least)}.` : `It took ${pc(m.ruined)}. ${pc(least)} is enough, if you hit the same row on ${w(lose + 1)} pieces.`, 'Clean them', clean, 'New plate', again); }
  } else if (r) { paint(); say('Whole again.', `From ${s(here.length, 'piece')}, with every byte checked.`, 'Smash it again', hitSomewhere, tab === 'yours' ? 'Save the file' : '', () => save(mended.blob(), mended.name)); for (let i = 0; i < 3; i++) setTimeout(() => sound.clink(.8, 40 + i * 30), i * 90); }
  else say(why.short === 1 ? 'One short.' : `${W(why.short || 0)} short.`, why.message.replace(/^\d+ pieces? short\. /, ''), 'Bring one back', back);
}
const again = () => lay(now), KEY = 'unbreakable-best'; function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } } function keep(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* private window */ } }

// ---------- your own file ----------
const pieceName = i => { const t = String(n).length; return `${now.name} ${String(i + 1).padStart(t, '0')} of ${n}.piece`; };
function saveAll() { save(zip(set.pieces.map((p, i) => [pieceName(i), p])), `${now.name} in ${n} pieces.zip`); $('sub').textContent = 'Saved as one zip. Now put the pieces in different places, or one fire takes them all.'; }
$('files').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; save(set.pieces[i], pieceName(i)); b.classList.add('got'); };
function take(file) { if (!file) return; if (file.size > 4e8) return say('Too big for a browser.', 'Keep it under 400 MB here. In Node, the same file can take more.', 'Choose another', () => $('mine').click()); const x = { name: file.name || 'file', blob: file }; if (tab !== 'yours' && !/^image\//.test(file.type)) go('yours', true); lay(x); }
$('mine').onchange = e => { take(e.target.files[0]); e.target.value = ''; };
$('bits').onchange = e => { collect([...e.target.files]); e.target.value = ''; };
let kept = [];
async function collect(files) {
  if (!files.length) return; kept = kept.concat(files); busy = false; say('Looking.', 'Sorting the pieces.');
  try { const r = await U.mend(kept, { onProgress: p => { $('sub').textContent = `Putting it together: ${Math.round(p * 100)}%.`; } }), blob = r.blob(), face = await faceOf(blob, r.name || 'file'); kept = []; now = null; set = null; show(); floor.lay(face, ROUND); floor.quiet = true; say('Whole again.', `${r.name || 'Your file'}, ${space(r.size)}. ${r.say.replace('Whole again, e', 'E')}`, 'Save it', () => save(blob, r.name || 'file'), 'Break another', () => $('mine').click()); }
  catch (e) { const many = e.code === 'two-files'; say(e.code === 'too-few' ? (e.short === 1 ? 'One short.' : `${W(e.short)} short.`) : many ? 'Two files here.' : 'Not pieces.', e.code === 'two-files' ? 'These pieces belong to more than one file. Choose the pieces of one.' : e.message, 'Add more pieces', () => $('bits').click(), 'Start over', () => { kept = []; intro(); }); if (many) kept = []; }
}
const stage = $('stage'); let deep = 0; addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { deep++; $('drop').hidden = false; } }); addEventListener('dragleave', () => { if (--deep <= 0) { deep = 0; $('drop').hidden = true; } }); addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); deep = 0; $('drop').hidden = true; const f = [...e.dataTransfer.files]; if (!f.length) return; go('yours', true); let pieces = f.length > 1 || /\.(piece|zip)$/i.test(f[0].name); if (pieces) try { const l = await U.look(f); pieces = l.files.length > 0; } catch (x) { pieces = false; } pieces ? collect(f) : take(f[0]); });
async function intro() { turn++; now = null; set = null; await document.fonts.load('20px Modak'); if (now || tab !== 'yours') return; floor.lay(dish('Your file', 0, true), ROUND); floor.quiet = true; show(); say('Break your own.', 'A photo, a letter, anything. Nothing is uploaded.'); }

// ---------- tabs and controls ----------
function show() {
  const y = tab === 'yours', b = tab === 'beat', broken = !!floor.shards.length; $('score').hidden = !b || !set; $('files').hidden = !y || !set; $('choose').hidden = !y || !!set; $('collect').hidden = !y || !!set; $('plates').hidden = y || (b && broken); $('sizes').hidden = b || (y && !set); $('inside').hidden = !set || !(broken || y);
  if (y && set) { $('files').innerHTML = set.pieces.map((_, i) => `<button data-i="${i}" class="${i < set.need ? '' : 'mix'}" aria-label="Save piece ${i + 1}">${i + 1}</button>`).join(''); }
  floor.tool = b ? 'ink' : 'hand'; const v = read(); $('best').textContent = v ? pc(+v) : 'none'; floor.canvas.setAttribute('aria-label', !floor.shards.length ? 'A whole plate. Press Enter to smash it.' : b ? 'Broken pieces. Arrow keys choose one, Enter scribbles on it.' : 'Broken pieces. Arrow keys choose one, Enter turns it over, Delete throws it away.'); paint();
}
function go(t, still) { const was = tab; tab = t; for (const b of document.querySelectorAll('[data-tab]')) { b.setAttribute('aria-selected', b.dataset.tab === t); b.tabIndex = b.dataset.tab === t ? 0 : -1; } if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t); if (t === 'beat') sizes(14, 6); if (still) { show(); return; } if (t === 'yours') { kept = []; intro(); } else if (was !== t || !set) plate(PLATES.find(p => p.id === (now && now.id)) || PLATES[t === 'beat' ? 2 : 0]); }
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== tab) go(b.dataset.tab); };
document.querySelector('.tabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = ['smash', 'beat', 'yours'], t = l[(l.indexOf(tab) + d + 3) % 3]; go(t); $('t-' + t).focus(); };
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (['smash', 'beat', 'yours'].includes(t) && t !== tab) go(t); });
async function plate(p) { const me = ++turn; for (const b of document.querySelectorAll('#plates button')) b.setAttribute('aria-pressed', b.dataset.id === p.id); try { if (!p.blob) p.blob = await (await fetch(p.src)).blob(); if (me !== turn) return; await lay({ id: p.id, name: p.id + '.webp', blob: p.blob, rim: p.rim, say: p.say, face: p.face }); } catch (e) { say('No plate.', 'The picture did not load. Check your connection.', 'Try again', () => plate(p)); } }
$('plates').innerHTML = PLATES.map(p => `<button data-id="${p.id}" aria-pressed="false" aria-label="${p.full}" title="${p.full}" style="background-image:url(${p.src})"></button>`).join('') + '<label title="A photo of yours">Your photo<input class="sr" type="file" id="photo" accept="image/*" aria-label="Put your own photo on the plate"></label>';
$('plates').onclick = e => { const b = e.target.closest('button'); if (b) plate(PLATES.find(p => p.id === b.dataset.id)); };
$('photo').onchange = e => { const f = e.target.files[0]; if (f) { for (const b of document.querySelectorAll('#plates button')) b.setAttribute('aria-pressed', false); take(f); } e.target.value = ''; };
function sizes(a, b) { n = a; lose = Math.min(b, a - 1); $('n').value = n; $('l').max = n - 1; $('l').value = lose; $('on').textContent = n; $('ol').textContent = lose; }
let wait = 0; const resize = () => { sizes(+$('n').value, +$('l').value); clearTimeout(wait); wait = setTimeout(() => now && lay(now), 260); };
$('n').oninput = () => { const f = lose / n; $('l').max = +$('n').value - 1; $('l').value = Math.round(f * +$('n').value); resize(); }; $('l').oninput = resize;
$('sound').onclick = () => { const on = sound.toggle(); $('sound').textContent = on ? 'Sound is on' : 'Sound is off'; $('sound').setAttribute('aria-pressed', on); };
const first = location.hash.slice(1); tab = ''; go(['smash', 'beat', 'yours'].includes(first) ? first : 'smash');
