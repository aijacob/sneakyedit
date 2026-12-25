// OpenDocument text files (LibreOffice, Google Docs export).
import { Zip } from './zip.js';
import { decodeXml, crc32 } from './bytes.js';
import { attr, local, parseXml, tagText, unescapeXml } from './xml.js';
import { split, labelOf } from './tokens.js';

export function readOdt(bytes) {
  const zip = Zip.read(bytes), root = parseXml(decodeXml(zip.get('content.xml'))), paras = [], authors = new Set(), regions = new Map();
  let tracked = 0;
  const get = (n, name) => { for (const c of n.children) if (c.name) { if (local(c) === name) return c; const x = get(c, name); if (x) return x; } };
  const text = (n) => (n.text !== undefined ? unescapeXml(n.text) : local(n) === 's' ? ' '.repeat(Number(attr(n, 'text:c') ?? 1)) : /^(tab|line-break)$/.test(local(n)) ? ' ' : n.children.map(text).join(''));
  const list = get(root, 'tracked-changes');
  for (const r of list?.children ?? []) if (r.name) {
    const info = get(r, 'change-info'), kind = r.children.find((c) => c.name && /^(insertion|deletion)$/.test(local(c)));
    if (!kind) continue;
    const by = tagText(info?.children.map((c) => (c.name ? `<${c.name}>${text(c)}</${c.name}>` : '')).join('') ?? '', 'creator');
    if (by) authors.add(by);
    tracked++;
    regions.set(attr(r, 'text:id'), { type: local(kind) === 'insertion' ? 'ins' : 'del', by, on: '', text: local(kind) === 'deletion' ? kind.children.filter((c) => c.name && local(c) !== 'change-info').map(text).join(' ') : '' });
  }
  const open = new Set();
  const paragraph = (n, heading) => {
    const parts = [];
    const go = (x) => {
      for (const c of x.children) {
        if (c.text !== undefined) { parts.push({ s: unescapeXml(c.text), mark: [...open].map((id) => regions.get(id)).find((r) => r?.type === 'ins') ?? null }); continue; }
        const l = local(c), id = attr(c, 'text:change-id');
        if (l === 'change-start') open.add(id);
        else if (l === 'change-end') open.delete(id);
        else if (l === 'change') { const r = regions.get(id); if (r?.type === 'del') parts.push({ s: r.text, mark: r }); }
        else if (l === 's') parts.push({ s: ' '.repeat(Number(attr(c, 'text:c') ?? 1)), mark: null });
        else if (l === 'tab' || l === 'line-break') parts.push({ s: ' ', mark: null });
        else if (l === 'note') { const b = get(c, 'note-body'); if (b) later.push(b); }
        else if (l !== 'annotation' && l !== 'frame') go(c);
        else if (l === 'frame') { const b = get(c, 'text-box'); if (b) blocks(b); }
      }
    };
    go(n);
    const toks = [], full = parts.filter((p) => p.mark?.type !== 'del').map((p) => p.s).join(''), label = labelOf(full);
    let used = 0;
    let gap = false;
    for (const p of parts) {
      for (const t of split(p.s)) toks.push({ t: t.t, k: t.k, kind: t.kind, sp: t.at > 0 ? /\s/.test(p.s[t.at - 1]) : gap, mark: p.mark && { type: p.mark.type, by: p.mark.by, on: p.mark.on }, label: label && !p.mark && used + t.at < label.length + (full.length - full.trimStart().length) ? true : undefined });
      gap = /\s$/.test(p.s) || (gap && !p.s);
      if (p.mark?.type !== 'del') used += p.s.length;
    }
    if (toks.length) paras.push({ i: paras.length, section: 'body', label, heading, toks });
  };
  const later = [];
  const blocks = (n) => { for (const c of n.children) if (c.name) { const l = local(c); if (l === 'p' || l === 'h') paragraph(c, l === 'h'); else if (l === 'change-start') open.add(attr(c, 'text:change-id')); else if (l === 'change-end') open.delete(attr(c, 'text:change-id')); else if (l !== 'tracked-changes') blocks(c); } };
  const body = get(root, 'text');
  if (!body) throw new Error('This file has no text document inside');
  blocks(body);
  for (const b of later) blocks(b);
  const media = new Set(zip.names().filter((n) => /^Pictures\//.test(n)).map((n) => { const b = zip.get(n); return `${b.length}:${crc32(b)}`; }));
  const meta = zip.has('meta.xml') ? decodeXml(zip.get('meta.xml')) : '';
  return { kind: 'odt', paras, media, tracked, authors: [...authors], tracking: false, savedBy: tagText(meta, 'creator'), savedOn: tagText(meta, 'date') };
}
