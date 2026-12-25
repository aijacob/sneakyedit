import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/sneakyedit.js', import.meta.url)), S = (f) => fileURLToPath(new URL(`../samples/${f}`, import.meta.url));
const go = (...a) => spawnSync(process.execPath, [bin, ...a], { encoding: 'utf8' });
const dir = mkdtempSync(join(tmpdir(), 'sneaky-'));

test('exit codes and plain output', () => {
  const r = go(S('website-sent.docx'), S('website-returned.docx'));
  assert.equal(r.status, 1); assert.match(r.stdout, /8 changes\. 5 aren\u2019t marked\./); assert.doesNotMatch(r.stdout, /\x1b/);
  assert.equal(go(S('website-sent.docx'), S('website-sent.docx')).status, 0);
  assert.equal(go(S('website-sent.docx'), 'nope.docx').status, 2);
  assert.equal(go(S('website-sent.docx')).status, 2);
  assert.equal(go(S('website-sent.docx'), S('website-returned.docx'), '--fail-on', 'never').status, 0);
});
test('--json, --reply, --only-unmarked and --markdown', () => {
  const md = join(dir, 'r.md'), r = go(S('website-sent.docx'), S('website-returned.docx'), '--json', '--reply', '--only-unmarked', '--markdown', md), j = JSON.parse(r.stdout);
  assert.equal(j.changes.length, 5); assert.match(j.reply, /aren\u2019t marked/); assert.match(readFileSync(md, 'utf8'), /# 8 changes/);
});
test('text in a file cannot send commands to the terminal', () => {
  writeFileSync(join(dir, 'a.txt'), 'Pay in 30 days.'); writeFileSync(join(dir, 'b.txt'), 'Pay in 60 \x1b]0;owned\x07\x1b[2J days.');
  assert.doesNotMatch(go(join(dir, 'a.txt'), join(dir, 'b.txt')).stdout, /[\x1b\x07]/);
});
test('--since compares with git', () => {
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir });
  const f = join(dir, 'terms.md');
  g('init', '-q'); writeFileSync(f, '# Terms\n\nRefunds take 7 days.\n'); g('add', 'terms.md'); g('commit', '-qm', 'one'); writeFileSync(f, '# Terms\n\nRefunds take 30 days.\n');
  const r = go('--since', 'HEAD', f);
  assert.equal(r.status, 1); assert.match(r.stdout, /7 days to 30 days/);
  // Through a link to a subfolder, where the path git knows is not the path that was typed
  const real = join(dir, 'sub'), link = join(mkdtempSync(join(tmpdir(), 'sneaky-link-')), 'short');
  mkdirSync(real); writeFileSync(join(real, 'nda.md'), 'Keep it secret for 2 years.\n'); g('add', 'sub'); g('commit', '-qm', 'two'); writeFileSync(join(real, 'nda.md'), 'Keep it secret for 5 years.\n');
  symlinkSync(real, link, 'junction');
  assert.match(go('--since', 'HEAD', join(link, 'nda.md')).stdout, /2 years to 5 years/);
  assert.equal(go('--since', 'nope', f).status, 2); assert.equal(go('--since', '--output=x', f).status, 2);
});
