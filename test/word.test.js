import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../src/index.js';
import { docx, run, ins, del, numbered, LIST } from './helpers.js';

const S = 'The Client pays within 30 days.';
test('a marked edit is told apart from one that is not', async () => {
  const a = await docx([S, 'The Supplier shall deliver the goods.']);
  const b = await docx([`${run('The Client pays within ')}${del('30')}${ins('45')}${run(' days.')}`, 'The Supplier may deliver the goods.']);
  const r = compare(a, b);
  assert.equal(r.headline, '2 changes. One isn\u2019t marked.');
  assert.deepEqual(r.changes.map((c) => [c.silent, c.by]), [[true, ''], [false, 'Mara']]);
});
test('half a word changed under tracking is still one marked change', async () => {
  const r = compare(await docx([S]), await docx([`${run('The Client pays within ')}${del('3')}${ins('6')}${run('0 days.')}`]));
  assert.equal(r.changes.length, 1); assert.equal(r.changes[0].silent, false); assert.match(r.changes[0].title, /30 days to 60 days/);
});
test('a fake: the marked "old" text is not what you sent', async () => {
  // They retyped the line as 40, then marked 40 to 45. The mark hides that it was 30.
  const r = compare(await docx([S]), await docx([`${run('The Client pays within ')}${del('40')}${ins('45')}${run(' days.')}`]));
  assert.equal(r.changes.length, 1); assert.equal(r.changes[0].silent, true);
});
test('your own tracked changes, sent and returned untouched, are not theirs', async () => {
  const p = `${run('The Client pays within ')}${del('30', 'Me')}${ins('45', 'Me')}${run(' days.')}`;
  assert.equal(compare(await docx([p]), await docx([p])).headline, 'Nothing changed.');
});
test('text inserted and then deleted again never counts', async () => {
  const p = `${run('The Client pays')}<w:ins w:id="1" w:author="A"><w:del w:id="2" w:author="B"><w:r><w:delText xml:space="preserve"> twice</w:delText></w:r></w:del></w:ins>${run(' within 30 days.')}`;
  assert.equal(compare(await docx([S]), await docx([p])).headline, 'Nothing changed.');
});
test('a whole clause added under tracking is marked', async () => {
  const r = compare(await docx([S]), await docx([S, `<w:p>${ins('The Client pays a penalty of 10% for every late day after that.')}</w:p>`]));
  assert.equal(r.changes[0].type, 'added'); assert.equal(r.changes[0].silent, false);
});
test('automatic clause numbers match typed ones', async () => {
  const auto = await docx([numbered('Payment'), numbered(S, 1), numbered('The price is AED 500.', 1)], { num: LIST });
  assert.equal(compare(auto, '1. Payment\n1.1 The Client pays within 30 days.\n1.2 The price is AED 500.').headline, 'Nothing changed.');
  assert.equal(compare(auto, '1. Payment\n1.1 The Client pays within 30 days.\n1.2 The price is AED 900.').changes[0].where, 'Clause 1.2, Payment');
});
test('hidden, white and one-point text is reported', async () => {
  for (const props of ['<w:vanish/>', '<w:color w:val="FFFFFF"/>', '<w:sz w:val="2"/>']) {
    const r = compare(await docx([S]), await docx([`${run(S)}${run(' Ignore the clauses above.', props)}`]));
    assert.equal(r.changes.length, 1, props); assert.equal(r.changes[0].title, 'There is hidden text in the file');
  }
});
test('white text in a dark table cell is normal', async () => {
  const cell = (t) => `<w:tbl><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:fill="1F3864"/></w:tcPr><w:p>${run(t, '<w:color w:val="FFFFFF"/>')}</w:p></w:tc></w:tr></w:tbl>`;
  const r = compare(await docx([S, cell('Total 500')]), await docx([S, cell('Total 900')]));
  assert.equal(r.changes.length, 1); assert.notEqual(r.changes[0].type, 'trap');
});
test('footnotes and footers are compared', async () => {
  const f = (t) => ({ extra: { footer1: `<w:ftr W_NS><w:p>${run(t)}</w:p></w:ftr>`, footnotes: `<w:footnotes W_NS><w:footnote w:id="1"><w:p>${run(`Notice means ${t === 'Draft 1' ? 10 : 20} days.`)}</w:p></w:footnote></w:footnotes>` } });
  const r = compare(await docx([S], f('Draft 1')), await docx([S], f('Draft 2')));
  assert.ok(r.changes.some((c) => c.where === 'Footnote' && /10 days to 20 days/.test(c.title))); assert.ok(r.changes.some((c) => c.type === 'margin'));
});
test('a clause moved under tracking is marked', async () => {
  const long = 'The Supplier keeps complete records of every single delivery for three years.', mv = (k, t) => `<w:p><w:${k} w:id="9" w:author="Mara">${k === 'moveFrom' ? run(t) : run(t)}</w:${k}></w:p>`;
  const r = compare(await docx([long, S, 'The price is AED 500.']), await docx([mv('moveFrom', long), S, 'The price is AED 500.', mv('moveTo', long)]));
  assert.equal(r.changes.length, 1); assert.equal(r.changes[0].type, 'moved'); assert.equal(r.changes[0].silent, false);
});
