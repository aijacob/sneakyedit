import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../src/index.js';
import { sample } from './helpers.js';

test('website contract: eight edits, five of them not marked', () => {
  const r = compare(sample('website-sent.docx'), sample('website-returned.docx'));
  assert.equal(r.headline, '8 changes. 5 aren\u2019t marked.');
  assert.deepEqual(r.changes.filter((c) => c.silent).map((c) => c.where.split(',')[0]), ['Clause 2.2', 'Clause 2.4', 'Clause 3.1', 'Clause 4.1', 'Clause 5.1']);
  assert.ok(r.notes.some((n) => /Track changes was switched on/.test(n)));
});
test('office lease: Word file against the PDF that came back', () => {
  const r = compare(sample('lease-sent.docx'), sample('lease-returned.pdf'));
  assert.deepEqual(r.changes.map((c) => c.where.split(',')[0]), ['Clause 2.2', 'Clause 3.2', 'Clause 3.3', 'Clause 4.1', 'Clause 5.1']);
  assert.ok(r.changes.some((c) => c.title === 'The bank details were changed'));
  assert.equal(r.counts.unmarked, null);
});
test('a file compared with itself has no changes', () => {
  for (const f of ['website-sent.docx', 'website-returned.docx', 'lease-sent.docx', 'lease-returned.pdf']) assert.equal(compare(sample(f), sample(f)).headline, 'Nothing changed.', f);
});
