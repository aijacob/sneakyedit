// Plain text and Markdown.
import { split, labelOf } from './tokens.js';

export const paraFrom = (text, i, extra = {}) => {
  const label = labelOf(text), lead = text.length - text.trimStart().length;
  const toks = split(text).map((t) => ({ t: t.t, k: t.k, kind: t.kind, sp: t.at > 0 && /\s/.test(text[t.at - 1]), mark: null, label: label && t.at < lead + label.length ? true : undefined }));
  return { i, section: 'body', label, toks, ...extra };
};

export function readText(src, markdown = false) {
  const paras = [];
  if (markdown) src = src.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<\/?[a-z][^<>]*>/gi, '').replace(/!?\[([^\]]{0,1000})\]\([^)]{0,2000}\)/g, '$1').replace(/^[-*_=]{3,}\s*$/gm, '');
  // A new paragraph starts at a blank line, a clause number, a bullet or a heading. Other line breaks are just wrapping.
  let cur = [], heading = false;
  const flush = () => { const t = cur.join(' '); if (t.trim()) { const p = paraFrom(t, paras.length, { heading }); if (p.toks.length) paras.push(p); } cur = []; heading = false; };
  for (let line of src.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) { flush(); continue; }
    const h = markdown && /^\s{0,3}#{1,6}\s+/.exec(line);
    if (h || labelOf(line) || /^\s*[-*+\u2022]\s/.test(line) || /^\s*\|/.test(line)) flush();
    if (h) line = line.slice(h[0].length).replace(/\s+#+\s*$/, '');
    if (markdown) line = line.replace(/^\s*[-*+>]\s+/, '').replace(/(\*\*|__|~~)(?=\S)|(?<=\S)(\*\*|__|~~)/g, '').replace(/(^|[\s(])[*_](?=\S)|(?<=\S)[*_](?=[\s).,;:]|$)/g, '$1').replace(/\s*\|\s*/g, ' ');
    cur.push(line);
    if (h) { heading = true; flush(); }
  }
  flush();
  return { kind: 'text', paras, media: new Set(), tracked: 0, authors: [], tracking: false, savedBy: '', savedOn: '' };
}
