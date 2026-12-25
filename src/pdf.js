// Reads a PDF into paragraphs: letters to lines, lines to paragraphs. Page numbers and running titles are set apart.
import { Doc, Locked, Ref, pdfText } from './pdf/parse.js';
import { Page } from './pdf/content.js';
import { judge } from './pdf/hidden.js';
import { split, labelOf, fold } from './tokens.js';

const offLayers = (doc) => {
  const props = doc.dict(doc.root()?.get('OCProperties')), d = doc.dict(props?.get('D')), off = new Set();
  if (doc.resolve(d?.get('BaseState'))?.name === 'OFF') for (const r of doc.array(props.get('OCGs')) ?? []) if (r instanceof Ref) off.add(r.num);
  for (const r of doc.array(d?.get('OFF')) ?? []) if (r instanceof Ref) off.add(r.num);
  for (const r of doc.array(d?.get('ON')) ?? []) if (r instanceof Ref) off.delete(r.num);
  return off;
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
/** Put the letters of each line in reading order. Some programs draw them out of order, and most draw Arabic back to front. */
const inOrder = (glyphs) => {
  const out = [];
  for (let i = 0; i < glyphs.length;) {
    let j = i + 1;
    while (j < glyphs.length && Math.abs(glyphs[j].cy - glyphs[j - 1].cy) <= Math.max(glyphs[j].size, glyphs[j - 1].size) * 0.55) j++;
    let line = glyphs.slice(i, j);
    if (line.some((g) => RTL.test(g.ch))) {
      line = line.filter((g) => !g.blank).sort((a, b) => b.cx - a.cx);
      const ltr = (g) => /[A-Za-z\p{Nd}]/u.test(g.ch), glue = (g) => /[.,:/%$@_-]/.test(g.ch);
      for (let a = 0; a < line.length; a++) if (ltr(line[a])) {
        let b = a;
        while (b + 1 < line.length && (ltr(line[b + 1]) || (glue(line[b + 1]) && line[b + 2] && ltr(line[b + 2])) || (line[b].x0 - line[b + 1].x1 > line[b].size * 0.18 && /[A-Za-z]/.test(line[b].ch) && /[A-Za-z]/.test(line[b + 1].ch)))) b++;
        line.splice(a, b - a + 1, ...line.slice(a, b + 1).reverse()); a = b;
      }
    } else if (line.some((g, k) => k && g.x0 < line[k - 1].x0 - 0.5)) line.sort((a, b) => a.x0 - b.x0);
    out.push(...line);
    i = j;
  }
  return out;
};

const linesOf = (list, page) => {
  const glyphs = inOrder(list);
  const out = [];
  let cur = null, last = null;
  for (const g of glyphs) {
    const size = g.size || 1;
    if (!cur || Math.abs(g.cy - last.cy) > Math.max(size, last.size) * 0.55) {
      cur = { page, text: '', sup: [], x0: g.x0, x1: g.x1, y: g.cy, size };
      out.push(cur);
    } else if (!g.blank && !/\s$/.test(cur.text) && (g.x0 - last.x1 > size * 0.18 || last.x0 - g.x1 > size * (RTL.test(g.ch) || RTL.test(last.ch) ? 0.18 : 0.5))) cur.text += ' ';
    if (g.blank) { if (cur.text && !/\s$/.test(cur.text)) cur.text += ' '; } else {
      if (size < cur.size * 0.8 && /\d/.test(g.ch) && g.cy > cur.y) { cur.sup.push(cur.text.length); }
      else if (size > cur.size * 1.05 && cur.text.length < 3) cur.size = size;
      cur.text += g.ch || '\ufffd';
      cur.x0 = Math.min(cur.x0, g.x0); cur.x1 = Math.max(cur.x1, g.x1);
    }
    last = g;
  }
  return out.filter((l) => l.text.trim());
};

const shape = (t) => fold(t).replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

export function readPdf(bytes) {
  let doc;
  try { doc = new Doc(bytes); } catch (e) { throw new Error(e instanceof Locked ? 'This PDF is locked with a password. Save an unlocked copy and try again' : 'This PDF is damaged and could not be opened'); }
  const off = offLayers(doc), fonts = new Map(), pages = doc.pages();
  if (!pages.length) throw new Error('This PDF has no pages that can be read');
  const all = [], fields = [], hidden = [], pictures = new Set();
  let unknown = 0, letters = 0, scanned = 0, partial = 0;
  pages.forEach((pg, i) => {
    if (letters > 6e6) { partial ||= i; return; }
    const p = new Page(doc, pg, { off, fonts }).run(), own = p.glyphs.length;
    for (const r of doc.array(pg.dict.get('Annots')) ?? []) {
      const d = doc.dict(r);
      if (!d || doc.resolve(d.get('Subtype'))?.name !== 'Widget' || doc.num(d.get('F')) & 2) continue;
      const from = p.glyphs.length;
      p.annotation(d);
      const text = p.glyphs.slice(from).map((g) => g.ch).join('').trim();
      const type = doc.resolve(d.get('FT') ?? doc.dict(d.get('Parent'))?.get('FT'))?.name;
      const name = pdfText(doc.resolve(d.get('TU') ?? d.get('T'))) || 'Form field';
      const state = doc.resolve(d.get('AS'))?.name;
      if (type === 'Btn' && state !== undefined) fields.push({ page: i + 1, text: `${name}: ${state === 'Off' ? '\u2610' : '\u2612'}` });
      else if (text) fields.push({ page: i + 1, text: `${name}: ${text}` });
    }
    p.glyphs.length = own;
    judge(p);
    if (p.truncated) partial ||= i + 1;
    const seen = p.glyphs.filter((g) => !g.gone && (g.blank || !g.why || g.why === 'ocr'));
    letters += seen.length;
    unknown += seen.filter((g) => !g.blank && !g.known).length;
    if (seen.some((g) => g.why === 'ocr')) scanned++;
    const gone = p.glyphs.filter((g) => g.why && g.why !== 'ocr' && !g.blank && !g.icon);
    if (gone.length > 2) for (const l of linesOf(p.glyphs.filter((g) => !g.gone && !g.icon && (g.blank || (g.why && g.why !== 'ocr'))), i + 1)) if ((l.text.match(/\p{L}/gu) ?? []).length > 3) hidden.push({ page: i + 1, text: l.text.trim() });
    for (const x of p.paints) if (x.kind === 'image' && x.stream?.raw?.length > 3000 && x.x1 - x.x0 > 30) pictures.add(x.stream.raw.length);
    all.push({ lines: linesOf(seen, i + 1), page: p });
  });
  if (!letters || !all.some((p) => p.lines.length)) throw new Error('This PDF is a picture of a page, so there is no text to compare. Ask for the original file, or run text recognition on it first');

  // Running titles and page numbers: the same line in the same place on most pages.
  const counts = new Map(), edge = (ls, i) => i < 3 || i >= ls.length - 3;
  for (const { lines } of all) for (const s of new Set(lines.filter((l, i) => edge(lines, i)).map((l) => shape(l.text)))) counts.set(s, (counts.get(s) ?? 0) + 1);
  const chrome = (l, i, ls) => all.length > 1 && edge(ls, i) && (counts.get(shape(l.text)) >= Math.max(2, all.length * 0.5) || /^(page\s*)?#(\s*(of|\/)\s*#)?$|^- ?# ?-$/i.test(shape(l.text)));
  const margin = new Map(), body = [];
  for (const { lines } of all) lines.forEach((l, i, ls) => { if (chrome(l, i, ls)) margin.set(shape(l.text), l); else body.push(l); });

  const right = median(body.filter((l) => l.text.length > 40).map((l) => l.x1)) || Infinity;
  const gaps = [];
  for (let i = 1; i < body.length; i++) if (body[i].page === body[i - 1].page && body[i].y < body[i - 1].y) gaps.push((body[i - 1].y - body[i].y) / body[i].size);
  const pitch = median(gaps) || 1.2;
  const paras = [];
  let cur = null, prev = null;
  const add = (section, extra) => { cur = { i: paras.length, section, label: '', toks: [], ...extra }; paras.push(cur); };
  for (const l of body) {
    const label = labelOf(l.text), gap = prev && prev.page === l.page ? (prev.y - l.y) / l.size : 0;
    const ended = !prev || /[.;:!?]["')\u201d\u2019]?\s*$/.test(prev.text), short = prev && prev.x1 < right - l.size * 6;
    const fresh = !prev || gap > pitch * 1.3 || gap < 0 || Math.abs(prev.size - l.size) > l.size * 0.12 || (label && (ended || short || prev.heading)) || /^\s*[\u2022\u25aa\u25cf\uf000-\uf0ff]/.test(l.text) || (ended && short) || (short && prev.x1 - prev.x0 < (right - prev.x0) * 0.6);
    if (fresh) add('body', { label: label && (ended || short || !prev || gap > pitch * 1.3 || prev.page !== l.page) ? label : '', page: l.page });
    const before = cur.toks.length, lead = l.text.length - l.text.trimStart().length;
    for (const t of split(l.text)) {
      const first = cur.toks.length === before;
      cur.toks.push({ t: t.t, k: t.k, kind: t.kind, sp: first ? before > 0 : /\s/.test(l.text[t.at - 1] ?? ''), mark: null, page: l.page, label: fresh && cur.label && t.at < lead + cur.label.length ? true : undefined, foot: l.sup.includes(t.at) || undefined, wrap: first && before > 0 ? true : undefined });
    }
    prev = l;
  }
  for (const f of fields) { add('field', { page: f.page }); cur.toks = split(f.text).map((t) => ({ ...t, sp: t.at > 0 && /\s/.test(f.text[t.at - 1]), mark: null })); }
  for (const l of margin.values()) { add('margin', { page: l.page }); const text = shape(l.text) === fold(l.text).trim().toLowerCase() ? l.text : l.text.replace(/\d+/g, '#'); cur.toks = split(text).map((t) => ({ t: t.t, k: t.k, kind: t.kind, sp: t.at > 0 && /\s/.test(text[t.at - 1]), mark: null })); }
  const out = paras.filter((p) => p.toks.length);
  out.forEach((p, i) => { p.i = i; });
  const info = doc.dict(doc.trailer?.get?.('Info'));
  return { kind: 'pdf', paras: out, media: pictures, tracked: 0, authors: [], tracking: false, savedBy: '', savedOn: '', hiddenText: hidden, scanned: scanned / pages.length > 0.5, unread: letters && unknown / letters > 0.05, partial, pages: pages.length, info: !!info };
}
