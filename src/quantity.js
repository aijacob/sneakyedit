// Finds amounts, percentages, periods and dates inside a sentence.
import { numberValue } from './tokens.js';

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const month = (w) => { const k = w.toLowerCase().replace(/\.$/, ''); const i = MONTHS.findIndex((m) => m === k || (k.length >= 3 && k !== 'may' && m.slice(0, 3) === k) || (k === 'sept' && m === 'september')); return i; };
const CODES = new Set('AED USD EUR GBP INR SAR QAR KWD BHD OMR EGP PKR SGD HKD AUD CAD NZD CHF JPY CNY SEK NOK DKK ZAR NGN KES BRL MXN TRY PLN Dh Dhs Rs dirhams dirham dollars dollar euros euro pounds pound rupees rupee riyals درهم درهما ريال'.split(' ').flatMap((c) => [c, c.toLowerCase()]));
const SYMBOL = /^[$\u20ac\u00a3\u00a5\u20b9\u20a6\u20b1\u20a9]$/;
const UNIT = /^(minute|hour|day|week|month|quarter|year)s?$/i;
const ARABIC = { day: /^(يوم|يوماً?|يومًا|أيام|ايام)$/, month: /^(شهر|شهراً?|شهرًا|أشهر|اشهر|شهور)$/, year: /^(سنة|سنوات|عام|عاماً?|أعوام)$/ };
const unitOf = (w) => UNIT.exec(w)?.[1].toLowerCase() ?? Object.keys(ARABIC).find((k) => ARABIC[k].test(w));
export const DAYS = { minute: 1 / 1440, hour: 1 / 24, day: 1, week: 7, month: 30.4, quarter: 91.3, year: 365 };
const SCALE = { k: 1e3, m: 1e6, mn: 1e6, bn: 1e9, million: 1e6, billion: 1e9, thousand: 1e3, lakh: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7 };

const isWordNumber = (w) => { const k = w.toLowerCase(); return ONES.includes(k) || k in TENS || k in BIG; };

/** Read a written number such as "one hundred and twenty". Returns [value, tokens used]. */
export function wordNumber(toks, i) {
  let total = 0, cur = 0, n = i, any = false;
  for (; n < toks.length; n++) {
    const k = toks[n].k.toLowerCase();
    if (ONES.includes(k)) cur += ONES.indexOf(k);
    else if (k in TENS) cur += TENS[k];
    else if (k === 'hundred' && any) cur = (cur || 1) * 100;
    else if (k in BIG && any) { total += (cur || 1) * BIG[k]; cur = 0; }
    else if ((k === 'and' || k === '-') && any && toks[n + 1] && isWordNumber(toks[n + 1].k)) continue;
    else break;
    any = true;
  }
  return any ? [total + cur, n - i] : null;
}

export function quantities(toks) {
  const out = [], K = (i) => toks[i]?.k ?? '', low = (i) => K(i).toLowerCase();
  let i = 0;
  while (i < toks.length) {
    // Dates: 1 March 2026, March 1, 2026, 01/03/2026, 2026-03-01
    if (toks[i].kind === 'n') {
      const v = numberValue(toks[i].t);
      let j = i + 1;
      if (/^(st|nd|rd|th)$/.test(low(j))) j++;
      if (low(j) === 'of') j++;
      const m = v >= 1 && v <= 31 && toks[j]?.kind === 'w' ? month(K(j)) : -1;
      if (m >= 0) {
        let y = K(j + 1) === ',' ? j + 2 : j + 1;
        const year = /^#?(19|20)\d\d$/.test(K(y)) ? Number(K(y).replace('#', '')) : null;
        out.push({ kind: 'date', value: Date.UTC(year ?? 2000, m, v) / 864e5, hasYear: !!year, from: i, to: year ? y : j }); i = (year ? y : j) + 1; continue;
      }
      if (/^[/-]$/.test(K(i + 1)) && toks[i + 2]?.kind === 'n' && K(i + 3) === K(i + 1) && toks[i + 4]?.kind === 'n') {
        const n = [toks[i], toks[i + 2], toks[i + 4]].map((t) => Number(t.t.replace(/\D/g, '')));
        const [y, mo, d] = n[0] > 1900 ? n : [n[2] < 100 ? 2000 + n[2] : n[2], n[1] > 12 ? n[0] : n[1], n[1] > 12 ? n[1] : n[0]];
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { out.push({ kind: 'date', value: Date.UTC(y, mo - 1, d) / 864e5, hasYear: true, unclear: n[0] <= 12 && n[1] <= 12 && n[0] !== n[1], from: i, to: i + 4 }); i += 5; continue; }
      }
    }
    if (toks[i].kind === 'w' && month(K(i)) >= 0 && toks[i + 1]?.kind === 'n' && /^[A-Z]/.test(toks[i].t)) {
      const v = numberValue(toks[i + 1].t);
      if (v > 1900 && v < 2200) { out.push({ kind: 'date', value: Date.UTC(v, month(K(i)), 1) / 864e5, hasYear: true, from: i, to: i + 1 }); i += 2; continue; }
      if (v >= 1 && v <= 31) {
        const c = /^(st|nd|rd|th)$/.test(low(i + 2)) ? i + 3 : i + 2, y = K(c) === ',' ? c + 1 : c, year = /^#?(19|20)\d\d$/.test(K(y)) ? Number(K(y).replace('#', '')) : null;
        out.push({ kind: 'date', value: Date.UTC(year ?? 2000, month(K(i)), v) / 864e5, hasYear: !!year, from: i, to: year ? y : c - 1 }); i = (year ? y : c - 1) + 1; continue;
      }
    }
    // Numbers, written as a figure, in words, or both: thirty (30)
    let value = null, words = null, j = i;
    const w = toks[i].kind === 'w' && !(low(i) === 'one' && !/^(\(|hundred|thousand|million|minute|hour|day|week|month|year|percent|and|half)/.test(low(i + 1).replace(/s$/, ''))) ? wordNumber(toks, i) : null;
    if (w) {
      words = w[0]; j = i + w[1];
      const open = K(j) === '(' ? j + 1 : -1, fig = open > 0 ? (SYMBOL.test(K(open)) || CODES.has(K(open)) ? open + 1 : open) : -1;
      if (open > 0 && toks[fig]?.kind === 'n') { value = numberValue(toks[fig].t); let c = fig + 1; while (c < fig + 4 && K(c) !== ')') c++; if (K(c) === ')') { if (K(c - 1) === '%') { out.push({ kind: 'percent', value, words, from: i, to: c }); i = c + 1; continue; } j = c + 1; } else j = fig + 1; }
    } else if (toks[i].kind === 'n') { value = numberValue(toks[i].t); j = i + 1; }
    if (value === null && words === null) { i++; continue; }
    const q = { kind: 'count', value: value ?? words, words: words !== null && value !== null ? words : null, from: i, to: j - 1 };
    const pre = SYMBOL.test(K(i - 1)) || CODES.has(K(i - 1)) ? K(i - 1) : K(i - 1) === '.' && CODES.has(K(i - 2)) ? K(i - 2) : null;
    let s = j;
    if (SCALE[low(s)] && toks[s]?.kind === 'w') { q.value *= SCALE[low(s)]; q.to = s; s++; }
    if (pre || CODES.has(K(s))) { q.kind = 'money'; q.unit = pre ?? K(s); if (pre) q.from = K(i - 1) === '.' ? i - 2 : i - 1; else q.to = s; } else if (K(s) === '%' || low(s) === 'percent' || (low(s) === 'per' && low(s + 1) === 'cent')) { q.kind = 'percent'; q.to = low(s) === 'per' ? s + 1 : s; } else {
      let u = s;
      while (u < s + 4 && /^(-|business|working|calendar|consecutive|full|clear|further|additional|\))$/.test(low(u))) u++;
      const m = unitOf(K(u));
      if (m) { q.kind = 'time'; q.unit = m; q.days = q.value * DAYS[q.unit]; q.working = toks.slice(s, u).some((t) => /^(business|working)$/i.test(t.k)); q.to = u; }
    }
    out.push(q);
    i = q.to + 1;
  }
  return out;
}

const text = (toks) => toks.map((t, i) => (i && (t.sp || (t.p !== undefined && t.p !== toks[i - 1].p)) ? ' ' : '') + t.t).join('');
export const textOf = (toks) => text(toks).trim();
