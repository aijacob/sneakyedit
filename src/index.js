// sneakyedit: what changed between the file you sent and the file that came back?
import { read, EXTENSIONS } from './read.js';
import { operations, likeness, isStop } from './diff.js';
import { explain, partiesIn, riskOf, LEVELS } from './explain.js';
import { quantities, textOf } from './quantity.js';
import { INVISIBLE, cleanLabel } from './tokens.js';

export { read, EXTENSIONS, LEVELS };

const wordsIn = (toks) => toks.reduce((n, t) => n + (t.kind !== 'p'), 0);
const live = (p) => p.toks.filter((t) => !t.hide && t.mark?.type !== 'del');

/** PDF lines break words in two. Join them again when either file knows the whole word. */
const joinWraps = (docs) => {
  const known = new Set();
  for (const d of docs) for (const p of d.paras) for (const t of p.toks) if (t.kind === 'w') known.add(t.k);
  for (const d of docs) if (d.kind === 'pdf') for (const p of d.paras) {
    for (let i = 1; i + 1 < p.toks.length; i++) {
      const [a, dash, b] = [p.toks[i - 1], p.toks[i], p.toks[i + 1]];
      if (dash.k !== '-' || !b.wrap || dash.sp || a.kind !== 'w' || b.kind !== 'w') { if (dash.k === '-' && b.wrap && !dash.sp) b.sp = false; continue; }
      b.sp = false;
      if (known.has(a.k + b.k)) p.toks.splice(i - 1, 3, { ...a, t: a.t + b.t, k: a.k + b.k });
    }
  }
};

const headingOf = (p) => {
  const body = live(p).filter((t) => !t.label);
  if (!body.length || (p.cell && !p.heading)) return '';
  const end = body.findIndex((t) => /^[.:]$/.test(t.k));
  if (p.heading || (p.label && end < 0 && wordsIn(body) <= 8 && !/^[;,]$/.test(body.at(-1).k)) || (end < 0 && wordsIn(body) <= 8 && !body.some((t) => t.kind === 'n') && body.filter((t) => t.kind === 'w' && !isStop(t)).every((t) => /^\p{Lu}/u.test(t.t)) && !/[;,.]$/.test(body.at(-1).k))) return textOf(body);
  if (end > 0 && end <= 7 && body.length > end + 3 && body.slice(0, end).every((t) => t.kind === 'w' ? isStop(t) || /^\p{Lu}/u.test(t.t) : /^[&,/-]$/.test(t.k))) return textOf(body.slice(0, end));
  return '';
};

/** Clause number and heading for every paragraph. */
const places = (doc) => {
  const out = [];
  let label = '', heading = '', own = false;
  for (const p of doc.paras) {
    const h = headingOf(p), l = cleanLabel(p.label ?? '');
    if (l) { if (/^\d/.test(l) || !label) label = l; else { const base = label.split(' ')[0]; label = /^\d/.test(base) ? `${base} (${l})` : l; } own = true; }
    if (h) { heading = h; if (!l) { label = ''; own = false; } }
    out[p.i] = { label: own ? label : '', heading: heading.length > 70 ? `${heading.slice(0, 69)}\u2026` : heading, page: p.page, section: p.section };
  }
  return out;
};
const nameOf = (x) => {
  if (!x) return '';
  if (x.section === 'note') return 'Footnote';
  if (x.section === 'margin') return 'Header or footer';
  if (x.section === 'field') return 'Form field';
  return [x.label && `Clause ${x.label}`, x.heading].filter(Boolean).join(', ') || (x.page ? `Page ${x.page}` : 'Start of the document');
};

const breaks = (o, n) => { const t = o.b ?? o.a, u = n && (n.b ?? n.a); return !u || (o.b && n.b ? o.b.p !== n.b.p : o.a && n.a ? o.a.p !== n.a.p : false) || (/^[.;]$/.test(t.k) && u.sp && !/^\p{Ll}/u.test(u.t)); };

/** The sentence around ops[s..e), as { ops, before, after } */
const sentence = (ops, s, e) => {
  let a = s, b = e;
  while (a > 0 && s - a < 90 && !breaks(ops[a - 1], ops[a])) a--;
  while (b < ops.length && b - e < 90 && !breaks(ops[b - 1], ops[b])) b++;
  const part = ops.slice(a, b), hit = (o) => part.indexOf(o) >= s - a && part.indexOf(o) < e - a;
  const before = [], after = [];
  part.forEach((o, i) => { const h = i >= s - a && i < e - a && o.op !== '='; if (o.a && o.op !== '+') before.push({ ...o.a, hit: h }); if (o.b && o.op !== '-') after.push({ ...o.b, hit: h }); });
  void hit;
  return { ops: part, before, after, at: s - a, to: e - a };
};

/** Turn operations into runs of text to show: [['=', 'text'], ['-', 'old'], ['+', 'new']] */
export const segments = (ops) => {
  const out = [], list = [];
  for (let i = 0; i < ops.length;) { let j = i; if (ops[i].op === '=') { while (j < ops.length && ops[j].op === '=') j++; list.push(...ops.slice(i, j)); } else { while (j < ops.length && ops[j].op !== '=') j++; const run = ops.slice(i, j); list.push(...run.filter((o) => o.op === '-'), ...run.filter((o) => o.op === '+')); } i = j; }
  let last = null, prev = null;
  for (const o of list) {
    const t = o.op === '-' ? o.a : o.b ?? o.a, silent = o.op !== '=' && !o.mark;
    const text = ((t.sp || (prev && t.p !== prev.p && (o.op !== '=' || prev.op !== o.op) && !(prev.op !== o.op && o.op === '+'))) && last ? ' ' : '') + t.t;
    prev = { p: t.p, op: o.op };
    if (last && last[0] === o.op && last[2] === silent) last[1] += text;
    else { out.push(last = [o.op, text, silent]); }
  }
  // Keep spaces outside the marked parts
  return out.map(([k, s, silent], i) => ({ k, s: i ? s : s.trimStart(), ...(k === '=' ? {} : { silent }) }));
};
const trim = (segs, max = 150) => segs.map((x, i) => {
  if (x.k !== '=' || x.s.length <= max) return x;
  if (i === 0) return { ...x, s: `\u2026${x.s.slice(-max).replace(/^\S*\s/, '')}` };
  if (i === segs.length - 1) return { ...x, s: `${x.s.slice(0, max).replace(/\s\S*$/, '')}\u2026` };
  return x;
});

export function compare(before, after, opts = {}) {
  const old = read(before, opts.beforeName), now = read(after, opts.afterName);
  joinWraps([old, now]);
  const sameKind = old.kind === now.kind, canMark = now.kind === 'docx' || now.kind === 'odt';
  const pick = (d) => d.paras.filter((p) => p.section !== 'margin').flatMap((p) => p.toks.filter((t) => !t.hide && !t.foot).map((t) => { t.p = p.i; return t; }));
  const A = pick(old).filter((t) => t.mark?.type !== 'del'), B = pick(now);
  const ops = operations(A, B), changes = [], notes = [];
  const pa = places(old), pb = places(now);
  const totalA = new Map(), totalB = new Map();
  for (const t of A) totalA.set(t.p, (totalA.get(t.p) ?? 0) + 1);
  for (const t of B) if (t.mark?.type !== 'del') totalB.set(t.p, (totalB.get(t.p) ?? 0) + 1);

  // Names of the parties, and names that were swapped everywhere
  const parties = new Set([...partiesIn(old.paras), ...partiesIn(now.paras)]);
  const count = (T) => { const m = new Map(); for (const t of T) if (t.mark?.type !== 'del') { const k = t.k.replace(/'s$/, ''); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const ca = count(A), cb = count(B);
  const renamed = (x, y) => (ca.get(x) ?? 0) >= 3 && !cb.get(x) && !ca.get(y) && (cb.get(y) ?? 0) >= 3;

  const marginA = old.paras.filter((p) => p.section === 'margin').map((p) => textOf(live(p))), marginB = now.paras.filter((p) => p.section === 'margin').map((p) => textOf(live(p)));
  const flat = (s) => s.toLowerCase().replace(/[\p{Nd}#]+/gu, '#').replace(/[^\p{L}#]+/gu, '');
  const isMargin = (toks, list) => { const f = flat(textOf(toks)); return !!f && list.some((m) => flat(m) === f); };

  const push = (c) => { changes.push(c); return c; };
  const statusOf = (list) => { const marks = list.filter((o) => o.op !== '=').map((o) => o.mark); return !canMark ? null : marks.some((m) => !m); };
  const whoOf = (list) => [...new Set(list.map((o) => o.mark?.by).filter(Boolean))].join(', ');
  const placeOf = (o) => (o.b ? pb[o.b.p] : pa[o.a.p]);

  const edit = (src, s, e, extra = {}) => {
    const c = sentence(src, s, e), own = src.slice(s, e).filter((o) => o.op !== '=');
    const nearest = src.slice(s, e).find((o) => o.b) ?? src.slice(Math.max(0, s - 1), s).find((o) => o.b) ?? src[e] ?? src[s];
    const place = placeOf(nearest.b ? nearest : own[0]) ?? placeOf(own[0]);
    const labels = own.every((o) => (o.a ?? o.b).label || (o.a ?? o.b).kind === 'p') && own.some((o) => (o.a ?? o.b).label);
    if (labels) return push({ type: 'numbering', level: 'small', title: 'A clause number changed', why: '', also: [], silent: statusOf(own), by: whoOf(own), where: nameOf(place), page: place?.page, segs: trim(segments(c.ops)), order: changes.length });
    const strip = (l) => l.filter((t) => !t.label);
    const dn = own.filter((o) => o.op === '-').map((o) => o.a.k.replace(/'s$/, '')), pn = own.filter((o) => o.op === '+').map((o) => o.b.k.replace(/'s$/, ''));
    let reasons;
    if (dn.length === 1 && pn.length === 1 && renamed(dn[0], pn[0])) reasons = [{ level: 'small', title: `\u201c${dn[0]}\u201d was renamed \u201c${pn[0]}\u201d everywhere`, why: 'The old name is gone from the whole document.' }];
    else reasons = explain({ before: strip(c.before), after: strip(c.after), parties, heading: place?.heading ?? '' });
    const [first, ...rest] = reasons;
    return push({ type: 'edit', level: first.level, title: first.title, why: first.why, also: rest.map(({ title, why }) => ({ title, why })), silent: statusOf(own), by: whoOf(own), where: nameOf(place), page: place?.page, segs: trim(segments(c.ops)), order: changes.length, ...extra });
  };

  // Group neighbouring edits
  const hunks = [];
  for (let i = 0; i < ops.length; i++) {
    if (ops[i].op === '=') continue;
    let e = i;
    while (e < ops.length && ops[e].op !== '=') e++;
    const last = hunks.at(-1), silent = ops.slice(i, e).some((o) => !o.mark);
    const between = last ? ops.slice(last.e, i) : [];
    if (last && last.silent === silent && between.length <= 2 && between.every((o) => !/^[.;]$/.test(o.a.k)) && between[0].b.p === (ops[i].b ?? between[0].b).p && between[0].a.p === (ops[i].a ?? between[0].a).p && ops[last.s].op !== undefined && sameParas(ops, last, between)) last.e = e;
    else hunks.push({ s: i, e, silent });
    i = e - 1;
  }

  // Two or more edits that rewrite most of one sentence read better as one
  for (let i = 1; i < hunks.length; i++) {
    const x = hunks[i - 1], y = hunks[i];
    if (x.silent !== y.silent || y.s - x.e > 60) continue;
    const c = sentence(ops, x.s, y.e), paras = new Set(c.ops.filter((o) => o.b).map((o) => o.b.p));
    if (paras.size > 1 || ops.slice(x.s, y.e).some((o, n, l) => n && breaks(l[n - 1], o))) continue;
    const words = (l) => l.filter((o) => (o.a ?? o.b).kind !== 'p').length, own = ops.slice(x.s, y.e).filter((o) => o.op !== '='), still = c.ops.filter((o) => o.op === '=' && o.a.kind !== 'p').length;
    if (words(own) >= 8 && words(own) / (words(own) + still) > 0.55) { x.e = y.e; hunks.splice(i--, 1); }
  }

  const removed = [], added = [], edits = [];
  for (const h of hunks) {
    const part = ops.slice(h.s, h.e), del = new Map(), ins = new Map();
    for (const o of part) if (o.op === '-') del.set(o.a.p, (del.get(o.a.p) ?? 0) + 1); else if (o.op === '+') ins.set(o.b.p, (ins.get(o.b.p) ?? 0) + 1);
    const wholeA = [...del].filter(([p, n]) => n === totalA.get(p)).map(([p]) => p), wholeB = [...ins].filter(([p, n]) => n === totalB.get(p)).map(([p]) => p);
    const all = [...wholeA, ...wholeB].length === del.size + ins.size;
    // One short line replaced by another, such as a cell in a table
    if (all && wholeA.length === wholeB.length && wholeA.every((p, i) => totalA.get(p) <= 14 && totalB.get(wholeB[i]) <= 14)) {
      wholeA.forEach((p, i) => { const sub = part.filter((o) => (o.op === '-' ? o.a.p === p : o.op === '+' && o.b.p === wholeB[i])); edits.push({ src: sub, s: 0, e: sub.length }); });
      continue;
    }
    if (!wholeA.length && !wholeB.length && del.size <= 1 && ins.size <= 1) { edits.push({ src: ops, s: h.s, e: h.e }); continue; }
    for (const p of wholeA) removed.push({ p, whole: true, ops: part.filter((o) => o.op === '-' && o.a.p === p) });
    for (const p of wholeB) added.push({ p, whole: true, ops: part.filter((o) => o.op === '+' && o.b.p === p) });
    // What is left are pieces of paragraphs
    const restA = [...del.keys()].filter((p) => !wholeA.includes(p)), restB = [...ins.keys()].filter((p) => !wholeB.includes(p));
    for (let i = 0; i < Math.max(restA.length, restB.length); i++) {
      const idx = [];
      for (let q = h.s; q < h.e; q++) { const o = ops[q]; if ((o.op === '-' && o.a.p === restA[i]) || (o.op === '+' && o.b.p === restB[i])) idx.push(q); }
      if (!idx.length) continue;
      if (idx.at(-1) - idx[0] === idx.length - 1) edits.push({ src: ops, s: idx[0], e: idx.at(-1) + 1 });
      else { const sub = idx.map((q) => ops[q]); edits.push({ src: sub, s: 0, e: sub.length }); }
    }
  }

  // Long pieces that vanish in one place and turn up in another have moved
  const pieces = (op, list) => { for (let i = edits.length - 1; i >= 0; i--) { const x = edits[i], own = x.src.slice(x.s, x.e); if (own.every((o) => o.op === op) && wordsIn(own.map((o) => o.a ?? o.b)) >= 8) { list.push({ p: (own[0].a ?? own[0].b).p, whole: false, ops: own, back: x }); edits.splice(i, 1); } } };
  pieces('-', removed); pieces('+', added);
  const toksOf = (x) => x.ops.map((o) => o.a ?? o.b), bodyOf = (x) => toksOf(x).filter((t) => !t.label);
  const pairs = [];
  removed.forEach((r) => added.forEach((d) => { const a = bodyOf(r), b = bodyOf(d), n = Math.min(wordsIn(a), wordsIn(b)); if (n < 3 || Math.min(a.length, b.length) / Math.max(a.length, b.length) < 0.4) return; const v = likeness(a, b); if (v >= (n >= 8 ? 0.6 : 1)) pairs.push({ r, d, v }); }));
  pairs.sort((x, y) => y.v - x.v);
  for (const { r, d } of pairs) {
    if (r.gone || d.gone) continue;
    r.gone = d.gone = true;
    const inner = operations(bodyOf(r), bodyOf(d).map((t) => ({ ...t, mark: null })));
    const tracked = [...r.ops, ...d.ops].every((o) => o.mark), dirty = inner.some((o) => o.op !== '=');
    if (tracked) for (const o of inner) if (o.op !== '=') o.mark = d.ops[0].mark;
    // A footnote sits at the bottom of a PDF page but at the end of a Word file. That is not a move.
    const layout = !sameKind && !dirty;
    if (!layout) push({ type: 'moved', level: 'small', title: dirty ? 'A clause was moved and changed' : 'A clause was moved', why: dirty ? 'Moving a clause makes an edit inside it easy to miss.' : 'The words are the same. The order rarely matters.', also: [], silent: canMark ? !tracked : null, by: whoOf(d.ops), where: nameOf(pb[d.p]), page: pb[d.p]?.page, from: nameOf(pa[r.p]), segs: trim(segments(inner), 220), order: changes.length });
    if (dirty) for (let i = 0; i < inner.length; i++) { if (inner[i].op === '=') continue; let e = i; for (;;) { while (e < inner.length && inner[e].op !== '=') e++; let n = e; while (n < inner.length && n - e <= 2 && inner[n].op === '=' && !/^[.;]$/.test(inner[n].a.k)) n++; if (n < inner.length && inner[n].op !== '=') e = n; else break; } edit(inner, i, e, { moved: true }); i = e; }
  }

  for (const x of edits) {
    const own = x.src.slice(x.s, x.e).filter((o) => o.op !== '=');
    if (!sameKind) { // page furniture and layout leftovers, only between different formats
      const d = own.filter((o) => o.op === '-').map((o) => o.a), i = own.filter((o) => o.op === '+').map((o) => o.b);
      if (d.length && !i.length && isMargin(d, marginB)) continue;
      if (i.length && !d.length && isMargin(i, marginA)) continue;
      if (own.every((o) => (o.a ?? o.b).label)) continue;
      const nextTo = x.src[x.e];
      if (own.length === 1 && i.length === 1 && i[0].kind === 'n' && nextTo?.a && old.paras[nextTo.a.p].section === 'note') continue; // the number in front of a footnote
      if (own.length === 1 && d.length === 1 && d[0].kind === 'n' && nextTo?.b && now.paras[nextTo.b.p].section === 'note') continue;
      if (own.every((o) => o.op === '+' && o.b.k === '-')) continue;
    }
    edit(x.src, x.s, x.e);
  }

  // Whole clauses that came or went, with their heading and sub-points in one entry
  const clauses = (list, op, place, total) => {
    const rest = list.filter((x) => !x.gone).sort((x, y) => x.p - y.p || 0), groups = [];
    const doc = op === '-' ? old : now;
    for (const x of rest) {
      if (!sameKind && isMargin(bodyOf(x), op === '-' ? marginB : marginA)) continue;
      const p = doc.paras[x.p], g = groups.at(-1), lbl = cleanLabel(p.label ?? '');
      const head = x.whole && !!headingOf(p) && wordsIn(bodyOf(x)) <= 8;
      const follows = g && x.whole && g.whole && x.p === g.end + 1 && (g.onlyHead || !lbl || (!/^\d/.test(lbl) && /^\d/.test(g.label)) || (g.label && lbl.startsWith(`${g.label}.`))) && !(head && !g.onlyHead && !lbl.startsWith(`${g.label || '~'}.`));
      if (follows) { g.items.push(x); g.end = x.p; g.onlyHead &&= head; } else groups.push({ items: [x], end: x.p, whole: x.whole, label: lbl, onlyHead: head, start: x.p });
    }
    for (const g of groups) {
      const own = g.items.flatMap((x) => x.ops), text = textOf(own.map((o) => o.a ?? o.b).filter((t) => !t.label)), n = wordsIn(own.map((o) => o.a ?? o.b));
      if (!text) continue;
      const head = g.whole ? headingOf(doc.paras[g.start]) : '', risk = riskOf(`${head} ${text}`), verb = op === '-' ? 'removed' : 'added';
      const what = g.whole ? (n > 8 ? 'clause' : 'line') : 'sentence';
      push({
        type: verb, level: risk && n > 5 ? 'big' : n > 2 ? 'read' : 'small',
        title: head && n > 8 ? `The clause \u201c${head.length > 60 ? `${head.slice(0, 59)}\u2026` : head}\u201d was ${verb}` : n <= 6 && text.length < 60 ? `\u201c${text.replace(/[.;,]+$/, '')}\u201d was ${verb}` : `A ${what}${risk ? ` about ${risk}` : ''} was ${verb}`,
        why: '', also: [], silent: statusOf(own), by: whoOf(own), where: nameOf(place[g.start]), page: place[g.start]?.page,
        segs: g.items.map((x) => ({ k: op, s: textOf(toksOf(x)), silent: x.ops.some((o) => !o.mark) })), block: true, order: changes.length,
      });
    }
  };
  clauses(removed, '-', pa, totalA);
  clauses(added, '+', pb, totalB);

  // Headers and footers
  if (sameKind) {
    const lost = marginA.filter((m) => !marginB.includes(m)), came = marginB.filter((m) => !marginA.includes(m));
    for (let i = 0; i < Math.max(new Set(lost).size, new Set(came).size); i++) {
      const x = [...new Set(lost)][i], y = [...new Set(came)][i];
      if ((x && y && flat(x) === flat(y) && x.replace(/\D/g, '') === y.replace(/\D/g, '')) || (now.kind === 'pdf' && ((x && isIn(ops, 'a', x)) || (y && isIn(ops, 'b', y))))) continue;
      push({ type: 'margin', level: 'read', title: 'The header or footer changed', why: '', also: [], silent: canMark ? !now.paras.some((p) => p.section === 'margin' && p.toks.some((t) => t.mark)) : null, by: '', where: 'Header or footer', segs: [...(x ? [{ k: '-', s: x, silent: true }] : []), ...(y ? [{ k: '+', s: ` ${y}`, silent: true }] : [])], order: changes.length });
    }
  }

  // Things you cannot see on the page
  const hiddenIn = (d) => (d.hiddenText ? d.hiddenText.map((h) => h.text) : d.paras.map((p) => textOf(p.toks.filter((t) => t.hide && t.mark?.type !== 'del'))).filter((s) => /\p{L}{2}/u.test(s)));
  const had = new Set(hiddenIn(old));
  const secret = hiddenIn(now).filter((s) => !had.has(s));
  if (secret.length) push({ type: 'trap', level: 'big', title: 'There is hidden text in the file', why: 'You can\u2019t see it on the page, but AI tools and search will read it.', also: [], silent: true, by: '', where: '', segs: secret.slice(0, 5).map((s) => ({ k: '+', s, silent: true })), block: true, order: -1 });
  const ghosts = (T) => T.filter((t) => t.mark?.type !== 'del' && /\p{Script=Latin}/u.test(t.t) && t.t.search(INVISIBLE) >= 0);
  const g = ghosts(B);
  INVISIBLE.lastIndex = 0;
  if (g.length > ghosts(A).length) push({ type: 'trap', level: 'read', title: `Invisible characters sit inside ${g.length === 1 ? 'one word' : `${g.length} words`}`, why: 'Searching for these words will not find them.', also: [], silent: true, by: '', where: '', segs: g.slice(0, 6).map((t, i) => ({ k: '+', s: (i ? ', ' : '') + t.t.replace(INVISIBLE, '\u00b7'), silent: true })), order: changes.length });
  if (sameKind && now.kind !== 'pdf') {
    const came = [...now.media].filter((m) => !old.media.has(m)).length, went = [...old.media].filter((m) => !now.media.has(m)).length;
    if (came || went) push({ type: 'picture', level: 'read', title: came && went ? 'A picture was replaced' : came ? 'A picture was added' : 'A picture was removed', why: 'Look at the pictures yourself. Text inside them can\u2019t be compared.', also: [], silent: true, by: '', where: '', segs: [], order: changes.length });
  }

  // "See clause 7.2" that now lands on a different clause
  const home = new Map(), votes = new Map();
  for (const o of ops) if (o.op === '=') { const k = `${o.a.p}|${o.b.p}`; votes.set(k, (votes.get(k) ?? 0) + 1); }
  for (const [k, n] of [...votes].sort((x, y) => x[1] - y[1])) { const [x, y] = k.split('|').map(Number); if (n >= 2) home.set(x, y); }
  const index = (d) => { const m = new Map(); for (const p of d.paras) { const l = cleanLabel(p.label ?? ''); if (/^\d/.test(l)) m.set(l, m.has(l) ? null : p.i); } return m; };
  const ia = index(old), ib = index(now), said = new Set();
  if (ia.size > 2 && ib.size > 2) for (let i = 1; i < ops.length; i++) {
    const o = ops[i], w = ops[i - 1];
    if (o.op !== '=' || w.op !== '=' || o.a.kind !== 'n' || !/^(clause|section|article|paragraph)s?$/i.test(w.a.k)) continue;
    const to = cleanLabel(o.a.t), x = ia.get(to), y = ib.get(to);
    if (x === undefined || x === null || y === null || (y !== undefined && home.get(x) === y) || said.has(`${to}|${o.b.p}`)) continue;
    if (y !== undefined && !home.has(x) && likeness(live(old.paras[x]), live(now.paras[y])) > 0.5) continue;
    said.add(`${to}|${o.b.p}`);
    const name = (d, i2) => { const t = (headingOf(d.paras[i2]) || textOf(live(d.paras[i2]).filter((q) => !q.label))).replace(/[.;:,]+$/, ''); return t.length > 60 ? `${t.slice(0, 59)}\u2026` : t; };
    const c = sentence(ops, i, i + 1);
    push({ type: 'reference', level: 'big', title: y === undefined ? `This still points to ${w.a.t.toLowerCase()} ${to}, which no longer exists` : `${w.a.t[0].toUpperCase()}${w.a.t.slice(1).toLowerCase()} ${to} now means something else`, why: y === undefined ? `It used to be: ${name(old, x)}.` : `It was \u201c${name(old, x)}\u201d. Now it is \u201c${name(now, y)}\u201d. The words here are the same, but they lead somewhere new.`, also: [], silent: canMark ? true : null, by: '', where: nameOf(pb[o.b.p]), page: pb[o.b.p]?.page, segs: trim(segments(c.ops)), order: changes.length });
  }

  // The same edit in many places is one edit
  const groups = new Map(), list = [];
  for (const c of changes) {
    const own = c.segs.filter((x) => x.k !== '='), key = c.type === 'numbering' ? `n|${c.silent}` : c.type === 'edit' && own.length <= 2 ? `${c.title}|${own.map((x) => x.k + x.s.trim()).join('|')}|${c.silent}|${!!c.moved}` : null;
    const g0 = key && groups.get(key);
    if (g0) { g0.count++; g0.places.push(c.where); g0.more.push(c.segs); continue; }
    const n = { ...c, count: 1, places: [c.where], more: [] };
    if (key) groups.set(key, n);
    list.push(n);
  }
  for (const c of list) if (c.type === 'numbering' && c.count > 1) { c.title = `${c.count} clause numbers changed`; c.why = 'Usually because a clause was added or removed before them.'; }
  list.sort((x, y) => LEVELS.indexOf(x.level) - LEVELS.indexOf(y.level) || (y.silent === true) - (x.silent === true) || x.order - y.order);
  list.forEach((c, i) => { c.id = i + 1; delete c.order; });

  // Worth knowing, but not edits
  const seen = new Set(changes.flatMap((c) => [c.title, ...c.also.map((a) => a.title)]));
  for (const p of now.paras) for (const x of quantities(live(p))) if (x.words !== null && x.words !== undefined && x.words !== x.value && x.kind !== 'date') {
    const s = `The words say ${x.words.toLocaleString('en-US')}, the figure says ${x.value.toLocaleString('en-US')}`;
    if (!seen.has(s)) { seen.add(s); notes.push(`${nameOf(pb[p.i])}: ${s[0].toLowerCase()}${s.slice(1)}. This was already in your version.`); }
  }
  if (now.savedBy) notes.push(`The file that came back was last saved by ${now.savedBy}${/^\d{4}-\d\d-\d\d/.test(now.savedOn) ? ` on ${new Date(now.savedOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : ''}.`);
  if (old.tracking && canMark && !now.tracking && list.some((c) => c.silent)) notes.unshift('Track changes was switched on when you sent the file. It was off when the file came back.');
  if (old.savedOn && now.savedOn && Date.parse(old.savedOn) > Date.parse(now.savedOn) + 6e4) notes.unshift('The first file is newer than the second. You may have them the wrong way round.');
  for (const [d, n] of [[old, 'you sent'], [now, 'that came back']]) {
    if (d.scanned) notes.unshift(`The file ${n} is a scan. Its text was guessed by a scanner, so some differences may be reading mistakes.`);
    if (d.unread) notes.unshift(`Some letters in the file ${n} could not be read because of its fonts. Check that file by eye.`);
    if (d.partial) notes.unshift(`The file ${n} is too large. Only the part before page ${d.partial} was compared.`);
  }

  // Shifted numbers and the references they break follow from other edits, so they are listed but not counted
  const real = list.filter((c) => c.type !== 'numbering' && c.type !== 'reference');
  const total = real.reduce((n, c) => n + c.count, 0), unmarked = real.filter((c) => c.silent).reduce((n, c) => n + c.count, 0);
  const report = {
    before: { name: opts.beforeName ?? '', kind: old.kind, words: wordsIn(A) }, after: { name: opts.afterName ?? '', kind: now.kind, words: wordsIn(B.filter((t) => t.mark?.type !== 'del')), marked: now.tracked, authors: now.authors },
    changes: list, notes, counts: { total, unmarked: canMark ? unmarked : null, ...Object.fromEntries(LEVELS.map((l) => [l, list.filter((c) => c.level === l).length])) }, canMark,
  };
  report.headline = headline(report);
  if (opts.document) report.document = fullText(ops, old, now);
  return report;
}

const sameParas = (ops, last, between) => { const x = ops.slice(last.s, last.e).findLast((o) => o.a), y = ops.slice(last.s, last.e).findLast((o) => o.b); return (!x || x.a.p === between[0].a.p) && (!y || y.b.p === between[0].b.p); };
const isIn = (ops, side, text) => { const words = text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim(); return ops.map((o) => o[side]?.k ?? '').join(' ').toLowerCase().includes(words); };

const headline = (r) => {
  const { total, unmarked } = r.counts;
  if (!total) return r.changes.length ? 'Only clause numbers changed.' : 'Nothing changed.';
  const n = `${total} change${total === 1 ? '' : 's'}.`;
  if (!r.canMark) return n;
  if (!unmarked) return `${n} ${total === 1 ? 'It is' : 'All of them are'} marked.`;
  if (unmarked === total) return `${n} ${total === 1 ? 'It isn\u2019t' : 'None of them are'} marked.`;
  return `${n} ${unmarked === 1 ? 'One isn\u2019t' : `${unmarked} aren\u2019t`} marked.`;
};

/** The whole document with the edits in place, one entry per paragraph. */
const fullText = (ops, old, now) => {
  const out = [];
  let cur = null, key = null;
  for (const o of ops) {
    const k = o.op === '-' ? null : o.b.p;
    if (!cur || (k !== null && key !== null && k !== key) || (o.op === '-' && cur.lastA !== undefined && o.a.p !== cur.lastA)) { cur = { ops: [] }; out.push(cur); key = k; }
    if (key === null) key = k;
    if (o.a) cur.lastA = o.a.p;
    cur.ops.push(o);
  }
  return out.map((p) => ({ heading: p.ops.some((o) => (o.b ? now.paras[o.b.p].heading : old.paras[o.a.p].heading)), segs: segments(p.ops) }));
};

/** A message to the other side about the edits they did not mention. */
export function reply(report) {
  const list = report.changes.filter((c) => c.level !== 'small' && c.silent !== false);
  if (!list.length) return '';
  const marked = report.canMark, one = list.length === 1;
  const lines = list.map((c, i) => `${i + 1}. ${c.where ? `${c.where}: ` : ''}${c.title}${c.count > 1 ? ` (in ${c.count} places)` : ''}.`);
  return `Hi,\n\nThank you for sending this back. I compared it with the version I sent you and found ${one ? 'a change' : 'some changes'} that ${marked ? `${one ? 'isn\u2019t' : 'aren\u2019t'} marked` : 'I\u2019d like to ask about'}:\n\n${lines.join('\n')}\n\nCould you tell me why ${one ? 'this' : 'these'} changed? If ${one ? 'it wasn\u2019t' : 'they weren\u2019t'} intended, please send a corrected version${marked ? ' with every change marked' : ''}.\n\nThank you`;
}
