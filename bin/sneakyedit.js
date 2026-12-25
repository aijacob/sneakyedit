#!/usr/bin/env node
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, relative, resolve } from 'node:path';
import { compare, reply, EXTENSIONS } from '../src/index.js';
import { toMarkdown } from '../src/report.js';

const HELP = `sneakyedit: see what they changed and didn't mention

  sneakyedit <what you sent> <what came back>
  sneakyedit --since <commit> <file>     compare a file with its older version in git

Reads Word (.docx), PDF, OpenDocument (.odt), .txt and .md, in any mix.

  --only-unmarked     leave out edits that are marked as tracked changes
  --reply             also write a message you can send back
  --markdown <file>   save the report as Markdown
  --json              output for scripts
  --fail-on <level>   exit with 1 at this level: big (default), read, small, never
  --version, --help

Exit codes: 0 nothing at that level, 1 found something, 2 could not compare.
Nothing leaves your computer.`;

const args = process.argv.slice(2), files = [], opt = { failOn: 'big' };
const quit = (msg) => { console.error(`sneakyedit: ${msg}`); process.exit(2); };
while (args.length) {
  const a = args.shift(), value = () => args.shift() ?? quit(`${a} needs a value`);
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--version' || a === '-v') { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version); process.exit(0); }
  else if (a === '--json') opt.json = true;
  else if (a === '--reply') opt.reply = true;
  else if (a === '--only-unmarked') opt.unmarked = true;
  else if (a === '--markdown') opt.markdown = value();
  else if (a === '--since') opt.since = value();
  else if (a === '--fail-on') { opt.failOn = value(); if (!['big', 'read', 'small', 'never'].includes(opt.failOn)) quit('--fail-on takes big, read, small or never'); }
  else if (a.startsWith('-') && a !== '-') quit(`I don't know the option ${a}. Try --help`);
  else files.push(a);
}
if (!files.length) { console.log(HELP); process.exit(2); }
if (files.length !== (opt.since ? 1 : 2)) quit(opt.since ? 'give one file with --since' : 'give two files: what you sent, then what came back');

const load = (f) => {
  try { if (statSync(f).isDirectory()) quit(`${f} is a folder`); return new Uint8Array(readFileSync(f)); } catch (e) { return quit(e.code === 'ENOENT' ? `${f} was not found` : `${f} could not be opened`); }
};
const fromGit = (f, ref) => {
  if (ref.startsWith('-')) quit('that is not a commit');
  const git = (...a) => execFileSync('git', a, { cwd: dirname(resolve(f)), maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] });
  try { const top = git('rev-parse', '--show-toplevel').toString().trim(); return new Uint8Array(git('show', `${ref}:${relative(top, resolve(f)).replace(/\\/g, '/')}`)); } catch { return quit(`${f} was not found in ${ref}`); }
};

const [one, two] = opt.since ? [files[0], files[0]] : files;
let report;
try {
  report = compare(opt.since ? fromGit(one, opt.since) : load(one), load(two), { beforeName: opt.since ? `${basename(one)} (${opt.since})` : basename(one), afterName: basename(two) });
} catch (e) {
  const known = /^(This|Only) /.test(e.message);
  quit(known ? e.message : `these files could not be compared. They may be damaged (supported: ${EXTENSIONS.join(', ')})`);
}
if (opt.unmarked) report.changes = report.changes.filter((c) => c.silent !== false);
if (opt.markdown) writeFileSync(opt.markdown, toMarkdown(report));

const levels = ['big', 'read', 'small'], bad = opt.failOn !== 'never' && report.changes.some((c) => levels.indexOf(c.level) <= levels.indexOf(opt.failOn));
if (opt.json) console.log(JSON.stringify({ ...report, ...(opt.reply ? { reply: reply(report) } : {}) }, null, 2));
else {
  const color = process.stdout.isTTY && !process.env.NO_COLOR, paint = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
  // Text from a file must never be able to send commands to the terminal
  const safe = (s) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '');
  const width = Math.min(process.stdout.columns || 100, 100);
  const wrap = (parts, pad) => {
    let line = pad, len = pad.length;
    const out = [];
    for (const [style, s] of parts) for (const w of safe(s).match(/\s+|\S+/g) ?? []) {
      if (len + w.length > width && w.trim()) { out.push(line); line = pad; len = pad.length; }
      if (len === pad.length && !w.trim()) continue;
      line += style ? paint(style, w) : w; len += w.length;
    }
    return [...out, line].join('\n');
  };
  const NAME = { big: ['1;31', 'Could change the deal'], read: ['1;33', 'Worth reading'], small: ['1;2', 'Small'] };
  console.log(`\n${paint('1', report.headline)}`);
  if (!report.changes.length) console.log(report.counts.total ? 'All of them are marked as tracked changes.' : 'Every word is the same. Pictures, fonts and layout are not compared.');
  for (const l of levels) {
    const list = report.changes.filter((c) => c.level === l);
    if (!list.length) continue;
    console.log(`\n${paint(NAME[l][0], NAME[l][1])}`);
    for (const c of list) {
      const tag = c.silent ? paint('41;97', ' not marked ') : c.silent === false ? paint('2', `marked${c.by ? ` by ${safe(c.by)}` : ''}`) : '';
      console.log(`\n  ${paint('1', safe(c.title))}${c.count > 1 && c.type !== 'numbering' ? ` (${c.count} places)` : ''}${tag ? `  ${tag}` : ''}`);
      if (c.where) console.log(`  ${paint('2', safe(c.where))}`);
      const parts = c.segs.flatMap((s) => (s.k === '=' ? [['', s.s]] : color ? [[s.k === '-' ? '31;9' : '32;4', s.s]] : [['', `${/^\s/.test(s.s) ? ' ' : ''}${s.k === '-' ? '[-' : '{+'}${s.s.trimStart()}${s.k === '-' ? '-]' : '+}'}`]]));
      if (parts.length) console.log(wrap(parts, '    '));
      if (c.why) console.log(wrap([['', c.why]], '  '));
      for (const a of c.also) console.log(wrap([['', `Also: ${a.title}. ${a.why}`]], '  '));
    }
  }
  if (report.notes.length) { console.log(`\n${paint('1', 'Good to know')}`); for (const n of report.notes) console.log(wrap([['', n]], '  ')); }
  if (opt.reply) console.log(`\n${paint('1', 'A message you can send')}\n\n${safe(reply(report)) || 'There is nothing to ask about.'}`);
  console.log('');
}
process.exitCode = bad ? 1 : 0;
