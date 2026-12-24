import { Floor, load, picture, calm } from './plate.js'; import { PLATES } from './plates.js';
const U = window.Unbreakable, $ = id => document.getElementById(id), big = $('big'), sub = $('sub'), act = $('do');
const plate = PLATES[0]; let set = null, step = null;
const phone = () => matchMedia('(max-width:900px) and (min-height:501px),(max-width:599px)').matches, head = () => { const a = $('floor').getBoundingClientRect(), b = sub.getBoundingClientRect(); return b.top - a.top; };
const floor = new Floor($('floor'), {
  spot: (w, h) => { if (!phone()) return { x: w * .715, y: h * .52, r: Math.min(h * .39, w * .235) }; const top = head(w, h) + 58, low = h - 200; return { x: w / 2, y: (top + low) / 2 + 4, r: Math.min(w * .43, (low - top) / 2) }; },
  block: (w, h) => phone() ? [[0, 0, w, head(w, h) + 30, 't'], [0, h - 176, w, 176, 'b']] : [[0, 0, w * .47, h, 'l'], [w * .47, 0, w, 62, 't']],
  on: { smash: changed, change: changed },
});
window.__floor = floor;   // for test/pages.mjs
function say(h, s, button, go) { if (big.textContent !== h) big.textContent = h; sub.textContent = s; act.hidden = !button; $('start').classList.toggle('two', !!button); if (button) { act.textContent = button; step = go; } }
act.onclick = () => step && step();
const count = n => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'All fourteen'][n];
function changed() {
  if (floor.state === 'homing' || floor.state === 'filling' || floor.state === 'whole') return;
  const left = floor.left(), lost = 14 - left;
  if (lost < 6) say(lost ? `${count(6 - lost)} more.` : 'Now lose six.', lost ? 'Flick them right off the floor.' : 'Any six. Flick them off the floor.', lost ? `Sweep ${6 - lost} away` : 'Sweep six away', () => { const n = 6 - lost; act.hidden = true; floor.sweep(n); });
  else if (lost === 6) say('Mend it.', 'Six pieces are gone for good. Eight are left.', 'Mend it', mend);
  else say(left < 1 ? 'All gone.' : `${left} left.`, 'One flick too many? Try to mend it.', 'Mend it', mend);
}
async function mend() {
  act.hidden = true; const here = floor.shards.map((s, i) => s.gone || s.away ? null : set.pieces[i]).filter(Boolean);
  let back = null, why; try { back = await U.mend(here); } catch (e) { why = e; }
  const img = back && await picture(back.blob()); say('Hold on.', 'The pieces are finding their places.'); await floor.mend(img);
  if (back) say('Whole again.', `Made from ${here.length} pieces, and every byte checked. Any eight would do.`, 'Smash it again', () => { floor.smash(Math.random() * .7 - .35, Math.random() * .7 - .35); });
  else say(why.short === 1 ? 'One short.' : `${why.short} short.`, `Eight pieces make a plate. You have ${here.length}.`, 'Bring one back', () => { floor.unmend(); floor.back1(floor.shards.findIndex(s => s.gone)); });
}
(async () => {
  try {
    const blob = await (await fetch(plate.src)).blob(); set = await U.smash(blob, { pieces: 14, lose: 6, name: 'dish.webp', type: 'image/webp' });
    floor.need = set.need; floor.bytes = set.pieces; await document.fonts.load('20px Modak'); floor.lay(await picture(blob), plate.rim);
  } catch (e) { say('No plate.', 'The picture did not load. Check your connection, then reload.', 'Reload', () => location.reload()); }
})();

// ---------- one guess ----------
$('picks').onclick = e => { const b = e.target.closest('button'); if (!b || $('told').textContent) return; for (const x of $('picks').children) x.classList.add('right' in x.dataset ? 'right' : 'wrong'); $('told').textContent = ('right' in b.dataset ? 'Yes, six. ' : 'Six. ') + 'Any six. There are 3,003 ways to pick them, and every one mends. The price is space: the pieces take 1.75 times as much as the file.'; };

// ---------- the curve: three dots fix it ----------
{
  const c = $('curve'), g = c.getContext('2d'), X = [.07, .21, .36, .5, .64, .79, .93], on = X.map(() => true); let y = [.72, .2, .66], w, h, d, drag = -1, raf = 0, T0 = performance.now(), moved = false;
  const through = (ps, x) => ps.reduce((s, [a, b], i) => s + b * ps.reduce((m, [q], j) => j === i ? m : m * (x - q) / (a - q), 1), 0);
  let base = [[X[0], y[0]], [X[3], y[1]], [X[6], y[2]]]; const at = x => through(base, x), pop = X.map(() => 1);
  const size = () => { const b = c.getBoundingClientRect(); d = Math.min(2, devicePixelRatio || 1); w = b.width; h = b.height; c.width = w * d; c.height = h * d; draw(); };
  function line(f, style, lw) { g.beginPath(); for (let i = 0; i <= 90; i++) { const x = i / 90; g[i ? 'lineTo' : 'moveTo'](x * w, f(x) * h); } g.strokeStyle = style; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
  function draw() {
    raf = 0; const t = (performance.now() - T0) / 1000, here = X.map((x, i) => i).filter(i => on[i]), R = Math.max(17, w * .032); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    if (here.length >= 3) line(at, '#ebb84f', R * .5);
    else for (let k = 0; k < 7; k++) { const s = calm.matches ? (k - 3) * .55 : Math.sin(t * .9 + k * .9) * 1.9, f = x => here.reduce((m, i) => m * (x - X[i]), s * (here.length === 2 ? 1 : .6)) + (here.length === 2 ? through(here.map(i => [X[i], at(X[i])]), x) : here.length ? at(X[here[0]]) : .5 + s * .1); line(f, `rgba(235,184,79,${.3 + .07 * (k % 3)})`, R * .3); }
    let busy = here.length < 3 && !calm.matches; X.forEach((x, i) => { const to = on[i] ? 1 : .34; if (Math.abs(to - pop[i]) > .01) { pop[i] += (to - pop[i]) * (calm.matches ? 1 : .22); busy = true; } g.beginPath(); g.arc(x * w, at(x) * h, R * pop[i], 0, 7); g.fillStyle = on[i] ? '#f6f7f2' : 'rgba(30,6,4,.55)'; g.fill(); if (on[i]) { g.lineWidth = R * .22; g.strokeStyle = '#2c4c9c'; g.stroke(); } });
    if (busy) raf = requestAnimationFrame(draw);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function tell() { const n = on.filter(Boolean).length; $('dots').hidden = n === 7; $('says').textContent = n === 7 ? 'Three dots fix this curve. We put seven on it. Tap dots to lose them.' : n > 3 ? `${n} dots left. The curve hasn’t moved.` : n === 3 ? 'Three left, and it’s still the same curve. So the lost dots can be put back exactly.' : n === 2 ? 'Now it could be any of these. The curve is lost.' : 'No way back from here.'; wake(); }
  const near = e => { const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / w, yy = (e.clientY - b.top) / h; let best = -1, m = .11; X.forEach((q, i) => { const l = Math.hypot(x - q, (yy - at(q)) * h / w); if (l < m) { m = l; best = i; } }); return best; };
  const flip = i => { on[i] = !on[i]; tell(); };
  c.onclick = e => { const i = near(e); if (i >= 0) flip(i); }; c.onkeydown = e => { const i = +e.key - 1; if (i >= 0 && i < 7) flip(i); }; $('dots').onclick = () => { on.fill(true); tell(); };
  new ResizeObserver(size).observe(c);
}

// ---------- copies or pieces: the same 400 files, the same luck ----------
{
  const N = 400, luck = $('luck'); let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const kth = Array.from({ length: N }, () => { const u = Array.from({ length: 14 }, rnd).sort((a, b) => a - b); return u[6]; }), two = Array.from({ length: N }, () => Math.max(rnd(), rnd()));   // the luck at which each file dies
  const lean = Array.from({ length: N }, rnd);
  const chance = p => { let s = 0, c = 1; for (let k = 0; k <= 14; k++) { if (k >= 7) s += c * p ** k * (1 - p) ** (14 - k); c = c * (14 - k) / (k + 1); } return s; };
  function field(c, dies, p) {
    const b = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!b.width) return 0; if (c.width !== Math.round(b.width * d)) { c.width = Math.round(b.width * d); c.height = Math.round(b.height * d); }
    const g = c.getContext('2d'), cols = Math.round(Math.sqrt(N * b.width / b.height)), rows = Math.ceil(N / cols), s = Math.min(b.width / cols, b.height / rows) * d, r = s * .4; let lost = 0; g.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < N; i++) { const x = (i % cols + .5) * c.width / cols, y = (Math.floor(i / cols) + .5) * c.height / rows;
      if (dies[i] < p) { lost++; g.fillStyle = '#8f2d22'; for (let k = 0; k < 3; k++) { const a = lean[i] * 6.28 + k * 2.09; g.beginPath(); g.moveTo(x + Math.cos(a + 1.05) * r * .3, y + Math.sin(a + 1.05) * r * .3); g.arc(x + Math.cos(a + 1.05) * r * .3, y + Math.sin(a + 1.05) * r * .3, r * .74, a + .2, a + 1.9); g.fill(); } }
      else { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#f6f7f2'; g.fill(); g.beginPath(); g.arc(x, y, r * .62, 0, 7); g.lineWidth = r * .2; g.strokeStyle = '#2c4c9c'; g.stroke(); } }
    return lost;
  }
  const go = () => { const p = luck.value / 100, a = field($('copies'), two, p), b = field($('pieces'), kth, p), A = p * p, B = chance(p); $('pc').textContent = luck.value + '%'; $('ncopies').textContent = a; $('npieces').textContent = b;
    $('verdict').textContent = p === 0 ? 'Nothing goes wrong. Both are fine.' : B > A ? 'When this much goes wrong, plain copies win. Pieces are for ordinary bad luck.' : p <= .02 ? 'About as often as hard drives die in a year: 1.36% at Backblaze in 2025.' : p < .28 ? `By the maths, pieces are ${A / B > 20 ? Math.round(A / B).toLocaleString('en') : (A / B).toFixed(1)} times safer here, in less space.` : 'About equal here. Go further and copies win.'; };
  luck.oninput = go; new ResizeObserver(go).observe($('copies')); go();
}
