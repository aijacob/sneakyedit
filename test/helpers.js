import { readFileSync } from 'node:fs';
import { Zip } from '../src/zip.js';

export const sample = (n) => new Uint8Array(readFileSync(new URL(`../samples/${n}`, import.meta.url)));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const run = (t, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
export const ins = (t, by = 'Mara') => `<w:ins w:id="1" w:author="${by}" w:date="2026-01-01T00:00:00Z">${run(t)}</w:ins>`;
export const del = (t, by = 'Mara') => `<w:del w:id="2" w:author="${by}" w:date="2026-01-01T00:00:00Z"><w:r><w:delText xml:space="preserve">${esc(t)}</w:delText></w:r></w:del>`;

/** A real .docx from a list of paragraphs. Strings are plain text, anything starting with "<" is raw XML. */
export async function docx(paras, { extra = {}, num = '' } = {}) {
  const z = new Zip(), body = paras.map((p) => (p.startsWith('<w:p') || p.startsWith('<w:tbl') ? p : `<w:p>${p.startsWith('<') ? p : run(p)}</w:p>`)).join('');
  z.set('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>');
  z.set('_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.set('word/document.xml', `<w:document ${W}><w:body>${body}</w:body></w:document>`);
  const rels = Object.keys(extra).map((k, i) => `<Relationship Id="x${i}" Type="${R}/${k.replace(/\d+$/, '')}" Target="${k}.xml"/>`);
  if (num) { rels.push(`<Relationship Id="n" Type="${R}/numbering" Target="numbering.xml"/>`); z.set('word/numbering.xml', `<w:numbering ${W}>${num}</w:numbering>`); }
  for (const [k, v] of Object.entries(extra)) z.set(`word/${k}.xml`, v.replace('W_NS', W));
  z.set('word/_rels/document.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  return z.write();
}
export const numbered = (t, lvl = 0) => `<w:p><w:pPr><w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="1"/></w:numPr></w:pPr>${t.startsWith('<') ? t : run(t)}</w:p>`;
export const LIST = '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';
