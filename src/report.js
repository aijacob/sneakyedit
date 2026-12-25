// The report as Markdown, for pull requests, tickets and email.
const esc = (s) => s.replace(/[\\`*_{}[\]<>#|~]/g, '\\$&').replace(/\s+/g, ' ');
const NAMES = { big: 'Could change the deal', read: 'Worth reading', small: 'Small' };

export function toMarkdown(report) {
  const out = [`# ${report.headline}`, ''];
  if (report.before.name || report.after.name) out.push(`Before: ${esc(report.before.name)}  `, `After: ${esc(report.after.name)}`, '');
  for (const level of Object.keys(NAMES)) {
    const list = report.changes.filter((c) => c.level === level);
    if (!list.length) continue;
    out.push(`## ${NAMES[level]}`, '');
    for (const c of list) {
      const facts = [c.where && esc(c.where), c.silent ? '**not marked**' : c.silent === false ? `marked${c.by ? ` by ${esc(c.by)}` : ''}` : '', c.count > 1 && c.type !== 'numbering' ? `${c.count} places` : ''].filter(Boolean);
      out.push(`### ${esc(c.title)}`, '');
      if (facts.length) out.push(facts.join(', '), '');
      const line = c.segs.map((s) => { if (s.k === '=') return esc(s.s); const lead = /^\s/.test(s.s) ? ' ' : '', t = esc(s.s.trim()); return t ? `${lead}${s.k === '-' ? `~~${t}~~` : `**${t}**`}` : ''; }).join('');
      if (line) out.push(`> ${line}`, '');
      if (c.why) out.push(esc(c.why), '');
      for (const a of c.also) out.push(`Also: ${esc(a.title)}. ${esc(a.why)}`, '');
    }
  }
  if (report.notes.length) out.push('## Good to know', '', ...report.notes.map((n) => `- ${esc(n)}`), '');
  return `${out.join('\n').trim()}\n`;
}
