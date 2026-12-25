import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../src/index.js';
import { docx, sample } from './helpers.js';
import { parseXml, serialize } from '../src/xml.js';

const rand = (seed) => () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
test('damaged files give an error or a result, never a hang', () => {
  for (const f of ['website-returned.docx', 'lease-returned.pdf']) {
    const good = sample(f), r = rand(5);
    for (let k = 0; k < 60; k++) {
      const b = good.slice(0, k % 3 ? good.length : Math.floor(good.length * r()));
      for (let q = 0; q < 25; q++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256);
      const t = performance.now();
      try { compare(good, b); } catch (e) { assert.ok(e instanceof Error && e.message); }
      assert.ok(performance.now() - t < 8000);
    }
  }
});
test('unsupported files say what to do', () => {
  const old = new Uint8Array(600); old.set([0xd0, 0xcf, 0x11, 0xe0]);
  assert.throws(() => compare(old, 'x'), /save it as \.docx/);
  assert.throws(() => compare(new Uint8Array(0), 'x'), /empty/);
  assert.throws(() => compare(new Uint8Array([0x89, 0x50, 0, 0, 1, 2, 3]), 'x'), /Only Word/);
});
test('deeply nested XML does not crash', async () => {
  const deep = `<w:p>${'<w:smartTag>'.repeat(3000)}<w:r><w:t>hello there</w:t></w:r>${'</w:smartTag>'.repeat(3000)}</w:p>`;
  try { compare(await docx(['hello there']), await docx([deep])); } catch (e) { assert.ok(e.message); }
});
test('styles that point at each other do not loop', async () => {
  const styles = '<w:styles W_NS><w:style w:type="paragraph" w:styleId="A"><w:basedOn w:val="B"/></w:style><w:style w:type="paragraph" w:styleId="B"><w:basedOn w:val="A"/></w:style></w:styles>';
  const p = '<w:p><w:pPr><w:pStyle w:val="A"/></w:pPr><w:r><w:t>one two</w:t></w:r></w:p>';
  assert.equal(compare(await docx([p], { extra: { styles } }), 'one two').headline, 'Nothing changed.');
});
test('a small file that is broken at the end cannot keep it busy', () => {
  // unclosed tags and comments after the last ">" used to take hours
  for (const junk of ['<', '<!--', '<a ', '<a b="', '<![CDATA[', '<?x ', '</a ']) {
    const src = `<a><b c="1">Total 5</b></a>${junk.repeat(Math.ceil(300_000 / junk.length))}`, t = Date.now(), root = parseXml(src);
    assert.ok(Date.now() - t < 10_000, junk);
    assert.equal(root.children[0].children[0].children[0].text, 'Total 5');
    assert.equal(serialize(root), src, junk);
  }
});
test('one endless word or number is compared quickly', async () => {
  const t = Date.now();
  compare(await docx(['Total 5']), await docx([`Total 5 ${'1.1'.repeat(60_000)}`]));
  assert.ok(Date.now() - t < 10_000);
});
