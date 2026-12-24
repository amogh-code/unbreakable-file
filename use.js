const $ = id => document.getElementById(id), START = `const recipe = 'Ajji\\'s rasam: tamarind, pepper, patience.';

const set = await Unbreakable.smash(recipe, {
  pieces: 14, lose: 6
});
show('one piece', set.pieces[0].length, 'bytes');

// lose six
const left = set.pieces.slice(6);

// and damage one more. What happens?
left[0][228] ^= 255;

const report = await Unbreakable.look(left);
show(report.files[0]);

try {
  const back = await Unbreakable.mend(left);
  show(back.say, back.text());
} catch (error) {
  show(error.code, '|', error.message);
}`;
$('code').value = START; $('run').disabled = false; $('reset').onclick = () => { $('code').value = START; $('out').textContent = 'Press Run.'; };
const word = x => typeof x === 'string' ? x : x instanceof Uint8Array ? `[${x.length} bytes]` : JSON.stringify(x, (k, v) => v instanceof Uint8Array ? `[${v.length} bytes]` : k === 'blocks' ? `[${v.length} x ${v[0].length} squares]` : v, 1).replace(/\[\s+([\d,\s]+?)\s+\]/g, (_, a) => '[' + a.replace(/\s+/g, ' ') + ']');
$('run').onclick = async () => { const out = $('out'); out.textContent = ''; const show = (...a) => { out.textContent += a.map(word).join(' ') + '\n\n'; }; $('run').disabled = true;
  try { await new (Object.getPrototypeOf(async () => {}).constructor)('show', 'Unbreakable', $('code').value)(show, window.Unbreakable); if (!out.textContent) out.textContent = 'It ran. Use show(…) to see something.'; } catch (e) { show(e.name + ': ' + e.message); } $('run').disabled = false; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('paste').textContent); $('copy').textContent = 'Copied'; } catch (e) { getSelection().selectAllChildren($('paste')); $('copy').textContent = 'Selected, now copy'; } setTimeout(() => { $('copy').textContent = 'Copy'; }, 1800); };
