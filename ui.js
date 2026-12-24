// Small shared parts: the squares, saving files, a zip without compression, and sound.
/** One column per piece, one row per spot. A row with fewer than `need` good squares can't be mended. */
export function squares(canvas, { blocks, need, gone = [], pick = -1 }) {
  const b = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!b.width || !blocks.length) return; const w = canvas.width = Math.round(b.width * d), h = canvas.height = Math.round(b.height * d), g = canvas.getContext('2d');
  const n = blocks.length, S = blocks[0].length, cw = w / n, ch = h / S, gx = Math.min(3 * d, cw * .2), gy = ch > 4 * d ? d : 0;
  for (let s = 0; s < S; s++) { let good = 0; for (let i = 0; i < n; i++) if (blocks[i][s] && !gone[i]) good++; const y = s * ch;
    if (good < need) { g.fillStyle = '#ebb84f'; g.fillRect(0, y - gy, w, ch + gy); }
    for (let i = 0; i < n; i++) { if (gone[i]) { g.fillStyle = 'rgba(246,247,242,.09)'; } else if (!blocks[i][s]) g.fillStyle = '#c3402f'; else g.fillStyle = i < need ? '#f6f7f2' : '#86cabf'; if (good < need && gone[i]) continue; g.fillRect(i * cw + gx / 2, y, cw - gx, ch - gy); } }
  if (pick >= 0) { g.lineWidth = 3 * d; g.strokeStyle = '#ebb84f'; g.strokeRect(pick * cw + 1.5 * d, 1.5 * d, cw - 3 * d, h - 3 * d); }
}
export const space = n => n < 1000 ? n + ' bytes' : n < 1e6 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + ' KB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB';
export function save(bytes, name) { const u = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes])), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
let T; const crc = b => { if (!T) T = Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ i >>> 1 : i >>> 1; return i; }); let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
/** files: [name, bytes] pairs. */
export function zip(files) {
  const parts = [], dir = []; let at = 0; const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  for (const [name, b] of files) { const n = new TextEncoder().encode(name), c = crc(b), head = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const w2 = x => { v.setUint16(o, x, true); o += 2; }, w4 = x => { v.setUint32(o, x, true); o += 4; }; w4(sig); if (extra) w2(20); w2(20); w2(0x800); w2(0); w2(time); w2(day); w4(c); w4(b.length); w4(b.length); w2(n.length); w2(0); if (extra) { w2(0); w2(0); w2(0); w4(0); w4(at); } return v.buffer; };
    dir.push(head(0x02014b50, true), n); parts.push(head(0x04034b50), n, b); at += 30 + n.length + b.length; }
  const size = dir.reduce((s, x) => s + (x.byteLength), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true); return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
let ac = null; export const sound = { on: false,
  ping(f, v, len) { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); },
  clink(v = .5, rad = 60) { if (!this.on) return; const f = 2600 * Math.sqrt(60 / Math.max(14, rad)) * (.8 + Math.random() * .5); for (const [m, a] of [[1, .05], [2.32, .03], [4.1, .015]]) this.ping(f * m, a * v, .12 + .16 * v / m); },
  smash() { if (!this.on) return; const n = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate), x = n.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 5; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = n; q.type = 'highpass'; q.frequency.value = 1400; g.gain.value = .35; s.connect(q).connect(g).connect(ac.destination); s.start(); for (let i = 0; i < 9; i++) this.clink(1, 20 + Math.random() * 90); },
  toggle() { this.on = !this.on; if (this.on) { ac = ac || new AudioContext(); ac.resume(); this.clink(1, 50); } return this.on; } };
