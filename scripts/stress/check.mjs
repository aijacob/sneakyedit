// See plant.py. Prints how many planted edits were found and how many differences were reported that nobody made.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compare } from '../../src/index.js';

const dir = process.argv[2], file = (f) => new Uint8Array(readFileSync(join(dir, f))), list = JSON.parse(readFileSync(join(dir, 'list.json'), 'utf8'));
const words = (s) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
let planted = 0, missed = 0, extra = 0, same = 0, alarms = 0;
for (const n of ['CSA', 'DPA', 'Mutual-NDA', 'psa', 'design-partner-agreement']) for (const [x, y] of [['docx', 'docx'], ['docx', 'pdf'], ['pdf', 'docx'], ['docx', 'odt'], ['md', 'docx'], ['md', 'pdf']]) {
  same++;
  if (compare(file(`${n}.${x}`), file(`${n}.${y}`), { beforeName: `a.${x}`, afterName: `b.${y}` }).changes.length) { alarms++; console.log('false alarm', n, x, y); }
}
for (const ext of ['docx', 'pdf']) for (const o of list) {
  const own = compare(file(`${o.doc}.docx`), file(`m${o.k}.${ext}`)).changes.filter((c) => !['numbering', 'reference', 'moved'].includes(c.type)), used = new Map();
  for (const e of [...o.edits].sort((a, b) => (b.kind === 'removed') - (a.kind === 'removed'))) {
    planted++;
    const gone = words(e.old).filter((w) => !words(e.new).includes(w)), came = words(e.new).filter((w) => !words(e.old).includes(w));
    const hit = own.find((c) => {
      if ((used.get(c) ?? 0) >= c.count) return false;
      const side = (k) => c.segs.filter((s) => s.k === k).map((s) => s.s).join(' '), d = side('-'), a = side('+');
      if (e.kind === 'removed') return c.type === 'removed' && words(d).length > words(e.old).length * 0.7;
      if (e.kind === 'comma') return d.trim() === ',';
      return c.type !== 'removed' && gone.every((w) => words(d).includes(w)) && came.every((w) => words(a).includes(w));
    });
    if (hit) used.set(hit, (used.get(hit) ?? 0) + 1); else { missed++; console.log('missed', ext, o.k, e.kind, e.ctx); }
  }
  extra += Math.max(0, own.reduce((n, c) => n + c.count, 0) - o.edits.length);
}
console.log(`${planted} planted edits, ${missed} missed, ${extra} extra. ${same} comparisons of unchanged text, ${alarms} false alarms.`);
