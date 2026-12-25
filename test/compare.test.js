import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, reply } from '../src/index.js';
import { keyOf } from '../src/tokens.js';

const one = (a, b) => { const r = compare(a, b); assert.equal(r.changes.length, 1, JSON.stringify(r.changes.map((c) => c.title))); return r.changes[0]; };
const says = (a, b, title, level = 'big') => test(title, () => { const c = one(a, b); assert.equal(c.title, title); assert.equal(c.level, level); });

says('The Client shall pay the invoice within 30 days.', 'The Client shall pay the invoice within 60 days.', 'The payment time went from 30 days to 60 days');
says('Liability is limited to AED 250,000 in total.', 'Liability is limited to AED 25,000 in total.', 'The liability limit went from AED 250,000 to AED 25,000');
says('The Supplier may not share the files.', 'The Supplier may share the files.', '\u201cnot\u201d was removed');
says('The Supplier shall fix defects.', 'The Supplier may fix defects.', '\u201cshall\u201d became \u201cmay\u201d');
says('The Supplier shall pay for repairs to the unit.', 'The Client shall pay for repairs to the unit.', '\u201cSupplier\u201d became \u201cClient\u201d');
says('Either party may end this Agreement.', 'The Client may end this Agreement.', 'This covered both sides. Now it only covers the Client');
says('We grant a non-exclusive licence to use the photos.', 'We grant an exclusive licence to use the photos.', '\u201cnon-exclusive\u201d was removed');
says('Pay within thirty (30) days of the invoice.', 'Pay within thirty (60) days of the invoice.', 'The words say 30, the figure says 60');
says('The lease starts on 1 March 2027 for one year.', 'The lease starts on 1 June 2027 for one year.', 'The start date went from 1 March 2027 to 1 June 2027');
says('Refunds are paid within 14 days of the request.', 'Refunds are paid within 14 business days of the request.', '\u201cbusiness\u201d was added', 'read');
says('It is governed by the laws of the United Arab Emirates.', 'It is governed by the laws of England.', 'The law or courts changed from the United Arab Emirates to England');
says('Pay to account number 0145220788 at the bank.', 'Pay to account number 0145227088 at the bank.', 'The bank details were changed');
says('Pay to IBAN AE07 0331 2345 6789 0123 456 only.', 'Pay to IBAN AE07 0331 2345 6789 0132 456 only.', 'The bank details were changed');
says('Send notices to legal@example.com by email.', 'Send notices to legal@examp1e.com by email.', 'The email address changed from legal@example.com to legal@examp1e.com');
says('Use of the Services is free.', 'Use of the Servi\u0441es is free.', '\u201cServi\u0441es\u201d is written with Cyrillic lookalike letters');
says('They will recieve the goods.', 'They will receive the goods.', '\u201crecieve\u201d became \u201creceive\u201d', 'small');
says('The Licensor owns the work.', 'The Licensee owns the work.', '\u201cLicensor\u201d became \u201cLicensee\u201d');
says('Goods, services and fees are listed.', 'Goods, services, and fees are listed.', 'Punctuation added', 'small');

test('typography, spacing, number styles and line breaks are not changes', () => {
  assert.equal(compare('The \u201cfee\u201d is 1,000.00 \u2013 paid once.', 'The "fee"  is 1000 - paid\nonce.').headline, 'Nothing changed.');
});
test('4.2 and 4.20 are different, 1,000 and 1.000 are different', () => {
  assert.notEqual(keyOf('4.2'), keyOf('4.20'));
  assert.notEqual(keyOf('1,000'), keyOf('1.000'));
  assert.notEqual(keyOf('1'), keyOf('1.000'));
  assert.equal(keyOf('1,000,000'), keyOf('1000000'));
  assert.equal(keyOf('5.00'), keyOf('5'));
});
test('a clause that moved and changed is caught', () => {
  const A = ['1. The Supplier delivers the goods to the warehouse in Dubai every Monday morning.', '2. The Client checks the goods on arrival and reports any defects within 5 days.', '3. Prices include packaging and exclude transport to other cities.', '4. The Supplier keeps records of every delivery for three years.'];
  const r = compare(A.join('\n\n'), [A[0], '2. Prices include packaging and exclude transport to other cities.', '3. The Supplier keeps records of every delivery for three years.', '4. The Client checks the goods on arrival and reports any defects within 2 days.'].join('\n\n'));
  assert.ok(r.changes.some((c) => c.title === 'A clause was moved and changed'));
  assert.ok(r.changes.some((c) => /from 5 days to 2 days/.test(c.title) && c.level === 'big'));
});
test('a removed clause that shifts numbers breaks a cross reference', () => {
  const r = compare('1.1 Late payment carries interest every month.\n1.2 The deposit is returned at the end.\n1.3 Clause 1.1 survives the end of this contract.\n1.4 Notices are sent by post only.', '1.1 The deposit is returned at the end.\n1.2 Clause 1.1 survives the end of this contract.\n1.3 Notices are sent by post only.');
  assert.ok(r.changes.some((c) => c.title === 'Clause 1.1 now means something else' && c.level === 'big'));
  assert.ok(r.changes.some((c) => c.type === 'removed'));
});
test('a name swapped everywhere is one small change', () => {
  const t = (n) => `The ${n} orders the goods.\n\nThe ${n} pays on time.\n\nThe ${n} signs here.\n\nThe Supplier sends an invoice.`;
  const c = one(t('Client'), t('Customer'));
  assert.equal(c.count, 3); assert.equal(c.level, 'small'); assert.match(c.title, /renamed/);
});
test('Arabic: numbers and "not" are understood', () => {
  const r = compare('\u0644\u0627 \u064a\u062c\u0648\u0632 \u0625\u0646\u0647\u0627\u0621 \u0627\u0644\u0639\u0642\u062f \u0642\u0628\u0644 \u0663\u0660 \u064a\u0648\u0645\u0627.', '\u064a\u062c\u0648\u0632 \u0625\u0646\u0647\u0627\u0621 \u0627\u0644\u0639\u0642\u062f \u0642\u0628\u0644 90 \u064a\u0648\u0645\u0627.');
  assert.ok(r.changes.some((c) => /from 30 days to 90 days/.test(c.title))); assert.ok(r.changes.some((c) => /\u0644\u0627.*removed/.test(c.title)));
});
test('words that disagree with figures in your own version are mentioned, not blamed', () => {
  const r = compare('Pay within thirty (60) days.', 'Pay within thirty (60) days.');
  assert.equal(r.changes.length, 0); assert.match(r.notes[0], /already in your version/);
});
test('invisible characters inside a word are reported', () => {
  assert.match(compare('The Services are free.', 'The Serv\u200bices are free.').changes[0].title, /Invisible characters/);
});
test('the reply lists only what needs an answer', () => {
  const r = compare('Pay in 30 days. Goods, services and fees.', 'Pay in 60 days. Goods, services, and fees.');
  const m = reply(r);
  assert.match(m, /1\. .*30 days to 60 days/); assert.doesNotMatch(m, /2\. /); assert.equal(reply(compare('a', 'a')), '');
});
test('a 40,000 word document finishes quickly even when half of it is reordered', () => {
  const para = (i) => `Section text number ${i} says that item ${i * 7 % 991} is delivered to place ${i * 13 % 877} by the Supplier and is checked by the Client.`;
  const n = Array.from({ length: 1800 }, (_, i) => para(i)), m = [...n.slice(900), ...n.slice(0, 900)], t = performance.now();
  compare(n.join('\n\n'), m.join('\n\n'));
  assert.ok(performance.now() - t < 20000);
});
