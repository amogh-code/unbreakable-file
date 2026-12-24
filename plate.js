// The floor: a plate that breaks where you hit it, pieces with weight, and the mending.
// Piece number j on the floor is piece number j of the real file. Used by the start page and the playground.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2, hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Cut a convex-ish outline with the line halfway between two points. Every corner remembers whose edge follows it (-1 is the rim). */
function clip(poly, ax, ay, bx, by, who) {
  const nx = bx - ax, ny = by - ay, c = (bx * bx + by * by - ax * ax - ay * ay) / 2, out = [], d = p => p[0] * nx + p[1] * ny - c;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], dp = d(p), dq = d(q);
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) { const t = dp / (dp - dq), x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; out.push(dp <= 0 ? [x, y, who] : [x, y, p[2]]); }
  }
  return out;
}
function rough(a, b, out) {                            // the same crooked line for both neighbours
  const flip = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), p = flip ? b : a, q = flip ? a : b, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = Math.max(1, Math.round(len / .055)), pts = [], sx = Math.round(p[0] * 400), sy = Math.round(p[1] * 400);
  for (let i = 1; i < n; i++) { const t = i / n, w = Math.sin(Math.PI * t) ** .5 * .017, o = (hash(sx + i * 3, sy) - .5) * 2 * w + Math.sin(t * Math.PI) * (hash(sx, sy + 9) - .5) * len * .13; pts.push([p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) / len * o, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) / len * o]); }
  if (flip) pts.reverse(); out.push(a, ...pts);
}
/** n pieces of a plate hit at (hx, hy). Units: the picture runs from -1 to 1. */
export function fracture(rim, hx, hy, n, seed = Math.random() * 999) {
  const edge = rim.map((r, i) => { const a = -Math.PI + i * TAU / rim.length; return [r * Math.cos(a), r * Math.sin(a), -1]; });
  if (n === 1) return [{ poly: edge, x: 0, y: 0 }];
  const h = Math.hypot(hx, hy); if (h > .62) { hx *= .62 / h; hy *= .62 / h; }
  const rings = n < 7 ? [n] : n < 22 ? [Math.round(n * .33), 0] : [Math.round(n * .16), Math.round(n * .34), 0]; if (rings.length > 1) rings[rings.length - 1] = n - rings.reduce((a, b) => a + b, 0);
  const sites = [], far = rings.length === 1 ? [.55] : rings.length === 2 ? [.27, .76] : [.17, .47, .82];
  rings.forEach((m, k) => { const turn = hash(seed, k) * TAU; for (let i = 0; i < m; i++) {
    const a = turn + (i + (hash(seed + i, k + 3) - .5) * .55) / m * TAU, c = Math.cos(a), s = Math.sin(a), b = hx * c + hy * s, reach = -b + Math.sqrt(Math.max(0, b * b - (hx * hx + hy * hy) + .9));
    const t = reach * far[k] * (1 + (hash(seed + i * 7, k + 5) - .5) * .3); sites.push([hx + c * t, hy + s * t]);
  } });
  return sites.map((s, i) => {
    let p = edge; sites.forEach((o, j) => { if (j !== i && p.length) p = clip(p, s[0], s[1], o[0], o[1], j); });
    const poly = []; p.forEach((a, k) => { const b = p[(k + 1) % p.length]; if (a[2] < 0 || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) poly.push(a); else rough(a, b, poly); });
    let A = 0, x = 0, y = 0; poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length], w = a[0] * b[1] - b[0] * a[1]; A += w; x += (a[0] + b[0]) * w; y += (a[1] + b[1]) * w; });
    return { poly, x: x / (3 * A), y: y / (3 * A) };
  });
}
export const outline = s => 'M' + s.poly.map(p => ((p[0]) * 100).toFixed(1) + ' ' + ((p[1]) * 100).toFixed(1)).join('L') + 'Z';

const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

export class Floor {
  /** spot(w, h) says where the plate lies: {x, y, r}. block(w, h) lists places pieces should not rest: [x, y, w, h]. */
  constructor(canvas, { spot, block = () => [], on = {}, pieces = 14 }) {
    Object.assign(this, { canvas, spot, block, on, n: pieces, ctx: canvas.getContext('2d'), shards: [], state: 'empty', tool: 'hand', t: 0, lift: 0, held: null, pick: -1, bytes: null });
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
    canvas.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e)); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e));
    canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0], p = this.at(t); if (this.state === 'whole' ? this.onPlate(...p) : this.hit(...p) || (this.tool === 'ink' && this.shards.length)) e.preventDefault(); }, { passive: false });
    canvas.addEventListener('keydown', e => this.key(e)); canvas.addEventListener('blur', () => { this.pick = -1; this.wake(); }); canvas.addEventListener('pointermove', e => this.hover(e));
  }
  size() {
    const b = this.canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!b.width) return;
    const W = this.w || b.width, H = this.h || b.height, was = this.p; this.w = b.width; this.h = b.height; this.d = d; this.canvas.width = Math.round(b.width * d); this.canvas.height = Math.round(b.height * d);
    this.p = this.spot(this.w, this.h); this.p.R = this.p.r * 1.04;
    if (was) for (const s of this.shards) { s.x = this.p.x + (s.x - was.x) * this.p.r / was.r; s.y = this.p.y + (s.y - was.y) * this.p.r / was.r; s.ink = null; }
    if (this.img) { this.whole = null; if (this.shards.length) this.cut(); } this.wake(true);
  }
  /** Lay a whole plate down. */
  lay(img, rim, back = '#eef0ea') { this.img = img; this.rim = rim; this.back = back; this.whole = null; this.shards = []; this.state = 'whole'; this.quiet = false; this.drop = calm.matches ? 0 : 1; this.lift = 0; this.held = null; this.t0 = performance.now(); this.wake(true); }
  drawWhole(img = this.img) {
    const R = this.p.R, d = this.d, c = sheet(R * 2 * d, R * 2 * d), g = c.getContext('2d'); g.setTransform(d, 0, 0, d, R * d, R * d); this.trace(g, this.rim.map((r, i) => { const a = -Math.PI + i * TAU / this.rim.length; return [r * Math.cos(a), r * Math.sin(a)]; }), R); g.save(); g.clip(); this.paint(g, img, R); g.restore(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); return c;
  }
  paint(g, img, R) { const w = img.width, h = img.height, s = Math.min(w, h); g.imageSmoothingQuality = 'high'; g.fillStyle = this.back; g.fillRect(-R, -R, 2 * R, 2 * R); g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, -R, -R, 2 * R, 2 * R); }
  trace(g, poly, R, ox = 0, oy = 0) { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo((p[0] - ox) * R, (p[1] - oy) * R) : g.moveTo((p[0] - ox) * R, (p[1] - oy) * R)); g.closePath(); }
  /** Pictures of every piece: front, back, side and shadow. */
  cut() {
    const R = this.p.R, d = this.d; if (!this.whole) this.whole = this.drawWhole();
    this.shards.forEach((s, j) => {
      let m = 0; for (const p of s.poly) m = Math.max(m, Math.hypot(p[0] - s.hx, p[1] - s.hy)); s.rad = m * R; const q = Math.ceil(m * R) + 3, mk = f => { const c = sheet(q * 2 * d, q * 2 * d), g = c.getContext('2d'); g.setTransform(d, 0, 0, d, q * d, q * d); this.trace(g, s.poly, R, s.hx, s.hy); f(g); return c; };
      s.q = q;
      s.front = mk(g => { g.save(); g.clip(); g.drawImage(this.whole, (R + s.hx * R - q) * d, (R + s.hy * R - q) * d, 2 * q * d, 2 * q * d, -q, -q, 2 * q, 2 * q); g.restore(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,253,246,.75)'; g.stroke(); });
      s.side = mk(g => { g.fillStyle = '#d3b796'; g.fill(); });
      s.shade = (() => { const k = .25, c = sheet(q * 2.5 * k, q * 2.5 * k), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, q * 1.25 * k, q * 1.25 * k); g.filter = 'blur(1.6px)'; g.fillStyle = '#2a0705'; this.trace(g, s.poly, R, s.hx, s.hy); g.fill(); return c; })();
      s.rear = null; if (s.marks) for (const k of s.marks) this.stain(s, k);
    });
  }
  rearOf(s, j) {                                        // the back shows the piece's real bytes and its number
    const R = this.p.R, d = this.d, q = s.q, c = sheet(q * 2 * d, q * 2 * d), g = c.getContext('2d'); g.setTransform(-d, 0, 0, d, q * d, q * d); this.trace(g, s.poly, R, s.hx, s.hy);
    g.save(); g.clip(); g.fillStyle = this.back; g.fillRect(-q, -q, 2 * q, 2 * q);
    const b = this.bytes && this.bytes[j], z = Math.max(5, R * .026), n = Math.ceil(q / z), slice = j < this.need; g.fillStyle = slice ? '#2c4c9c' : '#22766d';
    if (b) for (let y = -n, i = Math.floor(b.length / 3); y <= n; y++) for (let x = -n; x <= n; x++, i++) { const v = b[i % b.length] / 255; if (v > .08) { const w = z * .82 * Math.sqrt(v); g.globalAlpha = .34; g.fillRect(x * z - w / 2, y * z - w / 2, w, w); } }
    g.globalAlpha = 1; g.restore(); g.save(); g.scale(-1, 1); const f = Math.max(18, Math.min(R * .17, s.rad * .55)); g.beginPath(); g.ellipse(0, 0, f * .92, f * .72, 0, 0, TAU); g.fillStyle = this.back; g.fill(); g.lineWidth = f * .06; g.strokeStyle = g.fillStyle = slice ? '#2c4c9c' : '#22766d'; g.stroke(); g.font = `${f}px Modak`; g.textAlign = 'center'; g.fillText(j + 1, 0, f * .34); g.restore(); return c;
  }
  /** Break the plate. x and y run from -1 to 1. */
  smash(x = .12, y = -.1, seed) {
    if (this.state !== 'whole') return; const { x: px, y: py, R } = this.p, order = fracture(this.rim, x, y, this.n, seed);
    this.shards = order.map(s => ({ ...s, hx: s.x, hy: s.y })); this.hitAt = [x, y];
    const quiet = calm.matches, big = Math.min(this.w, this.h);
    this.shards.forEach((s, i) => {
      s.x = px + s.hx * R; s.y = py + s.hy * R; const dx = s.hx - x, dy = s.hy - y, l = Math.hypot(dx, dy) || 1, v = (.85 + Math.random() * .8) * R * (.5 + .55 * l);
      Object.assign(s, { a: 0, z: 0, flip: 0, gone: false, marks: [], vx: dx / l * v, vy: dy / l * v, vz: 190 + Math.random() * 260, va: (Math.random() - .5) * 7, vf: 0, face: 0 });
      if (quiet) { s.x += dx / l * R * .22; s.y += dy / l * R * .22; s.vx = s.vy = s.vz = s.va = 0; s.a = (i % 3 - 1) * .12; }
    });
    this.cut(); this.state = 'broken'; this.shake = quiet ? 0 : 1; this.order = this.shards.map((_, i) => i); this.wake(); this.emit('smash');
  }
  emit(k, ...a) { if (this.on[k]) this.on[k](...a); }
  left() { return this.shards.filter(s => !s.gone && !s.away).length; }
  lose(j, quiet) { const s = this.shards[j]; if (!s || s.gone) return; s.gone = true; if (this.held && this.held.s === s) this.held = null; this.wake(); if (!quiet) this.emit('change'); }
  /** Sweep k pieces off the floor. */
  sweep(k) {
    const here = this.shards.map((s, i) => i).filter(i => !this.shards[i].gone && !this.shards[i].away).sort(() => Math.random() - .5).slice(0, k), dir = this.p.x > this.w * .6 ? 1 : this.p.x < this.w * .4 ? -1 : 0;
    here.forEach((j, i) => { const s = this.shards[j]; if (calm.matches) return this.lose(j, true); s.away = true; setTimeout(() => { const d = dir || (s.x > this.p.x ? 1 : -1); s.vx = d * (this.w * 1.5 + 900); s.vy = (Math.random() - .5) * 500; s.va = d * 7; s.vz = 120; this.wake(); }, i * 70); }); if (calm.matches) this.emit('change'); return here;
  }
  /** Bring a lost piece back from the edge. */
  back1(j) { const s = this.shards[j]; if (!s || !s.gone) return; const side = s.x > this.w / 2 ? 1 : -1; Object.assign(s, { gone: false, away: false, x: side > 0 ? this.w + s.rad : -s.rad, y: this.p.y + (Math.random() - .5) * this.p.r, vx: -side * (this.w * .9 + 300), vy: 0, vz: 150, va: -side * 4, coming: true }); if (calm.matches) { s.x = this.p.x + side * this.p.r; s.vx = s.vy = s.vz = s.va = 0; } this.order.push(this.order.splice(this.order.indexOf(j), 1)[0]); this.wake(); this.emit('change'); }
  /** Every piece goes home. If img is given, the gaps fill with it: it is the picture read back from the pieces. */
  mend(img) {
    if (this.state !== 'broken') return Promise.resolve(false); this.state = 'homing'; this.t0 = performance.now(); this.held = null; this.made = img || null;
    this.shards.forEach(s => { if (s.away && !s.gone) s.gone = true; s.wait = Math.random() * .22; s.face = 0; s.vz = calm.matches ? 0 : 160; }); this.wake(); return new Promise(f => { this.done = f; });
  }
  unmend() { if (this.state === 'gaps') { this.state = 'broken'; if (!calm.matches) this.shards.forEach(s => { const l = Math.hypot(s.hx, s.hy) || 1; s.vx = s.hx / l * this.p.R * 1.1; s.vy = s.hy / l * this.p.R * 1.1; s.vz = 120; s.va = (Math.random() - .5) * 3; }); this.wake(); } }

  // ---------- hands ----------
  at(e) { const b = this.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  onPlate(x, y) { return Math.hypot(x - this.p.x, y - this.p.y) < this.p.r; }
  local(s, x, y) { const c = Math.cos(-s.a), n = Math.sin(-s.a), dx = x - s.x, dy = y - s.y + s.z * .5; let u = dx * c - dy * n; const v = dx * n + dy * c; if (s.flip > .5) u = -u; return [u / this.p.R + s.hx, v / this.p.R + s.hy]; }
  hit(x, y) { if (this.state !== 'broken' && this.state !== 'gaps') return null; for (let i = this.order.length - 1; i >= 0; i--) { const s = this.shards[this.order[i]]; if (!s.gone && inside(s.poly, ...this.local(s, x, y))) return s; }
    let best = null, bd = 26; for (const s of this.shards) if (!s.gone && s.rad < 46) { const d = Math.hypot(x - s.x, y - s.y); if (d < bd) { bd = d; best = s; } } return best; }
  hover(e) { if (e.pointerType !== 'mouse' || this.held) return; const p = this.at(e), c = this.state === 'whole' && this.onPlate(...p) ? 'hammer' : this.hit(...p) ? (this.tool === 'ink' ? 'ink' : 'grab') : ''; if (c !== this.cursor) this.canvas.dataset.over = this.cursor = c; }
  down(e) {
    const [x, y] = this.at(e); if (e.button) return;
    if (this.state === 'whole') { if (this.onPlate(x, y)) this.quiet ? this.emit('tap') : this.smash((x - this.p.x) / this.p.R, (y - this.p.y) / this.p.R); return; }
    const s = this.hit(x, y), pen = this.tool === 'ink' && (this.state === 'broken' || this.state === 'gaps'); if (!s && !pen) return; if (this.state === 'gaps') { this.unmend(); this.emit('change'); }
    if (pen) { this.held = { s: null, id: e.pointerId, x, y, ink: true }; this.scribble(x, y, x, y); return this.wake(); }
    const j = this.shards.indexOf(s); this.order.push(this.order.splice(this.order.indexOf(j), 1)[0]);
    this.held = { s, id: e.pointerId, x, y, sx: x, sy: y, ox: s.x - x, oy: s.y - y, t: performance.now(), trail: [[e.timeStamp, x, y]] }; this.wake();
  }
  move(e) { const h = this.held; if (!h || h.id !== e.pointerId) return; const [x, y] = this.at(e); if (h.ink) this.scribble(h.x, h.y, x, y); h.x = x; h.y = y; h.trail = (h.trail || []).filter(q => e.timeStamp - q[0] < 200).concat([[e.timeStamp, x, y]]); if (Math.hypot(x - h.sx, y - h.sy) > 7) h.moved = true; this.wake(); }
  up(e) {
    const h = this.held; if (!h || h.id !== e.pointerId) return; this.held = null; this.wake(); if (h.ink) { this.emit('change'); return; }
    const q = h.trail && h.trail.find(a => e.timeStamp - a[0] < 220), span = q ? e.timeStamp - q[0] : 0; if (h.moved && span > 12) { const vx = (h.x - q[1]) / span * 1000, vy = (h.y - q[2]) / span * 1000; if (Math.hypot(vx, vy) > Math.hypot(h.s.vx, h.s.vy)) { h.s.vx = vx; h.s.vy = vy; } }   // trust the finger, not the frame rate
    const v = Math.hypot(h.s.vx, h.s.vy); if (h.moved && v > 360 && !calm.matches) { const k = Math.max(1, 1250 / v); h.s.vx *= k; h.s.vy *= k; h.s.va = (h.s.vx > 0 ? 1 : -1) * 6; h.s.away = true; this.emit('change'); return; }   // a real flick always leaves the floor
    if (!h.moved && performance.now() - h.t < 400) { h.s.face = h.s.face ? 0 : 1; h.s.vz = calm.matches ? 0 : 230; if (calm.matches) h.s.flip = h.s.face; this.emit('turn', this.shards.indexOf(h.s)); }
    else if (calm.matches && (h.x < 12 || h.y < 12 || h.x > this.w - 12 || h.y > this.h - 12)) this.lose(this.shards.indexOf(h.s));
  }
  key(e) {
    if (this.state === 'whole' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return this.quiet ? this.emit('tap') : this.smash(.1 + Math.random() * .2, -.2 + Math.random() * .3); }
    if (this.state !== 'broken' && this.state !== 'gaps') return; const here = this.shards.map((s, i) => i).filter(i => !this.shards[i].gone); if (!here.length) return;
    const go = d => { this.pick = here[(here.indexOf(this.pick) + d + here.length) % here.length]; this.wake(); this.emit('pick', this.pick); };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); if (this.pick < 0) this.pick = here[0]; go(-1); }
    else if (this.pick >= 0 && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); const j = this.pick; go(1); if (this.state === 'gaps') this.unmend(); this.lose(j); if (this.shards[this.pick].gone) this.pick = -1; }
    else if (this.pick >= 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const s = this.shards[this.pick]; if (this.tool === 'ink') { if (this.state === 'gaps') this.unmend(); this.scribble(s.x - s.rad * .3, s.y, s.x + s.rad * .3, s.y); this.emit('change'); } else { s.face = s.face ? 0 : 1; if (calm.matches) s.flip = s.face; } this.wake(); }
  }
  // ---------- ink: every mark ruins the real bytes underneath ----------
  scribble(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n, s = this.hit(x, y); if (!s) continue; const [u, v] = this.local(s, x, y), k = [u, v, .015]; s.marks.push(k); this.stain(s, k);
      if (s.lo === undefined) { s.lo = Math.min(...s.poly.map(p => p[0])); s.hi = Math.max(...s.poly.map(p => p[0])); }
      const w = s.hi - s.lo; this.emit('ink', this.shards.indexOf(s), (u - .012 - s.lo) / w, (u + .012 - s.lo) / w); }
    this.wake();
  }
  stain(s, k) { const R = this.p.R, d = this.d; for (const c of [s.front]) { const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, s.q * d, s.q * d); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#17120f'; g.beginPath(); g.arc((k[0] - s.hx) * R, (k[1] - s.hy) * R, k[2] * R * (1 + .25 * hash(k[0] * 99, k[1] * 77)), 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; } }

  // ---------- movement ----------
  wake(force) { if (force) this.dirty = true; if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(t => this.frame(t)); } }
  frame(t) {
    this.raf = 0; if (!this.img || !this.p) return; const gap = this.last ? t - this.last : 16, dt = Math.min(.034, gap / 1000); this.last = t; this.pace = (this.pace || 16) * .85 + gap * .15; this.quick = this.pace < 22;
    let busy = false; for (let i = 0; i < 2; i++) busy = this.step(dt / 2, t) || busy; this.draw(t); if (busy) this.raf = requestAnimationFrame(x => this.frame(x));
  }
  step(dt, t) {
    const { p, w, h } = this; let busy = false;
    if (this.drop > 0) { this.drop = Math.max(0, this.drop - dt / .75); busy = true; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt / .4); busy = true; }
    if (this.state === 'whole' || this.state === 'empty') return busy;
    const homing = this.state === 'homing', age = (performance.now() - this.t0) / 1000;
    if (homing) {
      let far = 0; for (const s of this.shards) if (!s.gone) {
        if (calm.matches) { s.x = p.x + s.hx * p.R; s.y = p.y + s.hy * p.R; s.a = s.flip = s.z = 0; continue; } if (age < s.wait) { far = 9; continue; }
        const k = 95, c = 15.5; s.vx += ((p.x + s.hx * p.R - s.x) * k - s.vx * c) * dt; s.vy += ((p.y + s.hy * p.R - s.y) * k - s.vy * c) * dt; s.a = Math.atan2(Math.sin(s.a), Math.cos(s.a)); s.va += (-s.a * k - s.va * c) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; this.fall(s, dt);
        s.flip += (0 - s.flip) * Math.min(1, dt * 12); far = Math.max(far, Math.hypot(p.x + s.hx * p.R - s.x, p.y + s.hy * p.R - s.y) + Math.abs(s.a) * 40 + s.z);
      }
      if (far < .7 || age > 2.4) { for (const s of this.shards) Object.assign(s, { x: p.x + s.hx * p.R, y: p.y + s.hy * p.R, a: 0, flip: 0, z: 0, vx: 0, vy: 0, va: 0, vz: 0 });
        if (this.made) { this.state = 'filling'; this.t0 = performance.now(); this.wholeNew = this.drawWhole(this.made); } else { this.state = 'gaps'; this.shake = calm.matches ? 0 : 1; const f = this.done; this.done = null; if (f) f(true); } }
      return true;
    }
    if (this.state === 'filling') { this.fill = calm.matches ? 1 : Math.min(1, age / 1.15); if (this.fill === 1) { this.img = this.made; this.whole = this.wholeNew; this.shards = []; this.state = 'whole'; this.gleam = calm.matches ? 0 : 1; const f = this.done; this.done = null; if (f) f(true); } return true; }
    if (this.state === 'gaps') return busy;
    const blocks = this.block(w, h);
    for (const s of this.shards) {
      if (s.gone) continue; const held = this.held && this.held.s === s && !this.held.ink ? this.held : null;
      if (held) { const k = 260, c = 24; s.vx += ((held.x + held.ox - s.x) * k - s.vx * c) * dt; s.vy += ((held.y + held.oy - s.y) * k - s.vy * c) * dt; s.z += ((held.moved ? 26 : 8) - s.z) * Math.min(1, dt * 14); s.vz = 0; s.va += (s.vx * .0022 - s.va) * Math.min(1, dt * 8); busy = true; }
      else { this.fall(s, dt); if (s.z <= 0 && !s.away) { const v = Math.hypot(s.vx, s.vy), f = Math.max(0, 1 - (s.coming ? 3.4 : 2.6) * dt - (v ? 260 * dt / v : 0)); s.vx *= f; s.vy *= f; s.va *= Math.max(0, 1 - 5 * dt); } }
      s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; const df = s.face - s.flip; s.flip += df * Math.min(1, dt * 11); if (Math.abs(df) > .004) busy = true; else s.flip = s.face;
      const speed = Math.hypot(s.vx, s.vy), m = s.rad * .78, out = s.x < -s.rad || s.x > w + s.rad || s.y < -s.rad || s.y > h + s.rad;
      if (out && !s.coming) { s.away = false; this.lose(this.shards.indexOf(s)); continue; }
      if (s.coming && s.x > m && s.x < w - m) s.coming = false;
      if (!held && !s.away && !s.coming && speed < 1150) {              // slow pieces stay on the floor, quick ones fly off it
        const push = (d, ax) => { s[ax] += d * 60 * dt; busy = true; }; if (s.x < m) push(m - s.x + 2, 'vx'); if (s.x > w - m) push(w - m - s.x - 2, 'vx'); if (s.y < m) push(m - s.y + 2, 'vy'); if (s.y > h - m) push(h - m - s.y - 2, 'vy');
        for (const b of blocks) if (s.x > b[0] - m && s.x < b[0] + b[2] + m && s.y > b[1] - m && s.y < b[1] + b[3] + m) {   // keep words readable
          const l = s.x - b[0] + m, r = b[0] + b[2] + m - s.x, u = s.y - b[1] + m, o = b[1] + b[3] + m - s.y, q = Math.min(r + (b[4] === 'l' ? 0 : 1e5), l + (b[4] === 'r' ? 0 : 1e5), u + (b[4] === 't' ? 0 : 1e5), o + (b[4] === 'b' ? 0 : 1e5)); if (b[4] === 'l') s.vx += Math.min(q, 90) * 55 * dt; else if (b[4] === 'r') s.vx -= Math.min(q, 90) * 55 * dt; else if (b[4] === 't') s.vy += Math.min(q, 90) * 55 * dt; else s.vy -= Math.min(q, 90) * 55 * dt; if (s.z <= 0) { s.vx *= 1 - 2 * dt; s.vy *= 1 - 2 * dt; } busy = true; }
      }
      if (speed > 3 || s.z > 0 || Math.abs(s.va) > .02 || s.away) busy = true; else if (!held) { s.vx = s.vy = s.va = 0; }
    }
    // Pieces on the floor nudge each other apart, so none hides under another.
    const on = this.shards.filter(s => !s.gone && !s.away && s.z < 3 && !(this.held && this.held.s === s));
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const a = on[i], b = on[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, need = (a.rad + b.rad) * (this.n > 24 ? .56 : .68) - l; if (need > 1) { const f = Math.min(need, 40) * 16 * dt; a.vx -= dx / l * f; a.vy -= dy / l * f; b.vx += dx / l * f; b.vy += dy / l * f; busy = busy || need > 3; } }
    return busy || !!this.held;
  }
  fall(s, dt) { if (s.z > 0 || s.vz > 0) { s.vz -= 1500 * dt; s.z += s.vz * dt; if (s.z <= 0) { s.z = 0; if (s.vz < -150) { this.emit('clink', Math.min(1, -s.vz / 500), s.rad); s.vz *= -.3; } else s.vz = 0; } } }
  drawShard(g, s, j) {
    if (s.gone) return; const f = Math.cos(s.flip * Math.PI), z = s.z, k = 1 + z / 520, th = Math.max(2.5, this.p.r * .017), q = s.q;
    const put = (img, dx, dy, half, sx) => { const c = Math.cos(s.a) * k, n = Math.sin(s.a) * k, d = this.d; g.setTransform(c * sx * d, n * sx * d, -n * d, c * d, (s.x + dx) * d, (s.y + dy) * d); g.drawImage(img, -half, -half, half * 2, half * 2); };
    const sx = Math.max(.06, Math.abs(f)); g.globalAlpha = Math.max(.16, .5 - z / 260); put(s.shade, 3 + z * .32, 5 + z * .55, q * 1.25, sx); g.globalAlpha = 1; const up = -z * .5;
    put(s.side, 0, up + th * .85, q, sx * Math.sign(f || 1)); if (this.quick) put(s.side, 0, up + th * .4, q, sx * Math.sign(f || 1));
    if (f >= 0) put(s.front, 0, up, q, sx); else { if (!s.rear) s.rear = this.rearOf(s, j); put(s.rear, 0, up, q, sx); }
    if (j === this.pick) { g.setTransform(this.d, 0, 0, this.d, s.x * this.d, (s.y + up) * this.d); g.rotate(s.a); if (f < 0) g.scale(-1, 1); this.trace(g, s.poly, this.p.R, s.hx, s.hy); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#1b1415'; g.stroke(); }
  }
  draw(t) {
    const g = this.ctx, { x, y, R, r } = this.p, d = this.d; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const sh = this.shake > 0 ? Math.sin(this.shake * 34) * this.shake * r * .02 : 0; g.setTransform(d, 0, 0, d, 0, 0);
    if (this.state === 'whole') {
      if (!this.whole) this.whole = this.drawWhole(); const e = this.drop || 0, b = Math.abs(Math.cos((1 - e) * Math.PI * 1.5)) * e * e, z = b * r * .5, k = 1 + b * .13, th = Math.max(3, r * .022);
      g.save(); g.globalAlpha = .55 - b * .3; if (!this.pool || this.pool.r !== r) { const c = sheet(r * .7, r * .7), q = c.getContext('2d'); q.filter = `blur(${Math.max(2, r * .012)}px)`; q.fillStyle = '#2a0705'; q.beginPath(); q.arc(r * .35, r * .35, r * .27, 0, TAU); q.fill(); this.pool = c; c.r = r; } const o = r * 1.3; g.drawImage(this.pool, x - o + 5 + z * .3, y - o + r * .05 + z * .5, o * 2, o * 2); g.globalAlpha = 1;
      g.translate(x, y - z * .4); g.scale(k, k); this.trace(g, this.rim.map((q, i) => { const a = -Math.PI + i * TAU / this.rim.length; return [q * Math.cos(a), q * Math.sin(a)]; }), R, 0, -th / R); g.fillStyle = '#c9ad8c'; g.fill(); g.drawImage(this.whole, -R, -R, 2 * R, 2 * R);
      if (this.gleam > 0) { this.gleam = Math.max(0, this.gleam - .022); g.beginPath(); g.arc(0, 0, r * .97, 0, TAU); g.clip(); const u = (1 - this.gleam) * 3.2 * r - 1.6 * r, l = g.createLinearGradient(u - r * .35, -r * .2, u + r * .35, r * .2); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, 'rgba(255,255,255,.55)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(-R, -R, 2 * R, 2 * R); this.wake(); }
      g.restore(); return;
    }
    if (sh) g.translate(0, sh); const filling = this.state === 'filling';
    if (filling) {
      const e = 1 - (1 - this.fill) ** 2, reach = e * 2.3 * R, [hx, hy] = this.hitAt; for (const j of this.order) this.drawShard(g, this.shards[j], j);
      g.setTransform(d, 0, 0, d, x * d, y * d); g.save(); g.beginPath(); for (const s of this.shards) if (s.gone) { s.poly.forEach((p, i) => i ? g.lineTo(p[0] * R, p[1] * R) : g.moveTo(p[0] * R, p[1] * R)); g.closePath(); } g.clip(); g.beginPath(); g.arc(hx * R, hy * R, reach, 0, TAU); g.save(); g.clip(); g.drawImage(this.wholeNew, -R, -R, 2 * R, 2 * R); g.restore(); g.lineWidth = r * .07; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.restore();
      g.globalAlpha = Math.max(0, (this.fill - .55) / .45); g.drawImage(this.wholeNew, -R, -R, 2 * R, 2 * R); g.globalAlpha = 1; return;
    }
    if (this.state === 'gaps' || this.state === 'homing') { g.beginPath(); g.setTransform(d, 0, 0, d, x * d, y * d); this.trace(g, this.rim.map((q, i) => { const a = -Math.PI + i * TAU / this.rim.length; return [q * Math.cos(a), q * Math.sin(a)]; }), R); g.fillStyle = 'rgba(30,6,4,.3)'; g.fill(); }
    for (const j of this.order) this.drawShard(g, this.shards[j], j);
  }
}

export const load = src => new Promise((f, no) => { const i = new Image(); i.onload = () => f(i); i.onerror = no; i.src = src; });
/** Turn mended bytes back into a picture. */
export async function picture(blob) { const u = URL.createObjectURL(blob); try { return await load(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 2000); } }
