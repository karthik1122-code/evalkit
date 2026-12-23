// The page and the command line must give the same numbers. Run: node --test tests/parity.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { check, draws, interval, pairs } from '../docs/eval.js';
const root = new URL('..', import.meta.url).pathname, rows = JSON.parse(readFileSync(root + 'docs/express.json', 'utf8')), names = check(rows);
const page = (run, base, metric) => { const p = pairs(rows, run, base, metric), d = p.map(q => q.a - q.b), g = draws(d), all = Array.from({ length: 5000 }, () => g.next().value.gap); return { n: p.length, gap: 100 * d.reduce((a, b) => a + b, 0) / d.length, ci: interval(all).map(x => 100 * x) }; };
for (const metric of ['exact', 'f1', 'refusal']) test(`same numbers as evalkit.py for every pair (${metric})`, () => {
  for (const run of names) for (const base of names) {
    const want = JSON.parse(execFileSync('python3', ['evalkit.py', '--run', run, '--base', base, '--metric', metric], { cwd: root })), got = page(run, base, metric);
    assert.equal(got.n, want.n); assert.ok(Math.abs(got.gap - want.delta_pp) < 1e-9); got.ci.forEach((v, i) => assert.ok(Math.abs(v - want.ci95_pp[i]) < 1e-9, `${run} ${base}`));
  }
});
test('bad files are refused with a reason', () => {
  const ok = { id: 'a', references: ['4'], runs: { x: { answer: '4' }, y: { answer: null } } };
  assert.deepEqual(check([ok]), ['x', 'y']);
  for (const [bad, why] of [[{}, /list/], [[], /list/], [[{ ...ok, id: 1 }], /id/], [[ok, ok], /share/], [[{ ...ok, references: 'four' }], /references/], [[{ ...ok, runs: { x: { answer: '4' } } }], /two versions/], [[{ ...ok, runs: { x: { answer: 4 }, y: { answer: '' } } }], /text/]]) assert.throws(() => check(bad), why);
});
