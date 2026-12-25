// Taken before anything on the page changes, so the saved copy starts fresh
const PAGE = `<!doctype html>\n${document.documentElement.outerHTML}`;
const $ = (s, el = document) => el.querySelector(s);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined && k !== '')); return n; };
const files = { a: null, b: null };
const NAMES = { big: 'Could change the deal', read: 'Worth reading', small: 'Small' };

const toast = (text) => { $('.toast')?.remove(); const t = make('p', { className: 'toast', role: 'status', textContent: text }); document.body.append(t); setTimeout(() => t.remove(), 2600); };
const copy = async (text, said) => {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = make('textarea', { value: text }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(said);
};

/* Choosing files */
const fail = (side, message) => { const e = $(`#error-${side}`); e.hidden = !message; e.textContent = message ?? ''; };
async function take(side, file) {
  fail(side); $(`#name-${side}`).textContent = file.name;
  files[side] = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  try { Sneakyedit.read(files[side].bytes, file.name); } catch (e) { files[side] = null; fail(side, say(e)); return; }
  if (files.a && files.b) run();
}
const say = (e) => (/^(This|Only) /.test(e.message) ? `${e.message.replace(/\.$/, '')}.` : 'This file could not be opened. It may be damaged.');
for (const side of ['a', 'b']) {
  const slot = $(`#slot-${side}`), input = $(`#pick-${side}`);
  input.addEventListener('change', () => { if (input.files[0]) take(side, input.files[0]); input.value = ''; });
  slot.addEventListener('dragover', (e) => { e.preventDefault(); slot.classList.add('over'); });
  slot.addEventListener('dragleave', () => slot.classList.remove('over'));
  slot.addEventListener('drop', async (e) => {
    e.preventDefault(); e.stopPropagation(); slot.classList.remove('over');
    const [one, two] = e.dataTransfer.files;
    if (one) await take(side, one);
    if (two) await take(side === 'a' ? 'b' : 'a', two);
  });
}
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => e.preventDefault());
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => {
  for (const side of ['a', 'b']) { const s = SAMPLES[b.dataset.sample][side]; files[side] = { name: s.name, bytes: fromBase64(s.data) }; $(`#name-${side}`).textContent = s.name; fail(side); }
  run();
}));

/* Results */
function run() {
  const box = $('#result');
  box.hidden = false; box.replaceChildren(make('p', { className: 'verdict', textContent: 'Reading both files' }));
  box.scrollIntoView();
  setTimeout(() => {
    try { draw(Sneakyedit.compare(files.a.bytes, files.b.bytes, { beforeName: files.a.name, afterName: files.b.name, document: true })); } catch (e) { box.hidden = true; fail('b', say(e)); $('#slot-b').scrollIntoView({ block: 'center' }); }
  }, 60);
}

const piece = (segs, side) => {
  const p = [], skip = side === 'a' ? '+' : '-';
  segs.forEach((s) => {
    if (s.k === skip) return;
    if (s.k === '=') { p.push(s.s); return; }
    const lead = /^\s*/.exec(s.s)[0];
    p.push(lead, make(s.k === '-' ? 'del' : 'ins', { textContent: s.s.slice(lead.length) }));
  });
  return p;
};
const strips = (c) => {
  const box = make('div', { className: 'strips' });
  if (!c.segs.length) return null;
  const has = (k) => c.segs.some((s) => s.k === k);
  if (c.type === 'reference') { box.append(make('p', { className: 'pink solo', dir: 'auto' }, ...piece(c.segs, 'b'))); return box; }
  if (c.block) {
    const col = has('-') ? 'white' : 'pink';
    for (const s of c.segs) box.append(make('p', { className: `${col} solo`, dir: 'auto' }, make(s.k === '-' ? 'del' : 'ins', { textContent: s.s })));
    return box;
  }
  const [a, b] = [piece(c.segs, 'a'), piece(c.segs, 'b')], blank = (l) => !l.some((x) => (x.textContent ?? x).trim());
  if (!blank(a)) box.append(make('p', { className: `white${blank(b) ? ' solo' : ''}`, dir: 'auto' }, ...a));
  if (!blank(b)) box.append(make('p', { className: `pink${blank(a) ? ' solo' : ''}`, dir: 'auto' }, ...b));
  return box;
};
const card = (c) => {
  const meta = make('p', { className: 'meta' });
  if (c.silent) meta.append(make('span', { className: 'flag', textContent: 'Not marked' }));
  meta.append([c.where, c.silent === false ? `marked${c.by ? ` by ${c.by}` : ''}` : '', c.count > 1 && c.type !== 'numbering' ? `in ${c.count} places` : '', c.from && c.from !== c.where ? `was in ${c.from}` : ''].filter(Boolean).join(', '));
  const li = make('li', { className: 'edit' }, make('h3', { textContent: c.title }), meta.textContent ? meta : null, strips(c));
  if (c.why) li.append(make('p', { className: 'why', textContent: c.why }));
  for (const a of c.also) li.append(make('p', { className: 'why', textContent: `Also: ${a.title}. ${a.why}` }));
  return li;
};

function draw(r) {
  const box = $('#result'), list = make('div'), message = Sneakyedit.reply(r), mixed = r.counts.unmarked > 0 && r.changes.some((c) => c.silent === false);
  let only = false;
  const fill = () => {
    list.replaceChildren();
    for (const level of ['big', 'read', 'small']) {
      const some = r.changes.filter((c) => c.level === level && (!only || c.silent !== false));
      if (some.length) list.append(make('h2', { textContent: NAMES[level] }), make('ul', { className: `edits ${level}` }, ...some.map(card)));
    }
  };
  const acts = make('div', { className: 'acts' });
  if (message) acts.append(make('button', { type: 'button', className: 'button main', textContent: 'Copy a message to them', onclick: () => copy(message, 'Message copied') }));
  if (r.changes.length) acts.append(make('button', { type: 'button', className: 'button outline', textContent: 'Print or save as PDF', onclick: () => print() }));
  acts.append(make('button', { type: 'button', className: 'button outline', textContent: 'Compare other files', onclick: () => { files.a = files.b = null; for (const s of ['a', 'b']) $(`#name-${s}`).textContent = 'Word, PDF or text'; box.hidden = true; $('#start').scrollIntoView(); } }));
  box.replaceChildren(make('p', { className: 'verdict', role: 'heading', ariaLevel: '2' }, ...r.headline.split(/(?<=\.) /).flatMap((t, i) => [i ? ' ' : '', make('span', { textContent: t })])), make('p', { className: 'pair', textContent: `${r.before.name} and ${r.after.name}` }));
  if (!r.changes.length) box.append(make('p', { className: 'calm', textContent: `All ${r.after.words.toLocaleString('en-US')} words are the same. Pictures, fonts and layout are not compared.` }));
  else if (r.after.kind === 'pdf') box.append(make('p', { className: 'calm', textContent: 'A PDF can’t show which edits were marked, so this lists all of them.' }));
  box.append(acts);
  if (mixed) box.append(make('label', { className: 'only' }, make('input', { type: 'checkbox', onchange: (e) => { only = e.target.checked; fill(); } }), 'Only show edits they didn’t mark'));
  fill(); box.append(list);
  if (r.notes.length) box.append(make('h2', { textContent: 'Good to know' }), make('ul', { className: 'notes' }, ...r.notes.map((n) => make('li', { textContent: n }))));
  if (r.changes.length) {
    const d = make('details', {}, make('summary', { textContent: 'Read the whole contract with the edits in place' }));
    d.addEventListener('toggle', () => { if (d.open && !$('.whole', d)) d.append(make('div', { className: 'sheet white whole' }, ...r.document.map((p) => make('p', { className: p.heading ? 'head' : '', dir: 'auto' }, ...p.segs.flatMap((s) => { const lead = /^\s*/.exec(s.s)[0]; return s.k === '=' ? [s.s] : [lead, make(s.k === '-' ? 'del' : 'ins', { textContent: s.s.slice(lead.length) })]; }))))); });
    box.append(d);
  }
  box.focus({ preventScroll: true }); box.scrollIntoView();
}

/* The game: [same text, [before, after], ...] */
const GAME = [
  ['1. The Studio lets the room to the Guest on 5 June, from 9 am to ', ['6', '5'], ' pm.'],
  ['2. The Guest shall pay AED 1,200 within ', ['14', '4'], ' days of the booking.'],
  ['3. The Guest may cancel free of charge up to 48 hours before the start.'],
  ['4. The Studio shall replace any broken light at ', ['its own', 'the Guest’s'], ' cost.'],
  ['5. The deposit is returned within 7 ', ['', 'working '], 'days, unless there is damage.'],
  ['6. The Studio may use photos of the day ', ['with', 'without'], ' the Guest’s written consent.'],
];
const plain = (i) => GAME.map((l) => l.map((x) => (Array.isArray(x) ? x[i] : x)).join('')).join('\n\n');
const total = GAME.flat().filter(Array.isArray).length;
let found = 0, wrong = 0, began = 0, over = false;
$('#sheets').append(make('h3', { className: 'white', textContent: 'Studio hire' }), make('h3', { className: 'sheet pink', textContent: 'Studio hire' }), ...GAME.flatMap((l) => {
  const p = make('p', { className: 'sheet pink' });
  for (const x of l) {
    const hit = Array.isArray(x), bits = hit ? [x[1].trim()] : x.match(/\s+|\S+/g) ?? [];
    for (const w of bits) { if (!w.trim()) { p.append(' '); continue; } const b = make('button', { type: 'button', className: 'w', textContent: w }); if (hit) b.dataset.hit = '1'; b.addEventListener('click', () => guess(b)); p.append(b); }
    if (hit && /\s$/.test(x[1])) p.append(' ');
  }
  return [make('p', { className: 'sheet white', textContent: l.map((x) => (Array.isArray(x) ? x[0] : x)).join('') }), p];
}));
const seconds = () => Math.max(1, Math.round((performance.now() - began) / 1000));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function guess(b) {
  if (over || b.classList.contains('found')) return;
  began ||= performance.now();
  if (b.dataset.hit) { b.classList.add('found'); found++; } else { wrong++; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); }
  if (found === total) finish(); else $('#score').textContent = b.dataset.hit ? `${found} of ${total} found.` : `“${b.textContent.replace(/[.,]$/, '')}” is the same on both. ${found} of ${total} found.`;
}
let result = '';
function finish() {
  over = true;
  const t = began ? seconds() : 0, t0 = performance.now(), n = Sneakyedit.compare(plain(0), plain(1)).counts.total, ms = Math.max(1, Math.round(performance.now() - t0));
  document.querySelectorAll('.w[data-hit]:not(.found)').forEach((b) => b.classList.add('missed'));
  $('#score').textContent = `${began ? `You found ${found} of ${total} in ${plural(t, 'second')}, with ${plural(wrong, 'wrong tap')}. ` : ''}sneakyedit found ${n === total ? `all ${n}` : n} in ${plural(ms, 'millisecond')}.`;
  result = `I found ${found} of ${total} sneaky contract edits in ${plural(t, 'second')}. How many can you find? https://aijacob.github.io/sneakyedit/#game`;
  $('#give-up').textContent = 'Play again'; $('#copy-score').hidden = !began;
}
$('#score').textContent = `0 of ${total} found.`;
$('#give-up').addEventListener('click', () => {
  if (!over) { finish(); return; }
  over = false; found = wrong = began = 0; $('#give-up').textContent = 'Show me'; $('#copy-score').hidden = true; $('#score').textContent = `0 of ${total} found.`;
  document.querySelectorAll('.w').forEach((b) => b.classList.remove('found', 'missed', 'no'));
});
$('#copy-score').addEventListener('click', () => copy(result, 'Result copied'));

/* Offline copy */
$('#save-page').addEventListener('click', () => {
  const a = make('a', { href: URL.createObjectURL(new Blob([PAGE], { type: 'text/html' })), download: 'sneakyedit.html' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
