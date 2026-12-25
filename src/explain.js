// Says what an edit means, in plain words. Rules only, no guessing: when no rule fits, it says the wording changed.
import { quantities, textOf } from './quantity.js';
import { lookalike, INVISIBLE } from './tokens.js';

export const LEVELS = ['big', 'read', 'small'];
const rank = (l) => LEVELS.indexOf(l);
const q = (s) => `\u201c${s}\u201d`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}\u2026` : s);
const num = (v) => (Math.abs(v) >= 1000 || Number.isInteger(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(Number(v.toFixed(2))));

// What a sentence is about. The first match wins, so the narrow topics come first.
const TOPICS = [
  [/\b(late|overdue|default|delay)\w*\b.*\b(interest|fee|charge|penalt)|\b(interest|penalt)\w*\b.*\b(late|overdue|unpaid|delay)/i, { percent: 'The late payment charge', money: 'The late payment charge' }],
  [/\bliab|\bin aggregate\b|\bdamages\b.*\bexceed/i, { money: 'The liability limit', percent: 'The liability limit', time: 'The liability period', count: 'The liability limit' }],
  [/\b(renew|extend)\w*\b.*\bnotice|\bnotice\b.*\brenew/i, { time: 'A renewal period' }],
  [/\bnotice\b/i, { time: 'The notice period' }],
  [/\b(cure|remed(y|ied)|rectif)/i, { time: 'The time to fix a breach' }],
  [/\bconfidential/i, { time: 'The confidentiality period' }],
  [/\bwarrant|\bguarantee/i, { time: 'The warranty period' }],
  [/\bprobation/i, { time: 'The probation period' }],
  [/\bcompet|\bsolicit/i, { time: 'The restriction period' }],
  [/\bdeposit|\badvance\b|\bupfront|\bretainer/i, { money: 'The deposit', percent: 'The deposit' }],
  [/\bdiscount/i, { percent: 'The discount', money: 'The discount' }],
  [/\bcommission/i, { percent: 'The commission', money: 'The commission' }],
  [/\broyalt/i, { percent: 'The royalty', money: 'The royalty' }],
  [/\bincrease|\buplift|\bescalat/i, { percent: 'The price increase' }],
  [/\b(vat|tax)\b/i, { percent: 'The tax rate' }],
  [/\brent\b/i, { money: 'The rent' }],
  [/\bsalar|\bwage|\bremuneration/i, { money: 'The salary' }],
  [/\binvoice|\bpay(s|able|ment|ments)?\b|\bpaid\b/i, { time: 'The payment time', money: 'The amount to pay' }],
  [/\bfee|\bprice|\bcost/i, { money: 'The price' }],
  [/\b(term|period|duration)\b/i, { time: 'The length of the contract' }],
  [/\bdeliver|\bcomplet/i, { time: 'The delivery time', date: 'The delivery date' }],
  [/\bstart|\bcommenc|\beffective/i, { date: 'The start date' }],
  [/\bexpir|\bend(s|ing)?\b|\bterminat/i, { date: 'The end date' }],
  [/\bhour/i, { time: 'The number of hours' }],
];
const topicOf = (sentence, kind) => { for (const [re, names] of TOPICS) if (names[kind] && re.test(sentence)) return names[kind]; return null; };
export const RISKY = [
  [/\bliab/i, 'liability'], [/\bindemni/i, 'indemnity'], [/\bterminat/i, 'ending the contract'], [/\brenew/i, 'renewal'], [/\bintellectual property|\bcopyright|\bownership|\bassign(s|ment)? .*rights/i, 'ownership of the work'],
  [/\bnon-?\s?compet|\bnon-?\s?solicit|\bexclusiv/i, 'exclusivity'], [/\bgoverning law|\bjurisdiction|\barbitrat/i, 'which courts or law apply'], [/\bconfidential/i, 'confidentiality'], [/\bpenalt|\bliquidated damages/i, 'penalties'],
  [/\bpric(e|es|ing)\b.*\b(rise|increase|change|adjust|review)/i, 'price increases'], [/\bpay(ment|able)?\b|\bfees?\b|\binvoice|\brefund/i, 'payment'], [/\bwarrant/i, 'warranties'], [/\bpersonal data|\bdata protection/i, 'personal data'], [/\binsur/i, 'insurance'], [/\baudit/i, 'audit rights'], [/\bassign|\btransfer/i, 'transferring the contract'],
];
export const riskOf = (s) => RISKY.find(([re]) => re.test(s))?.[1] ?? null;

const MUST = ['shall', 'must', 'will'], FREE = ['may', 'should', 'can', 'could', 'might'];
const SOFTEN = [['reasonable', 'endeavours'], ['reasonable', 'efforts'], ['best', 'endeavours'], ['best', 'efforts'], ['endeavour', 'to'], ['endeavor', 'to'], ['aim', 'to'], ['try', 'to'], ['seek', 'to'], ['where', 'possible'], ['if', 'possible'], ['as', 'far', 'as', 'possible']];
const NOT = new Set(['not', 'no', 'never', 'neither', 'nor', 'cannot', "n't", 'none', 'nothing', "won't", "can't", "don't", "shan't", "isn't", "doesn't",
  // The same word in the other languages people most often sign contracts in
  'لا', 'لن', 'لم', 'ليس', 'ليست', 'nicht', 'kein', 'keine', 'keinen', 'pas', 'jamais', 'não', 'nunca', 'niet', 'geen', 'не', 'नहीं', '不']);
// Swapping one of these for the other changes the meaning.
const OPPOSITES = [
  ['and', 'or', 'read', 'Both things were needed, now one is enough', 'One thing was enough, now both are needed'],
  ['including', 'excluding', 'big', 'What follows used to count, now it doesn\u2019t', 'What follows was left out, now it counts'],
  ['include', 'exclude', 'big', 'What follows used to count, now it doesn\u2019t', 'What follows was left out, now it counts'],
  ['includes', 'excludes', 'big', 'What follows used to count, now it doesn\u2019t', 'What follows was left out, now it counts'],
  ['before', 'after', 'big', 'The timing is now the other way round', 'The timing is now the other way round'],
  ['minimum', 'maximum', 'big', 'A lowest amount became a highest amount', 'A highest amount became a lowest amount'],
  ['least', 'most', 'big', 'A lowest amount became a highest amount', 'A highest amount became a lowest amount'],
  ['more', 'less', 'big', 'The comparison is now the other way round', 'The comparison is now the other way round'],
  ['greater', 'lesser', 'big', 'It used to be the higher of the two, now it is the lower', 'It used to be the lower of the two, now it is the higher'],
  ['higher', 'lower', 'big', 'The comparison is now the other way round', 'The comparison is now the other way round'],
  ['exclusive', 'inclusive', 'big', 'The price used to leave this out, now it covers it', 'The price used to cover this, now it comes on top'],
  ['gross', 'net', 'big', 'The sum is now worked out after deductions', 'The sum is now worked out before deductions'],
  ['revocable', 'irrevocable', 'big', 'It could be taken back, now it can\u2019t', 'It couldn\u2019t be taken back, now it can'],
  ['refundable', 'nonrefundable', 'big', 'The money could be returned, now it can\u2019t', 'The money couldn\u2019t be returned, now it can'],
  ['direct', 'indirect', 'big', 'This now covers a different kind of loss', 'This now covers a different kind of loss'],
  ['permanent', 'temporary', 'big', 'It no longer lasts for good', 'It now lasts for good'],
  ['perpetual', 'limited', 'big', 'It no longer lasts forever', 'It now lasts forever'],
  ['joint', 'several', 'big', 'Who can be made to pay the whole amount has changed', 'Who can be made to pay the whole amount has changed'],
  ['accept', 'reject', 'big', 'The sentence now says the opposite', 'The sentence now says the opposite'],
  ['with', 'without', 'big', 'The sentence now says the opposite', 'The sentence now says the opposite'],
  ['all', 'some', 'read', 'It covered everything, now only part', 'It covered part, now everything'],
  ['each', 'either', 'read', 'It covered both, now it can be read as one of them', 'It could be read as one of them, now it covers both'],
  ['calendar', 'business', 'read', 'Weekends and holidays no longer count, so the deadline is later', 'Weekends and holidays now count, so the deadline is sooner'],
  ['calendar', 'working', 'read', 'Weekends and holidays no longer count, so the deadline is later', 'Weekends and holidays now count, so the deadline is sooner'],
  ['monthly', 'annually', 'big', 'How often this happens has changed', 'How often this happens has changed'],
  ['monthly', 'quarterly', 'big', 'How often this happens has changed', 'How often this happens has changed'],
  ['month', 'year', 'big', 'The period is now counted in years', 'The period is now counted in months'],
];
// Small words with a large effect when they come or go. [phrase, level, if removed, if added]
const LOADED = [
  [['prior', 'written', 'consent'], 'big', 'Written permission is no longer needed first', 'Written permission is now needed first'],
  [['written', 'consent'], 'big', 'Written permission is no longer needed', 'Written permission is now needed'],
  [['prior', 'written', 'notice'], 'big', 'Warning in writing is no longer needed first', 'Warning in writing is now needed first'],
  [['sole', 'discretion'], 'big', 'One side no longer decides alone', 'One side can now decide alone, without giving reasons'],
  [['absolute', 'discretion'], 'big', 'One side no longer decides alone', 'One side can now decide alone, without giving reasons'],
  [['without', 'notice'], 'big', 'It can no longer happen without warning', 'It can now happen without warning'],
  [['without', 'cause'], 'big', 'A reason is now needed', 'No reason is needed any more'],
  [['for', 'convenience'], 'big', 'A reason is now needed to end the contract', 'The contract can now be ended without a reason'],
  [['non', '-', 'exclusive'], 'big', 'The \u201cnon\u201d is gone, so this may now be exclusive', 'This is no longer exclusive'],
  [['non', '-', 'refundable'], 'big', 'The money may now be returned', 'The money can no longer be returned'],
  [['non', '-', 'transferable'], 'read', 'This may now be passed on to others', 'This can no longer be passed on to others'],
  [['automatically'], 'big', 'It no longer happens by itself', 'It now happens by itself, without anyone acting'],
  [['irrevocably'], 'big', 'It can now be taken back', 'It can no longer be taken back'],
  [['irrevocable'], 'big', 'It can now be taken back', 'It can no longer be taken back'],
  [['perpetual'], 'big', 'It no longer lasts forever', 'It now lasts forever'],
  [['exclusive'], 'big', 'This is no longer exclusive', 'This is now exclusive, so nobody else can be used'],
  [['exclusively'], 'big', 'This is no longer exclusive', 'This is now exclusive'],
  [['unlimited'], 'big', 'There is a limit now, or none is named', 'There is no limit any more'],
  [['gross', 'negligence'], 'big', 'The level of fault that counts has changed', 'The level of fault that counts has changed'],
  [['up', 'to'], 'big', 'The amount is no longer an upper limit', 'The amount is now an upper limit, not a promise'],
  [['at', 'least'], 'big', 'The amount is no longer a minimum', 'The amount is now a minimum'],
  [['approximately'], 'read', 'The figure is now exact', 'The figure is no longer exact'],
  [['estimated'], 'read', 'The figure is now firm', 'The figure is now only an estimate'],
  [['unless'], 'big', 'An exception is gone', 'There is an exception now'],
  [['except'], 'big', 'An exception is gone', 'There is an exception now'],
  [['subject', 'to'], 'read', 'A condition is gone', 'There is a condition now'],
  [['provided', 'that'], 'read', 'A condition is gone', 'There is a condition now'],
  [['only'], 'read', 'A restriction is gone', 'There is a restriction now'],
  [['solely'], 'read', 'A restriction is gone', 'There is a restriction now'],
  [['reasonable'], 'read', 'It no longer has to be reasonable', 'It now has to be reasonable'],
  [['reasonably'], 'read', 'It no longer has to be reasonable', 'It now has to be reasonable'],
  [['material'], 'read', 'Small problems now count too', 'Only serious problems count now'],
  [['immediately'], 'read', 'It no longer has to happen at once', 'It now happens at once'],
  [['jointly'], 'read', 'It is no longer done or owed together', 'It is now done or owed together'],
  [['mutual'], 'big', 'It no longer clearly covers both sides', 'It now covers both sides'],
  [['mutually'], 'read', 'It no longer clearly covers both sides', 'It now covers both sides'],
  [['written'], 'read', 'It no longer has to be in writing', 'It now has to be in writing'],
  [['business'], 'read', 'Weekends and holidays now count, so the deadline is sooner', 'Weekends and holidays no longer count, so the deadline is later'],
  [['working'], 'read', 'Weekends and holidays now count, so the deadline is sooner', 'Weekends and holidays no longer count, so the deadline is later'],
  [['known'], 'read', 'It now covers things nobody knew about', 'It only covers known things now'],
];
const ROLES = 'client customer supplier vendor contractor subcontractor consultant provider company agency landlord tenant lessor lessee employer employee licensor licensee buyer seller purchaser lender borrower guarantor agent principal publisher author artist freelancer owner operator discloser recipient distributor manufacturer partner investor founder franchisor franchisee insurer insured'.split(' ');

/** Names the parties go by: a common role word, or anything defined as ("Name"). */
export function partiesIn(paras) {
  const found = new Set();
  for (const p of paras) for (let i = 0; i + 1 < p.toks.length; i++) {
    const t = p.toks[i];
    if (t.kind === 'w' && /^\p{Lu}/u.test(t.t) && ROLES.includes(t.k.toLowerCase().replace(/'s$/, ''))) found.add(t.k.replace(/'s$/, ''));
    if (p.i < 25 && t.k === '"' && p.toks[i + 1].kind === 'w' && p.toks[i + 2]?.k === '"' && p.toks.slice(Math.max(0, i - 3), i).some((x) => x.k === '(') && /\b(ltd|limited|llc|llp|inc|gmbh|plc|fze?|fzco|company|person|individual|corporation|partnership|address|registered|licen[cs]e)\b/i.test(textOf(p.toks))) found.add(p.toks[i + 1].k);
  }
  return found;
}

const IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/, EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/;

/** toks of one side of a sentence, each with .hit when it is part of the edit */
const keys = (l) => l.map((t) => t.k.toLowerCase());
const holds = (list, phrase) => { for (let i = 0; i + phrase.length <= list.length; i++) if (phrase.every((w, n) => list[i + n] === w)) return i; return -1; };

const period = (x) => `${num(x.value)}${x.working ? ' business' : ''} ${x.unit}${x.value === 1 ? '' : 's'}`;
const money = (x) => (/^\p{L}/u.test(x.unit) ? `${x.unit} ${num(x.value)}` : `${x.unit}${num(x.value)}`);
const show = (x) => (x.kind === 'time' ? period(x) : x.kind === 'money' ? money(x) : x.kind === 'percent' ? `${num(x.value)}%` : x.kind === 'date' ? new Date(x.value * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(x.hasYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }) : num(x.value));
const compare = (a, b) => {
  if (a.kind === 'date') {
    if (a.hasYear !== b.hasYear) return '';
    const d = Math.round(b.value - a.value), n = Math.abs(d);
    return d ? `${num(n)} day${n === 1 ? '' : 's'} ${d > 0 ? 'later' : 'earlier'}` : '';
  }
  const x = a.kind === 'time' ? a.days : a.value, y = b.kind === 'time' ? b.days : b.value;
  if (!(x > 0) || !(y >= 0) || (a.kind === 'money' && a.unit !== b.unit)) return '';
  const r = y / x, time = a.kind === 'time';
  if (Math.abs(r - 1) < 0.005) return '';
  if (r >= 1.95) return Math.abs(r - 2) < 0.05 ? (time ? 'twice as long' : 'twice as much') : `${num(Number(r.toFixed(1)))} times as ${time ? 'long' : 'much'}`;
  if (Math.abs(r - 0.5) < 0.02) return time ? 'half as long' : 'half as much';
  return `${Math.max(1, Math.round(Math.abs(r - 1) * 100))}% ${time ? (r > 1 ? 'longer' : 'shorter') : r > 1 ? 'higher' : 'lower'}`;
};

export function explain({ before, after, parties = new Set(), heading = '' }) {
  const out = [], add = (level, title, why = '') => { if (!out.some((r) => r.title === title)) out.push({ level, title, why }); };
  const del = before.filter((t) => t.hit), ins = after.filter((t) => t.hit), D = keys(del), I = keys(ins);
  const A = textOf(before), B = textOf(after), dt = textOf(del), it = textOf(ins), context = `${heading} ${B || A}`;
  const lower = (s) => s.replace(/\s+/g, ' ').trim();

  // Tricks first
  for (const t of ins) {
    const s = lookalike(t.t);
    if (s) add('big', `${q(t.t.replace(INVISIBLE, ''))} is written with ${s} lookalike letters`, 'It looks the same on screen, but it is a different word. Searches and defined terms will miss it.');
  }

  // Bank details, email addresses, phone numbers
  const ibA = IBAN.exec(A.replace(/\s+/g, ' ')), ibB = IBAN.exec(B.replace(/\s+/g, ' '));
  const longA = del.find((t) => /^\D?\d{8,}$/.test(t.t.replace(/[\s-]/g, ''))), longB = ins.find((t) => /^\D?\d{8,}$/.test(t.t.replace(/[\s-]/g, '')));
  if ((ibA && ibB && ibA[0] !== ibB[0]) || (longA && longB && /\b(account|iban|swift|bic|bank|routing|sort code)\b/i.test(`${A} ${B}`))) add('big', 'The bank details were changed', 'Call the other side on a number you already have before you pay anything. This is how invoice fraud works.');
  const nearAccount = (toks) => toks.some((t, i) => t.hit && t.kind === 'n' && toks.slice(Math.max(0, i - 8), i).some((w) => /^(account|iban|swift|bic|sort|routing)$/i.test(w.k)));
  if (!out.length && nearAccount(before) && nearAccount(after)) add('big', 'The bank details were changed', 'Call the other side on a number you already have before you pay anything. This is how invoice fraud works.');
  const bank = out.some((r) => r.title.startsWith('The bank'));
  const mailA = EMAIL.exec(A.replace(/\s*([@.])\s*/g, '$1')), mailB = EMAIL.exec(B.replace(/\s*([@.])\s*/g, '$1'));
  if (mailA && mailB && mailA[0] !== mailB[0] && (dt || it)) add('big', `The email address changed from ${mailA[0]} to ${mailB[0]}`, 'Check that it really belongs to them.');

  // Amounts, periods, dates
  const touched = (toks) => quantities(toks).filter((x) => toks.slice(x.from, x.to + 1).some((t) => t.hit));
  const qa = bank ? [] : touched(before), qb = bank ? [] : touched(after);
  const used = new Set();
  for (const x of qa) {
    const y = qb.find((o) => o.kind === x.kind && !used.has(o)) ?? qb.find((o) => !used.has(o));
    if (!y) continue;
    used.add(y);
    if (y.words !== null && y.words !== undefined && y.words !== y.value) { add('big', `The words say ${num(y.words)}, the figure says ${num(y.value)}`, 'When the two disagree, courts often go with the words. Ask which one is meant.'); continue; }
    if (x.kind === y.kind && x.value === y.value && x.unit === y.unit && !x.working === !y.working) continue;
    const next = after[y.to + 1], thing = y.kind === 'count' && next?.kind === 'w' && /^\p{Ll}{3,}s$/u.test(next.t) ? `The number of ${next.t}` : null;
    const kind = y.kind, name = thing ?? topicOf(context, kind) ?? { time: 'A period', money: 'An amount', percent: 'A percentage', date: 'A date', count: 'A number' }[kind];
    const diff = x.kind === y.kind ? compare(x, y) : '';
    add('big', `${name} went from ${show(x)} to ${show(y)}`, diff ? `That is ${diff}.` : y.unclear ? 'This date can be read two ways: day first or month first.' : '');
  }
  if (!qa.length) for (const y of qb) if (y.words !== null && y.words !== undefined && y.words !== y.value) add('big', `The words say ${num(y.words)}, the figure says ${num(y.value)}`, 'When the two disagree, courts often go with the words. Ask which one is meant.');

  // A single word that is one letter off
  if (!out.length && del.length === 1 && ins.length === 1 && near(D[0], I[0])) { add('small', `${q(dt)} became ${q(it)}`, 'It looks like a spelling fix.'); return out; }

  // Yes and no
  const isNot = (k) => NOT.has(k) || /n't$/.test(k), nd = D.filter(isNot).length, ni = I.filter(isNot).length;
  if (nd !== ni) {
    const word = (nd > ni ? del : ins).find((t) => isNot(t.k.toLowerCase())).t, small = D.length + I.length <= 6;
    add('big', `${q(word)} was ${nd > ni ? 'removed' : 'added'}`, small ? 'The sentence now says the opposite.' : 'That can turn the sentence around. Read it again.');
  }

  // Duty and choice
  const must = (l) => l.find((k) => MUST.includes(k)), free = (l) => l.find((k) => FREE.includes(k));
  if (must(D) && free(I) && !must(I)) add('big', `${q(must(D))} became ${q(free(I))}`, 'It was a duty. Now it\u2019s a choice.');
  else if (free(D) && must(I) && !must(D)) add('big', `${q(free(D))} became ${q(must(I))}`, 'It was a choice. Now it\u2019s a duty.');
  for (const s of SOFTEN) { const a = holds(D, s) >= 0, b = holds(I, s) >= 0; if (a !== b) { add('big', `${q(s.join(' '))} was ${b ? 'added' : 'removed'}`, b ? 'A firm promise became an attempt.' : 'An attempt became a firm promise.'); break; } }

  // Who
  const party = (l) => { const s = new Set(); for (const t of l) { const k = t.k.replace(/'s$/, ''); if (parties.has(k)) s.add(k); } return [...s]; };
  const pd = party(del), pi = party(ins), both = (l) => holds(l, ['either', 'party']) >= 0 || holds(l, ['each', 'party']) >= 0 || holds(l, ['both', 'parties']) >= 0 || holds(l, ['the', 'parties']) >= 0 || (l.length <= 3 && l.some((k) => /^(either|each|both|mutual)$/.test(k)));
  if (pd.length === 1 && pi.length === 1 && pd[0] !== pi[0]) add('big', `${q(pd[0])} became ${q(pi[0])}`, 'The sentence is now about the other side.');
  else if (both(D) && pi.length === 1) add('big', `This covered both sides. Now it only covers the ${pi[0]}`, '');
  else if (pd.length === 1 && both(I)) add('read', `This only covered the ${pd[0]}. Now it covers both sides`, '');

  // Words that change the meaning
  for (const [a, b, level, ab, ba] of OPPOSITES) {
    const has = (l, w) => l.includes(w) || l.includes(`${w}s`);
    if (has(D, a) && has(I, b) && !has(I, a)) add(level, `${q(a)} became ${q(b)}`, `${ab}.`);
    else if (has(D, b) && has(I, a) && !has(I, b)) add(level, `${q(b)} became ${q(a)}`, `${ba}.`);
  }
  const taken = new Set();
  for (const [phrase, level, gone, came] of LOADED) {
    if (phrase.some((w) => taken.has(w))) continue;
    // Look at the whole sentence too: removing "non" from "non-exclusive" only touches part of the phrase.
    const inA = holds(keys(before), phrase), inB = holds(keys(after), phrase), d = inA >= 0 && before.slice(inA, inA + phrase.length).some((t) => t.hit), n = inB >= 0 && after.slice(inB, inB + phrase.length).some((t) => t.hit);
    if (d === n || (d && inB >= 0) || (n && inA >= 0)) continue;
    if (/^(business|working)$/.test(phrase[0]) && !/^days?$/.test(keys(d ? before : after)[(d ? inA : inB) + 1] ?? '')) continue;
    phrase.forEach((w) => taken.add(w));
    if (out.some((r) => r.title.includes(phrase.join(' ')))) continue;
    add(level, `${q(phrase.join(' ').replace(/ - /g, '-'))} was ${d ? 'removed' : 'added'}`, `${d ? gone : came}.`);
  }

  // Reference to another clause
  const ref = (toks) => { for (let i = 0; i + 1 < toks.length; i++) if (/^(clause|section|article|schedule|annex|exhibit|appendix)s?$/i.test(toks[i].k) && toks[i + 1].hit && /^(\p{Nd}|[A-Z]$)/u.test(toks[i + 1].t)) return `${toks[i].t} ${toks[i + 1].t}`; };
  const ra = ref(before), rb = ref(after);
  if (ra && rb && ra !== rb) { const i = out.findIndex((r) => /^A number went/.test(r.title)); if (i >= 0) out.splice(i, 1); add('read', `It now points to ${rb}, not ${ra}`, 'Check that the new clause says what you expect.'); }

  // Governing law and other names
  if (/\b(governed by|governing law|laws? of|jurisdiction|courts? of|seat of)\b/i.test(context) && ins.some((t) => /^\p{Lu}/u.test(t.t)) && del.some((t) => /^\p{Lu}/u.test(t.t)) && !pi.length) add('big', `The law or courts changed from ${short(dt, 40)} to ${short(it, 40)}`, 'This decides where and how a dispute is settled.');

  if (del.some((t) => /^[\u2610\u2611\u2612\u2713]$/.test(t.t)) || ins.some((t) => /^[\u2610\u2611\u2612\u2713]$/.test(t.t))) add('big', ins.some((t) => /^[\u2611\u2612\u2713]$/.test(t.t)) ? 'A box was ticked' : 'A box was unticked');

  if (!out.length) {
    const flat = (l) => l.filter((t) => t.kind !== 'p').map((t) => t.k.toLowerCase()).join('');
    const nameLike = (l) => l.length && l.every((t) => t.kind !== 'w' || /^\p{Lu}/u.test(t.t));
    if (flat(del) === flat(ins)) {
      if (del.some((t) => t.kind !== 'p') && del.filter((t) => t.kind === 'w').map((t) => t.k).join() !== ins.filter((t) => t.kind === 'w').map((t) => t.k).join()) add('small', 'Capital letters changed', 'This matters only if the word is a defined term.');
      else add('small', del.length && !ins.length ? 'Punctuation removed' : !del.length ? 'Punctuation added' : 'Punctuation changed', 'A comma can matter in a list. Usually it doesn\u2019t.');
    } else if (qb.length && !qa.length && ins.length <= 8) add('read', `${show(qb[0])} was added`);
    else if (qa.length && !qb.length && del.length <= 8) add('read', `${show(qa[0])} was removed`);
    else if (del.length && ins.length && nameLike(del) && nameLike(ins) && del.length <= 8 && ins.length <= 8 && before.findIndex((t) => t.hit) > 0) add('read', `${q(short(dt, 50))} became ${q(short(it, 50))}`, 'A name or defined term changed.');
    else if (del.length && ins.length) {
      add('read', del.length + ins.length <= 10 ? `${q(short(dt, 50))} became ${q(short(it, 50))}` : 'The wording was rewritten');
    } else {
      const l = del.length ? del : ins, risk = l.length > 5 ? riskOf(textOf(l)) : null, verb = del.length ? 'removed' : 'added';
      if (l.length <= 6) add('read', `${q(textOf(l))} was ${verb}`);
      else add(risk ? 'big' : 'read', risk ? `Wording about ${risk} was ${verb}` : `A part of the sentence was ${verb}`);
    }
  }
  return out.sort((a, b) => rank(a.level) - rank(b.level));
}

const near = (a, b) => { // one or two letters apart, in a word long enough for that to be a typo
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || /^(un|in|im|non|dis|ir)/.test(a) !== /^(un|in|im|non|dis|ir)/.test(b)) return false;
  if (/(or|ee|er|ed|ing)$/.test(a) && a.slice(-2) !== b.slice(-2)) return false; // licensor and licensee
  let p = 0; while (p < a.length && a[p] === b[p]) p++;
  let s = 0; while (s < Math.min(a.length, b.length) - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return Math.max(a.length, b.length) - p - s <= 2 && p > 1;
};
