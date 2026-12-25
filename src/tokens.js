// Turns text into tokens. Each token keeps the text as written (t) and a key (k) used for comparing.
// Curly quotes, long dashes, odd spaces and digit styles do not count as differences, so they share a key.

const FOLD = {
  '\u2018': "'", '\u2019': "'", '\u201a': "'", '\u201b': "'", '\u2032': "'", '`': "'", '\u00b4': "'",
  '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u201f': '"', '\u2033': '"', '\u00ab': '"', '\u00bb': '"',
  '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2013': '-', '\u2014': '-', '\u2015': '-', '\u2212': '-', '\u2026': '...',
};
export const INVISIBLE = /[\u200b\u200c\u200d\u2060\u2061-\u2064\ufeff\u180e\u{e0000}-\u{e007f}]/gu;
const IGNORED = /[\u00ad\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g; // soft hyphens and direction marks: normal in real files
const digit = (c) => { // Arabic-Indic, Persian and Devanagari digits
  const n = c.codePointAt(0);
  return String(n >= 0x660 && n <= 0x669 ? n - 0x660 : n >= 0x6f0 && n <= 0x6f9 ? n - 0x6f0 : n - 0x966);
};
export const fold = (s) => s.normalize('NFKC').replace(/[\u2010-\u2015\u2018-\u201f\u2026\u2032\u2033\u2212\u00ab\u00bb\u00b4`]/g, (c) => FOLD[c]).replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f]/g, digit);

// Scripts without spaces between words are compared one character at a time.
const TOKEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]|\p{Nd}+(?:[.,\u066b\u066c\u2019']\p{Nd}+)*|(?:\p{L}|\p{M}|[\u200b-\u200d\u2060\ufeff\u00ad])+(?:['\u2019](?:\p{L}|\p{M})+)*|\S/gu;
const DROPPED = /^[\u2022\u25aa\u25ab\u25e6\u2023\u25cf\u25cb\u25a0\u2043\u2219\u00b7\uf000-\uf0ff\u2024]$/; // bullets

/** 1,000.00 and 1000 are the same number. So are 1.000,00 and 1000. */
export const numberValue = (raw) => {
  const s = fold(raw).replace(/\u066b/g, '.').replace(/[\u066c']/g, ',');
  const m = /^(.*?)(?:([.,])(\d+))?$/.exec(s), whole = m[1], sep = m[2], tail = m[3];
  if (!sep) return Number(s);
  const groups = whole.split(/[.,]/);
  const inner = /[.,]/.exec(whole)?.[0];
  if (inner && inner !== sep) return Number(groups.join('') + '.' + tail);
  if (inner === sep) return groups.length === 2 && tail.length !== 3 ? NaN : Number(groups.join('') + tail); // 1,000,000 or a clause number such as 4.2.1
  return sep === ',' && tail.length === 3 ? Number(whole + tail) : Number(`${whole}.${tail}`);
};

export const keyOf = (t) => {
  if (/^\p{Nd}/u.test(t)) {
    const plain = fold(t).replace(/\u066b/g, '.').replace(/[\u066c']/g, ','), parts = plain.split(/[.,]/), seps = plain.replace(/\d/g, '');
    const last = parts.at(-1), thousands = (list) => list.slice(1).every((g) => g.length === 3) && list[0].length < 4;
    if (parts.length === 1 || (parts[0].length > 1 && parts[0][0] === '0')) return parts.length === 1 ? `#${plain}` : plain;
    const one = new Set(seps).size === 1;
    if (one && parts.length > 2) return thousands(parts) ? `#${parts.join('')}` : plain; // 1,000,000 is a number, 4.2.1 is a clause
    if (one && seps === ',' && last.length === 3 && thousands(parts)) return `#${parts.join('')}`;
    if (!one && !thousands(parts.slice(0, -1))) return plain;
    // 5.00 equals 5, but 4.2 and 4.20 stay different: one of them may be a clause number
    return `#${parts.slice(0, -1).join('')}${/^0{1,2}$/.test(last) ? '' : `.${last}`}`;
  }
  return fold(t.replace(IGNORED, '').replace(INVISIBLE, ''));
};

/** Split text into { t, k, at, end, kind } where kind is w (word), n (number) or p (punctuation). */
export function split(text) {
  const out = [];
  for (const m of text.replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]/g, ' ').replace(/([.\u2026_])(?:\s*\1){3,}/g, (x) => ' '.repeat(x.length)).matchAll(TOKEN)) {
    const t = m[0];
    if (DROPPED.test(t)) continue;
    const k = keyOf(t);
    if (!k.trim()) continue;
    out.push({ t, k, at: m.index, end: m.index + t.length, kind: /^\p{Nd}/u.test(t) ? 'n' : /^[\p{L}\p{M}]/u.test(t.replace(INVISIBLE, '')) ? 'w' : 'p' });
  }
  return out;
}

const LABEL = /^\s*((?:(?:article|section|clause|schedule|annex|appendix|exhibit|part)\s+)?(?:\d{1,3}(?:\.\d{1,3}){1,5}[.)]?|\d{1,3}[.)]|\((?:\d{1,3}|[a-z]{1,2}|[ivxl]{1,6})\)|[a-z][.)]|[ivxl]{1,6}[.)]))(?=\s|$)/i;
/** The clause number a line starts with, or an empty string. */
export const labelOf = (text) => LABEL.exec(text)?.[1] ?? '';
export const cleanLabel = (l) => l.replace(/^(article|section|clause|part)\s+/i, '').replace(/^\(|[.)]+$/g, '');

const SCRIPTS = [['Cyrillic', /\p{Script=Cyrillic}/u], ['Greek', /\p{Script=Greek}/u], ['Armenian', /\p{Script=Armenian}/u], ['Cherokee', /\p{Script=Cherokee}/u]];
/** A word that mixes Latin letters with lookalikes from another alphabet. */
export const lookalike = (t) => {
  if (!/\p{Script=Latin}/u.test(t)) return null;
  for (const [name, re] of SCRIPTS) if (re.test(t)) return name;
  return null;
};
