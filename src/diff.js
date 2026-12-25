// Finds the smallest honest difference between two token lists.

const STOP = new Set('a an the of to in on at by for with and or as is are be been was were it its this that these those such any each from under into which who whom whose their there his her'.split(' '));
export const isStop = (t) => t.kind === 'p' || STOP.has(t.k.toLowerCase());
const weight = (t) => (t.kind === 'p' ? 1 : t.kind === 'w' && STOP.has(t.k.toLowerCase()) ? 2 : 4);

const CELLS = 1.5e6;

/** Returns pairs [i, j] of matching tokens, in order. */
export function match(A, B) {
  const ids = new Map(), id = (t) => { let n = ids.get(t.k); if (n === undefined) ids.set(t.k, n = ids.size); return n; };
  const a = Int32Array.from(A, id), b = Int32Array.from(B, id), out = [];

  const small = (a0, a1, b0, b1) => {
    const n = a1 - a0, m = b1 - b0, w = m + 1, S = new Int32Array((n + 1) * w), M = new Int32Array((n + 1) * w).fill(-1e9);
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const c = i * w + j, d = c - w - 1;
      if (a[a0 + i - 1] === b[b0 + j - 1]) M[c] = weight(A[a0 + i - 1]) * 4 - (B[b0 + j - 1].mark?.type === 'ins' ? 1 : 0) + Math.max(M[d] + 6, S[d]);
      S[c] = Math.max(M[c], S[c - w], S[c - 1]);
    }
    const got = [];
    let i = n, j = m, inRun = false;
    while (i > 0 && j > 0) {
      const c = i * w + j;
      if (inRun || S[c] === M[c]) {
        got.push([a0 + i - 1, b0 + j - 1]);
        const d = c - w - 1;
        inRun = M[d] + 6 >= S[d] && M[d] > -1e8;
        i--; j--;
      } else if (S[c] === S[c - w]) i--; else j--;
    }
    for (let k = got.length - 1; k >= 0; k--) out.push(got[k]);
  };

  const anchors = (a0, a1, b0, b1, k) => {
    if (a1 - a0 < k || b1 - b0 < k) return [];
    const seen = new Map(), key = (x, i) => { let s = ''; for (let q = 0; q < k; q++) s += `${x[i + q]},`; return s; };
    for (let i = a0; i + k <= a1; i++) { const s = key(a, i), e = seen.get(s); if (e) e.na++; else seen.set(s, { na: 1, nb: 0, i, j: -1 }); }
    for (let j = b0; j + k <= b1; j++) { const e = seen.get(key(b, j)); if (e) { e.nb++; e.j = j; } }
    const list = [...seen.values()].filter((e) => e.na === 1 && e.nb === 1).sort((x, y) => x.i - y.i);
    // Longest run of anchors that is in order on both sides
    const tails = [], prev = new Array(list.length);
    list.forEach((e, q) => {
      let lo = 0, hi = tails.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (list[tails[mid]].j < e.j) lo = mid + 1; else hi = mid; }
      prev[q] = lo ? tails[lo - 1] : -1; tails[lo] = q;
    });
    const res = [];
    for (let q = tails.at(-1) ?? -1; q >= 0; q = prev[q]) res.push([list[q].i, list[q].j]);
    return res.reverse();
  };

  const todo = [[0, a.length, 0, b.length]];
  while (todo.length) {
    const top = todo.pop();
    if (top.length === 2) { out.push(top); continue; }
    let [a0, a1, b0, b1] = top;
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) out.push([a0++, b0++]);
    const tail = [];
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) tail.push([--a1, --b1]);
    for (const t of tail) todo.push(t);
    if (a0 === a1 || b0 === b1) continue;
    if ((a1 - a0) * (b1 - b0) <= CELLS) { small(a0, a1, b0, b1); continue; }
    let found = [];
    for (const k of [8, 4, 2, 1]) { found = anchors(a0, a1, b0, b1, k); if (found.length) break; }
    if (!found.length) continue; // nothing in common worth pairing
    const next = [];
    let i = a0, j = b0;
    for (const [x, y] of found) { if (x < i || y < j) continue; if (x > i || y > j) next.push([i, x, j, y]); next.push([x, y]); i = x + 1; j = y + 1; }
    next.push([i, a1, j, b1]);
    for (let q = next.length - 1; q >= 0; q--) todo.push(next[q]);
  }
  return out;
}

/** Operations in reading order: { op: '=', a, b } | { op: '-', a, mark } | { op: '+', b, mark }. */
export function operations(A, B) {
  const pairs = match(A, B);
  const ops = [];
  let i = 0, j = 0;
  const gap = (x, y) => {
    for (; i < x; i++) ops.push({ op: '-', a: A[i], mark: null });
    for (; j < y; j++) if (B[j].mark?.type !== 'del') ops.push({ op: '+', b: B[j], mark: B[j].mark ?? null });
  };
  for (const [x, y] of pairs) {
    gap(x, y);
    if (B[y].mark?.type === 'del') ops.push({ op: '-', a: A[x], mark: B[y].mark }); else ops.push({ op: '=', a: A[x], b: B[y] });
    i = x + 1; j = y + 1;
  }
  gap(A.length, B.length);
  return tidy(part(slide(ops)));
}

const same = (x, y) => (x.a ?? x.b).k === (y.a ?? y.b).k;
const firstOf = (ops, i) => { const o = ops[i], p = ops[i - 1]; return !p || (o.b && p.b ? o.b.p !== p.b.p : o.a && p.a ? o.a.p !== p.a.p : false); };

/** "x [a b] a" and "x a [b a]" are the same edit. Prefer the version that starts at a sentence or paragraph. */
function slide(ops) {
  for (let s = 0; s < ops.length; s++) {
    const kind = ops[s].op;
    if (kind === '=' || ops[s].mark) continue;
    let e = s;
    while (e < ops.length && ops[e].op === kind && !ops[e].mark) e++;
    if (ops[s - 1]?.op !== '=' && ops[e]?.op !== '=') { s = e; continue; }
    if ((ops[s - 1] && ops[s - 1].op !== '=') || (ops[e] && ops[e].op !== '=')) { s = e - 1; continue; }
    const len = e - s, side = kind === '-' ? 'a' : 'b';
    const free = (o) => o.op === '=' && !o.b.mark;
    let left = 0, right = 0;
    while (left < 400 && s - left - 1 >= 0 && free(ops[s - left - 1]) && same(ops[s - left - 1], ops[e - left - 1 >= s ? e - left - 1 : s - left - 1 + len])) left++;
    while (right < 400 && e + right < ops.length && free(ops[e + right]) && same(ops[e + right], ops[s + right < e ? s + right : e + right - len])) right++;
    if (!left && !right) { s = e - 1; continue; }
    // Lay the stretch out as plain tokens of the edited side, then try every place the edit could sit.
    const lo = s - left, hi = e + right, seq = ops.slice(lo, hi).map((o) => o[side]), other = ops.slice(lo, hi).filter((o) => o.op === '=').map((o) => o[side === 'a' ? 'b' : 'a']);
    let best = left, top = -1;
    for (let at = 0; at + len <= seq.length; at++) {
      const before = at ? seq[at - 1] : ops[lo - 1]?.[side], after = at + len < seq.length ? seq[at + len] : ops[hi]?.[side], first = seq[at], last = seq[at + len - 1];
      let v = at === left ? 0.5 : 0;
      if (!before || before.p !== first.p) v += 4;
      else if (/^[.;:,]$/.test(before.k)) v += 2;
      else if (/^[(\[]$/.test(first.k)) v += 1;
      if (!after || after.p !== last.p) v += 4;
      else if (/^[.;:,]$/.test(last.k)) v += 1.5;
      if (/^[.;:,)]$/.test(first.k)) v -= 1.5;
      if (v > top) { top = v; best = at; }
    }
    let q = 0;
    const redo = seq.map((t, n) => (n >= best && n < best + len ? { op: kind, [side]: t, mark: null } : { op: '=', [side]: t, [side === 'a' ? 'b' : 'a']: other[q++] }));
    ops.splice(lo, hi - lo, ...redo);
    s = lo + best + len - 1;
  }
  return ops;
}

/** Two paragraphs that only share a few scattered words are different paragraphs, not one that was edited. */
function part(ops) {
  const together = new Map(), words = (side) => { const s = new Map(); for (const o of ops) { const t = o[side]; if (t && !isStop(t) && t.mark?.type !== 'del') s.set(t.p, (s.get(t.p) ?? 0) + 1); } return s; };
  let last = null;
  for (const o of ops) {
    if (o.op !== '=') { last = null; continue; }
    const k = `${o.a.p}|${o.b.p}`, e = together.get(k) ?? { n: 0, text: 0, run: 0, best: 0, pa: o.a.p, pb: o.b.p };
    if (!isStop(o.a)) e.n++;
    if (!o.a.label && !o.b.label && o.a.kind !== 'p') e.text++; // sharing nothing but a clause number is not a match
    e.run = last === k ? e.run + 1 : 1; e.best = Math.max(e.best, e.run); last = k;
    together.set(k, e);
  }
  const sa = words('a'), sb = words('b'), drop = new Set();
  for (const [k, e] of together) { const least = Math.min(sa.get(e.pa) ?? 0, sb.get(e.pb) ?? 0); if (!e.text || (least > 4 && e.n / least < 0.3 && e.best < 6)) drop.add(k); }
  if (!drop.size) return ops;
  return ops.flatMap((o) => (o.op === '=' && !o.b.mark && drop.has(`${o.a.p}|${o.b.p}`) ? [{ op: '-', a: o.a, mark: null }, { op: '+', b: o.b, mark: null }] : [o]));
}

/** A lone "the" that happens to survive inside a rewritten sentence only makes the result harder to read. */
function tidy(ops) {
  const out = [];
  const big = (list) => Math.max(list.filter((o) => o.op === '-' && o.a.kind !== 'p').length, list.filter((o) => o.op === '+' && o.b.kind !== 'p').length);
  let i = 0;
  const runs = [];
  while (i < ops.length) { const eq = ops[i].op === '='; let j = i; while (j < ops.length && (ops[j].op === '=') === eq) j++; runs.push({ eq, ops: ops.slice(i, j) }); i = j; }
  for (let r = 0; r < runs.length; r++) {
    const x = runs[r], l = runs[r - 1], n = runs[r + 1];
    if (x.eq && l && n && !l.eq && !n.eq && x.ops.every((o) => !o.b.mark) && [...l.ops, ...n.ops].every((o) => !o.mark)) {
      const real = x.ops.filter((o) => !isStop(o.a)).length, around = Math.min(big(l.ops), big(n.ops));
      if ((real === 0 && x.ops.length <= 3 && around >= 3) || (real <= 1 && x.ops.length <= 4 && around >= 6)) x.ops = x.ops.flatMap((o) => [{ op: '-', a: o.a, mark: null }, { op: '+', b: o.b, mark: null }]);
    }
    out.push(...x.ops);
  }
  return out;
}

/** Share of words two lists have in common, 0 to 1. */
export function likeness(A, B) {
  const count = new Map();
  let na = 0, nb = 0, both = 0;
  for (const t of A) if (t.kind !== 'p') { na++; count.set(t.k, (count.get(t.k) ?? 0) + 1); }
  for (const t of B) if (t.kind !== 'p') { nb++; const c = count.get(t.k); if (c) { both++; count.set(t.k, c - 1); } }
  return na + nb ? (2 * both) / (na + nb) : 0;
}
