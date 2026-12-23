// The same maths as evalkit.py, in the browser. tests/parity.test.mjs checks that they agree.
const clean = s => s.toLowerCase().trim().replace(/\s+/g, ' ');
function overlap(pred, ref) {
  const a = pred ? pred.split(' ') : [], b = ref.split(' '), total = a.length + b.length; let shared = 0;
  for (const w of a) { const i = b.indexOf(w); if (i > -1) { shared++; b.splice(i, 1); } }
  return total ? 2 * shared / total : 0;
}
export function score(row, name, metric) {
  const { answer } = row.runs[name];
  if (metric === 'refusal') return +((answer === null) === !row.references.length);
  if (!row.references.length) return null;
  const p = clean(answer ?? '');
  return Math.max(...row.references.map(clean).map(r => metric === 'exact' ? +(p === r) : overlap(p, r)));
}
export function pairs(rows, run, base, metric) {
  return rows.map(row => ({ row, a: score(row, run, metric), b: score(row, base, metric) })).filter(p => p.a !== null && p.b !== null);
}
/** One draw: pick n questions again, with repeats. Returns how often each was picked and the new gap. */
export function* draws(diffs, seed = 13) {
  let s = seed >>> 0; const n = diffs.length;
  for (;;) { const times = new Uint8Array(n); let sum = 0; for (let i = 0; i < n; i++) { s = (Math.imul(1664525, s) + 1013904223) >>> 0; const k = Math.floor(s * n / 4294967296); times[k]++; sum += diffs[k]; } yield { times, gap: sum / n }; }
}
export function interval(gaps) { const g = Float64Array.from(gaps).sort(), at = p => g[Math.floor(p * (g.length - 1) + .5)]; return [at(.025), at(.975)]; }

/** Same rules as validate() in evalkit.py. Throws a message a person can act on. */
export function check(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('This should be a list of questions, starting with [.');
  const seen = new Set(); let names = null;
  const texts = v => Array.isArray(v) && v.every(x => typeof x === 'string' && x.trim());
  rows.forEach((r, i) => {
    const at = `Question ${i + 1}`;
    if (typeof r?.id !== 'string' || !r.id) throw Error(`${at} needs an "id".`);
    if (seen.has(r.id)) throw Error(`Two questions share the id "${r.id}".`); seen.add(r.id);
    if (!texts(r.references)) throw Error(`${r.id} needs "references", a list of right answers. Leave it empty if there is none.`);
    if (typeof r.runs !== 'object' || !r.runs) throw Error(`${r.id} needs "runs", with one answer from each version.`);
    const mine = Object.keys(r.runs); names = names ? names.filter(n => mine.includes(n)) : mine;
    for (const n of mine) { const a = r.runs[n]?.answer; if (a !== null && typeof a !== 'string') throw Error(`${r.id}: the answer from "${n}" should be text, or null if it declined.`); }
  });
  if (names.length < 2) throw Error('Every question needs answers from the same two versions.');
  return names;
}
