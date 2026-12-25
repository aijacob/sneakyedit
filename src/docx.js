// Reads a Word file into paragraphs of tokens. Tracked changes stay attached to the tokens they touched.
import { Package } from './package.js';
import { attr, child, local, parseXml, tagText, unescapeXml } from './xml.js';
import { crc32 } from './bytes.js';
import { split, labelOf } from './tokens.js';

const kid = (n, name) => n?.children?.find((c) => c.name && local(c) === name);
const kids = (n, name) => n?.children?.filter((c) => c.name && local(c) === name) ?? [];
const val = (n) => (n ? attr(n, '(?:\\w+:)?val') : undefined);
const on = (n) => !!n && !/^(0|false|off|none)$/i.test(val(n) ?? 'true');

const roman = (n) => { let s = ''; for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += r; n -= v; } return s; };
const letters = (n) => String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.ceil(n / 26));
const FORMAT = {
  decimal: String, decimalZero: (n) => String(n).padStart(2, '0'), lowerLetter: letters, upperLetter: (n) => letters(n).toUpperCase(),
  lowerRoman: roman, upperRoman: (n) => roman(n).toUpperCase(), ordinal: (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] ?? 'th'}`, none: () => '',
};

/** Works out the automatic clause numbers, which Word never stores as text. */
class Numbering {
  constructor(pkg, main) {
    const part = pkg.rels(main).find((r) => r.type === 'numbering')?.path;
    this.abs = new Map(); this.nums = new Map(); this.count = new Map();
    if (!part) return;
    const root = kid(parseXml(pkg.text(part)), 'numbering');
    const level = (l) => ({ start: Number(val(kid(l, 'start')) ?? 1), fmt: val(kid(l, 'numFmt')) ?? 'decimal', text: val(kid(l, 'lvlText')) ?? '', restart: val(kid(l, 'lvlRestart')), legal: on(kid(l, 'isLgl')) });
    const at = (l) => Number(attr(l, '(?:\\w+:)?ilvl'));
    for (const a of kids(root, 'abstractNum')) this.abs.set(attr(a, '(?:\\w+:)?abstractNumId'), new Map(kids(a, 'lvl').map((l) => [at(l), level(l)])));
    for (const n of kids(root, 'num')) {
      const id = val(kid(n, 'abstractNumId')), levels = new Map(this.abs.get(id) ?? []), starts = new Map();
      for (const o of kids(n, 'lvlOverride')) {
        const l = kid(o, 'lvl'), s = val(kid(o, 'startOverride'));
        if (l) levels.set(at(o), level(l));
        if (s !== undefined) starts.set(at(o), Number(s));
      }
      this.nums.set(attr(n, '(?:\\w+:)?numId'), { id, levels, starts });
    }
  }
  next(numId, ilvl) {
    const n = this.nums.get(numId), l = n?.levels.get(ilvl);
    if (!l) return '';
    let c = this.count.get(n.id);
    if (!c) this.count.set(n.id, c = { now: [], used: new Set() });
    if (n.starts.size && !c.used.has(numId)) { for (const [k, v] of n.starts) c.now[k] = v - 1; }
    c.used.add(numId);
    c.now[ilvl] = (c.now[ilvl] ?? l.start - 1) + 1;
    for (let k = ilvl + 1; k < 9; k++) if (n.levels.get(k)?.restart !== '0') c.now[k] = undefined;
    if (l.fmt === 'bullet') return '';
    return l.text.replace(/%(\d)/g, (m, d) => {
      const x = n.levels.get(d - 1), v = c.now[d - 1] ?? x?.start ?? 1;
      return (FORMAT[l.legal ? 'decimal' : x?.fmt] ?? String)(v);
    }).trim();
  }
}

class Styles {
  constructor(pkg, main) {
    const part = pkg.rels(main).find((r) => r.type === 'styles')?.path;
    this.map = new Map();
    if (part) for (const s of kids(kid(parseXml(pkg.text(part)), 'styles'), 'style')) this.map.set(attr(s, '(?:\\w+:)?styleId'), s);
    this.normal = [...this.map.values()].find((s) => attr(s, '(?:\\w+:)?type') === 'paragraph' && attr(s, '(?:\\w+:)?default') === '1');
  }
  chain(id) { const out = []; for (let s = this.map.get(id), i = 0; s && i < 12; i++) { out.push(s); s = this.map.get(val(kid(s, 'basedOn'))); } return out; }
  name(id) { return val(kid(this.map.get(id), 'name')) ?? id ?? ''; }
}

const hiddenBy = (props) => {
  for (const r of props) {
    if (!r) continue;
    const v = kid(r, 'vanish') ?? kid(r, 'specVanish');
    if (v) return on(v) ? 'hidden' : null;
  }
  const first = (name) => { for (const r of props) { const x = r && kid(r, name); if (x) return x; } };
  const size = Number(val(first('sz')) ?? 24), color = val(first('color')) ?? '';
  if (size <= 3) return 'tiny';
  const shade = first('shd'), fill = (shade && attr(shade, '(?:\\w+:)?fill')) || '';
  if (/^f[d-f]f[d-f]f[d-f]$/i.test(color) && !first('highlight') && (!fill || /^(auto|ffffff)$/i.test(fill))) return 'white';
  return null;
};

export function readDocx(bytes) {
  const pkg = new Package(bytes), main = pkg.main();
  if (!main) throw new Error('This Word file has no document inside');
  const styles = new Styles(pkg, main), numbering = new Numbering(pkg, main);
  const paras = [], authors = new Set(), hidden = [];
  let tracked = 0;

  const paragraph = (p, section, shaded, cell) => {
    const pPr = kid(p, 'pPr'), styleId = val(kid(pPr, 'pStyle')) ?? attr(styles.normal ?? { attrs: '' }, '(?:\\w+:)?styleId'), chain = styles.chain(styleId);
    const name = styles.name(styleId);
    // Every character with the edit it belongs to, so half-changed words are handled too.
    const chars = [], nested = [];
    const field = [];
    const add = (s, mark, hide, extra) => { for (const c of s) chars.push({ c, mark, hide, ...extra }); };
    const run = (r, mark) => {
      const rPr = kid(r, 'rPr'), rs = styles.chain(val(kid(rPr, 'rStyle'))).map((s) => kid(s, 'rPr'));
      let hide = hiddenBy([rPr, ...rs, ...chain.map((s) => kid(s, 'rPr'))]);
      if (hide === 'white' && shaded) hide = null;
      const page = () => field.some((f) => f.shown && /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.test(f.code));
      for (const c of r.children) {
        if (!c.name) continue;
        switch (local(c)) {
          case 't': case 'delText': if (!field.some((f) => !f.shown)) add(page() ? '#' : c.children.map((x) => (x.text?.[0] === '<' ? x.text.replace(/^<!\[CDATA\[|\]\]>$/g, '') : unescapeXml(x.text ?? ''))).join(''), local(c) === 'delText' && !mark ? { type: 'del' } : mark, hide); break;
          case 'instrText': if (field.length) field.at(-1).code += c.children.map((x) => x.text ?? '').join(''); break;
          case 'fldChar': {
            const t = attr(c, '(?:\\w+:)?fldCharType');
            if (t === 'begin') field.push({ code: '', shown: false });
            else if (t === 'separate' && field.length) field.at(-1).shown = true;
            else if (t === 'end') field.pop();
            break;
          }
          case 'tab': case 'br': case 'cr': add(' ', mark, null); break;
          case 'noBreakHyphen': add('-', mark, hide); break;
          case 'sym': { const n = parseInt(attr(c, '(?:\\w+:)?char') ?? '', 16); if (n) add({ 0xf0fe: '\u2612', 0xf0a8: '\u2610', 0xf06f: '\u2610', 0xf0fd: '\u2612', 0xf0fc: '\u2713' }[n | 0xf000] ?? String.fromCodePoint(n), mark, hide); break; }
          case 'footnoteReference': case 'endnoteReference': add(' ', mark, null); break;
          case 'AlternateContent': case 'drawing': case 'pict': case 'object': boxes(c, nested); break;
          default: break;
        }
      }
    };
    const inside = (n, mark) => {
      for (const c of n.children) {
        if (!c.name) continue;
        const l = local(c);
        if (l === 'r') run(c, mark);
        else if (l === 'ins' || l === 'moveTo' || l === 'del' || l === 'moveFrom') {
          const m = { type: l === 'ins' || l === 'moveTo' ? 'ins' : 'del', by: attr(c, '(?:\\w+:)?author') ?? '', on: (attr(c, '(?:\\w+:)?date') ?? '').slice(0, 10) };
          if (m.by) authors.add(m.by);
          tracked++;
          // Something inserted by one side and then deleted by the other never made it into the text.
          inside(c, mark?.type === 'del' || m.type === 'del' ? { ...m, type: 'del', never: mark?.type === 'ins' || m.type === 'ins' } : m);
        } else if (l === 'fldSimple' && /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.test(attr(c, '(?:\\w+:)?instr') ?? '')) add('#', mark, null);
        else if (!/^(pPr|sdtPr|sdtEndPr|bookmarkStart|bookmarkEnd|proofErr|commentRangeStart|commentRangeEnd|Fallback)$/.test(l)) inside(c, mark);
      }
    };
    inside(p, null);

    const own = kid(pPr, 'numPr'), from = own ?? chain.map((s) => kid(kid(s, 'pPr'), 'numPr')).find(Boolean);
    let label = '', auto = false;
    const shownText = chars.some((c) => c.mark?.type !== 'del' && c.c.trim());
    if (from && (shownText || !chars.length)) {
      const id = val(kid(from, 'numId')) ?? chain.map((s) => val(kid(kid(kid(s, 'pPr'), 'numPr'), 'numId'))).find(Boolean);
      const lvl = Number(val(kid(from, 'ilvl')) ?? chain.map((s) => val(kid(kid(kid(s, 'pPr'), 'numPr'), 'ilvl'))).find(Boolean) ?? 0);
      if (id && id !== '0' && chars.some((c) => c.c.trim())) { label = numbering.next(id, lvl); auto = !!label; }
    }
    const heading = /^(heading|title|subtitle)\b/i.test(name) || kid(pPr, 'outlineLvl') !== undefined || chain.some((s) => { const o = val(kid(kid(s, 'pPr'), 'outlineLvl')); return o !== undefined && o !== '9'; });
    const toc = /^toc\b/i.test(name);
    push(chars, { section, label, auto, heading, toc, cell });
    for (const x of nested) x();
  };

  const push = (chars, info) => {
    const toks = [];
    const p = { i: paras.length, ...info };
    if (info.auto) for (const t of split(info.label)) toks.push({ ...t, label: true, auto: true, sp: t.at > 0 && /\s/.test(info.label[t.at - 1]) });
    const see = (keep) => {
      const idx = [];
      let text = '';
      chars.forEach((c, i) => { if (keep(c)) { for (let k = 0; k < c.c.length; k++) idx.push(i); text += c.c; } });
      return { text, idx, toks: split(text).map((t) => ({ ...t, from: idx[t.at], to: idx[t.end - 1], sp: t.at > 0 && /\s/.test(text[t.at - 1]) })) };
    };
    const real = (c) => !(c.mark?.never);
    const old = see((c) => real(c) && c.mark?.type !== 'ins'), now = see((c) => real(c) && c.mark?.type !== 'del');
    const sig = (t) => `${t.from}:${t.to}:${t.t}`;
    const nowSet = new Set(now.toks.map(sig)), oldSet = new Set(old.toks.map(sig)), any = chars.find((c) => c.mark && real(c))?.mark ?? null;
    const markOf = (t, type) => { for (let i = t.from; i <= t.to; i++) if (chars[i].mark?.type === type) return chars[i].mark; return { ...(any ?? { by: '', on: '' }), type }; };
    const all = [...old.toks.filter((t) => !nowSet.has(sig(t))).map((t) => ({ ...t, mark: markOf(t, 'del') })), ...now.toks.map((t) => (oldSet.has(sig(t)) ? { ...t, mark: null } : { ...t, mark: markOf(t, 'ins') }))]
      .sort((a, b) => a.from - b.from || (a.mark?.type === 'del' ? -1 : 0) - (b.mark?.type === 'del' ? -1 : 0));
    const typed = info.auto ? '' : labelOf(now.text), start = now.text.length - now.text.trimStart().length;
    if (typed) p.label = typed;
    for (const t of all) {
      const c = chars[t.from];
      toks.push({ t: t.t, k: t.k, kind: t.kind, sp: t.sp, mark: t.mark, hide: c.hide ?? undefined, label: typed && t.mark?.type !== 'del' && t.at < start + typed.length ? true : undefined });
    }
    if (!toks.length) return;
    if (toks.some((t) => t.hide)) hidden.push(p);
    p.toks = toks;
    paras.push(p);
  };

  const boxes = (n, out) => { // text boxes sit inside the drawing of another paragraph
    const seek = (x) => { for (const c of x.children) { if (!c.name || local(c) === 'Fallback') continue; if (local(c) === 'txbxContent') out.push(() => blocks(c, 'body')); else seek(c); } };
    if (local(n) === 'AlternateContent') { const pick = kid(n, 'Choice') ?? kid(n, 'Fallback'); if (pick) seek(pick); } else seek(n);
  };
  const blocks = (n, section, shaded = false, cell = false) => {
    for (const c of n.children) {
      if (!c.name) continue;
      const l = local(c);
      if (l === 'p') paragraph(c, section, shaded, cell);
      else if (l === 'tc') { const f = attr(kid(kid(c, 'tcPr'), 'shd') ?? { attrs: '' }, '(?:\\w+:)?fill'); blocks(c, section, shaded || (!!f && !/^(auto|ffffff)$/i.test(f)), true); }
      else if (l === 'AlternateContent') { const pick = kid(c, 'Choice') ?? kid(c, 'Fallback'); if (pick) blocks(pick, section, shaded, cell); }
      else if (!/^(sectPr|tblPr|tblGrid|trPr|tcPr|sdtPr|pPr|rPr)$/.test(l)) blocks(c, section, shaded, cell);
    }
  };

  const body = kid(kid(parseXml(pkg.text(main)), 'document'), 'body');
  if (!body) throw new Error('This Word file has no document inside');
  blocks(body, 'body');
  for (const r of pkg.rels(main)) {
    if (!/^(header|footer|footnotes|endnotes)$/.test(r.type) || !r.path || !pkg.has(r.path)) continue;
    const root = parseXml(pkg.text(r.path)).children.find((c) => c.name && !c.name.startsWith('?'));
    if (!root) continue;
    if (/notes$/.test(r.type)) { for (const f of root.children) if (f.name && !/separator/i.test(attr(f, '(?:\\w+:)?type') ?? '')) blocks(f, 'note'); } else blocks(root, 'margin');
  }

  const media = new Set();
  for (const n of pkg.names(/^word\/media\//)) { const b = pkg.bytes(n); media.add(`${b.length}:${crc32(b)}`); }
  const settings = pkg.rels(main).find((r) => r.type === 'settings')?.path;
  const core = pkg.text(pkg.rels('').find((r) => r.type === 'core-properties')?.path ?? 'docProps/core.xml');
  return {
    kind: 'docx', paras, media, tracked, authors: [...authors],
    tracking: !!settings && /<(?:\w+:)?trackRevisions(?![^>]*val="(?:0|false|off)")[^>]*\/?>/.test(pkg.text(settings)),
    savedBy: tagText(core, 'lastModifiedBy'), savedOn: tagText(core, 'modified'),
  };
}
