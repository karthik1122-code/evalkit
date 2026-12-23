import { reveal, still } from './reveal.js';
import { check, draws, interval, pairs } from './eval.js';
const $ = s => document.querySelector(s), N = 5000;
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NAMES = { 'bm25-flan-t5-base': 'Base + search', 'flan-t5-base-closed-book': 'Base, no search', 'bm25-flan-t5-small': 'Small + search', 'bm25-extractive': 'Quote the docs' };
const ASKS = [['Does search help?', 'bm25-flan-t5-base', 'flan-t5-base-closed-book', 'exact'], ['Does a bigger model help?', 'bm25-flan-t5-base', 'bm25-flan-t5-small', 'exact'], ['Is quoting the docs enough?', 'bm25-extractive', 'bm25-flan-t5-base', 'exact']];
const NOTES = { exact: 'Exact answer: it has to match an accepted answer, ignoring capitals and spacing. Questions with no right answer are left out.', f1: 'Shared words: part marks for each word in common with the closest accepted answer. Questions with no right answer are left out.', refusal: 'Knew when to answer: it answered when there was an answer and declined when there wasn’t. The answer itself isn’t marked here.' };
const nice = n => NAMES[n] ?? n, pts = x => { const v = Math.abs(100 * x); return (v < 10 && v % 1 > .05 ? v.toFixed(1) : Math.round(v)) + (Math.round(v) === 1 ? ' point' : ' points'); };

let sample = [], rows = [], mine = false, set = [], diffs = [], all = [], seed = 13, run = 0, filter = 'all', band = null, cols = [];

/* The pile. Every redraw is one dot. It falls to the gap it measured and stacks there. */
const cv = $('#pile'), cx = cv.getContext('2d'), bed = document.createElement('canvas'), bx = bed.getContext('2d');
let W = 0, H = 0, K = 1, dots = [], size = 4, x0 = 0, scale = 1, step = .04, bins = new Map(), landed = 0, hot = null, frame = 0, x1 = 0;
let paintB, paintR; // top to bottom, light to deep
const X = v => x0 + v * scale, FLOOR = () => H - 10;
const shade = v => v > 1e-9 ? paintB : paintR, faint = v => band && (v < band[0] - 1e-9 || v > band[1] + 1e-9);
function lay() {
  W = cv.clientWidth; H = cv.clientHeight; if (!W || !all.length) return; K = Math.min(2, devicePixelRatio || 1); for (const c of [cv, bed]) { c.width = W * K; c.height = H * K; }
  const whole = diffs.every(Number.isInteger); step = whole ? 1 / diffs.length : .02; const fade = (...k) => { const g = cx.createLinearGradient(0, 30, 0, H); k.forEach((q, i) => g.addColorStop(i / (k.length - 1), q)); return g; }; paintB = fade('#7fb0ff', '#3f74ff', '#1a45e8'); paintR = fade('#ffa9bf', '#f7678b', '#e23a67'); bins = new Map(); const at = all.map(g => Math.round(g / step)); for (const i of at) bins.set(i, (bins.get(i) ?? 0) + 1);
  const wide = W > 900, up = set.reduce((t, p) => t + p.a - p.b, 0) >= 0, keys = [...bins.keys()], lo = Math.min(0, ...keys) - 1.2, hi = Math.max(0, ...keys) + 1.2; const left = wide && up ? W * .315 : W * .03, right = wide && !up ? W * .685 : W * .97; let cell = Math.min((right - left) / (hi - lo), W * .064);
  const slack = right - left - cell * (hi - lo); scale = cell / step; x0 = left + slack / 2 - lo * cell; const peak = Math.max(...bins.values()), room = H - 46, gutter = Math.min(2.5, cell * .07); size = 9; let per = 1;
  for (; size > 1.4; size -= .1) { per = Math.max(1, Math.floor((cell - gutter) / size)); if (Math.ceil(peak / per) * size <= room) break; }
  const seen = new Map(); dots = all.map((g, i) => { const b = at[i], k = seen.get(b) ?? 0; seen.set(b, k + 1); return { g: b * step, x: X(b * step) + ((k % per) - (per - 1) / 2) * size, y: FLOOR() - size / 2 - Math.floor(k / per) * size }; });
  $('#field').classList.toggle('flip', !up); const ax = $('#axis'); ax.replaceChildren(); const every = scale * .2 > 64 ? .2 : scale * .4 > 64 ? .4 : .5;
  for (let v = -1; v <= 1.001; v += every) { const x = X(v), z = Math.abs(v) < 1e-6; if (z || x < left - 4 || x > right + 4 || Math.abs(x - X(0)) < 70) continue; ax.append(tick(x, `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}`)); } ax.append(tick(X(0), 'Level', 'z'));
}
const tick = (x, t, c) => { const s = make('span', c, t); s.style.left = `${x}px`; return s; };
function dot(c, d, x = d.x, y = d.y, r = size * .4) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function rest(n) { bx.setTransform(K, 0, 0, K, 0, 0); bx.clearRect(0, 0, W, H); for (const c of [paintB, paintR]) for (const f of [false, true]) { bx.globalAlpha = f ? .3 : 1; bx.fillStyle = c; for (let i = 0; i < n; i++) { const d = dots[i]; if (shade(d.g) === c && !!faint(d.g) === f) dot(bx, d); } } bx.globalAlpha = 1; landed = n; }
function paint(air = []) {
  cx.setTransform(K, 0, 0, K, 0, 0); cx.clearRect(0, 0, W, H); cx.strokeStyle = '#0d1b4a'; cx.lineWidth = 1.5; cx.setLineDash([2, 6]); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(X(0), 6); cx.lineTo(X(0), FLOOR()); cx.stroke(); cx.setLineDash([]);
  if (hot !== null) { cx.fillStyle = '#e6edff'; cx.beginPath(); cx.roundRect(X(hot * step) - scale * step / 2, 0, scale * step, FLOOR(), 8); cx.fill(); }
  cx.drawImage(bed, 0, 0, W, H); for (const [d, y, r] of air) { cx.fillStyle = shade(d.g); dot(cx, d, d.x, y, r); }
  cx.fillStyle = '#d5def5'; cx.beginPath(); cx.roundRect(W * .02, H - 7, W * .96, 5, 3); cx.fill(); if (band) { cx.fillStyle = '#0d1b4a'; cx.beginPath(); cx.roundRect(X(band[0]) - scale * step / 2, H - 7, X(band[1]) - X(band[0]) + scale * step, 5, 3); cx.fill(); }
}
function pour() {
  const me = ++run; cancelAnimationFrame(frame); band = null; hot = null; lay(); if (!dots.length) return; rest(0);
  const end = () => { band = interval(all); rest(dots.length); paint(); verdict(); };
  if (still) return end();
  // The first few fall one at a time so you can see what a redraw is. Then the rest come down together.
  const n = dots.length, start = i => i < 7 ? i * 210 : 1500 + 2300 * ((i - 7) / n) ** .62, fall = i => i < 7 ? 720 : 620 + (i * 37 % 100) * 3.2; const t0 = performance.now() + 350; let next = 0, air = [];
  tell('Redrawing the test', 'Some questions come up twice, some not at all.');
  const go = t => { if (me !== run) return; const now = t - t0; while (next < n && start(next) <= now) { air.push(next); next++; }
    const moving = [], stay = []; bx.setTransform(K, 0, 0, K, 0, 0); for (const i of air) { const d = dots[i], p = (now - start(i)) / fall(i); if (p >= 1) { bx.fillStyle = shade(d.g); dot(bx, d); landed++; } else { stay.push(i); moving.push([d, -8 + (d.y + 8) * p * p, i < 7 ? 9 - (9 - size * .4) * p ** 5 : undefined]); } } air = stay; paint(moving);
    if (next > 7) $('#verdict b').textContent = `${landed.toLocaleString('en')} redraws`; if (next < n || air.length) frame = requestAnimationFrame(go); else end(); };
  frame = requestAnimationFrame(go);
}
cv.addEventListener('pointermove', e => { if (!band) return; const r = cv.getBoundingClientRect(), i = Math.round((e.clientX - r.left - x0) / scale / step), n = bins.get(i), v = n ? i : null, t = $('#tip'); if (v === hot) return; hot = v; t.hidden = v === null; if (n) { const g = i * step; t.textContent = `${n.toLocaleString('en')} ${n === 1 ? 'redraw' : 'redraws'} ${Math.abs(g) < 1e-9 ? 'came out level' : `put it ${pts(g)} ${g > 0 ? 'ahead' : 'behind'}`}`; const h = t.offsetWidth / 2; t.style.left = `${Math.max(h + 8, Math.min(W - h - 8, X(g)))}px`; } paint(); });
cv.addEventListener('pointerleave', () => { hot = null; $('#tip').hidden = true; if (band) paint(); });

const mean = key => set.reduce((t, p) => t + p[key], 0) / set.length;
function board() {
  const box = $('#board'); box.style.setProperty('--n', Math.max(1, set.length)); cols = set.map(() => []);
  const lane = (name, key, other) => { const l = make('div', 'bars'); set.forEach((p, i) => { const b = make('button', 'q' + (p[key] > p[other] ? ' win1' : '')); b.type = 'button'; b.tabIndex = i || key === 'b' ? -1 : 0; b.dataset.i = i; b.style.setProperty('--s', p[key]); b.setAttribute('aria-label', `Question ${i + 1}: ${nice(name)} scored ${Math.round(100 * p[key])}%`); cols[i].push(b); l.append(b); }); const r = make('div', 'lane'); r.append(make('span', '', nice(name)), l, make('b', '', Math.round(100 * mean(key)) + '%')); return r; };
  box.replaceChildren(lane($('#run').value, 'a', 'b'), lane($('#base').value, 'b', 'a'));
}
function lit(i) { cols.forEach((c, j) => c.forEach(b => b.classList.toggle('lit', j === i))); document.querySelectorAll('#rows tr').forEach(r => r.classList.toggle('lit', +r.dataset.i === i)); }
function show(i) { if (filter !== 'all') { filter = 'all'; table(); } lit(i); const r = document.querySelector(`#rows tr[data-i="${i}"]`), box = $('.scroll'); box.scrollTo({ top: r.offsetTop - 60, behavior: still ? 'auto' : 'smooth' }); }

function table() {
  $('#ha').textContent = nice($('#run').value); $('#hb').textContent = nice($('#base').value);
  const kinds = { all: () => true, won: p => p.a > p.b, lost: p => p.a < p.b, tied: p => p.a === p.b }, count = k => set.filter(kinds[k]).length;
  $('#filter').replaceChildren(...[['all', 'All'], ['won', 'Won'], ['lost', 'Lost'], ['tied', 'Tied']].map(([k, t]) => { const b = make('button', '', `${t} ${count(k)}`); b.type = 'button'; b.setAttribute('aria-pressed', k === filter); b.onclick = () => { filter = k; table(); }; return b; }));
  const cell = (p, key, name) => { const td = make('td'), a = p.row.runs[name].answer; if (a === null) td.append(make('span', p[key] === 1 ? 'yes' : 'none', 'Declined')); else if (p[key] === 1) td.append(make('span', 'yes', a.length > 90 ? a.slice(0, 90) + '…' : a)); else td.textContent = a === '' ? 'Empty' : a.length > 160 ? a.slice(0, 160) + '…' : a; return td; };
  const list = set.filter(kinds[filter]); $('#rows').replaceChildren(...list.map(p => { const tr = make('tr'); tr.dataset.i = set.indexOf(p); tr.append(make('td', '', p.row.question ?? p.row.id), make('td', '', p.row.references[0] ?? 'There isn’t one'), cell(p, 'a', $('#run').value), cell(p, 'b', $('#base').value)); return tr; }));
  if (!list.length) { const tr = make('tr'), td = make('td', '', 'None in this comparison.'); td.colSpan = 4; tr.append(td); $('#rows').append(tr); } $('#note').textContent = NOTES[$('#metric').value];
}

function tell(head, body) { $('#verdict b').textContent = head; $('#verdict span').textContent = body; }
function verdict() {
  const gap = mean('a') - mean('b'), [l, h] = band, A = nice($('#run').value), against = all.filter(g => gap > 0 ? g <= 1e-12 : g >= -1e-12).length;
  if (diffs.every(d => !d)) return tell('No difference.', 'Both sides scored the same on every question.');
  if (l > 1e-9) return tell('Better, and unlikely to be luck.', `${A} leads by ${pts(gap)}. 95% of redraws keep it ${Math.round(100 * l)} to ${pts(h)} ahead.`);
  if (h < -1e-9) return tell('Worse, and unlikely to be bad luck.', `${A} trails by ${pts(gap)}. 95% of redraws leave it ${Math.round(-100 * h)} to ${pts(l)} behind.`);
  tell('Could be luck.', gap ? `${A} ${gap > 0 ? 'leads' : 'trails'} by ${pts(gap)}, but ${against.toLocaleString('en')} of ${all.length.toLocaleString('en')} redraws wiped that out. Add more questions.` : 'The average gap is zero, and the redraws land on both sides of it.');
}

function draw() { const g = draws(diffs, seed); all = Array.from({ length: N }, () => g.next().value.gap); pour(); const [l, h] = interval(all), i = [...document.querySelectorAll('#asks button')].findIndex(b => b.ariaPressed === 'true'); if (i > -1) document.querySelectorAll('#asks i')[i].dataset.a = l > 1e-9 ? 'Yes' : h < -1e-9 ? 'No' : 'Maybe'; }
function setup() {
  set = pairs(rows, $('#run').value, $('#base').value, $('#metric').value); filter = 'all'; seed = 13; board(); table(); $('#many').disabled = !set.length;
  document.querySelectorAll('#asks button').forEach((b, i) => b.setAttribute('aria-pressed', !mine && ASKS[i].slice(1).every((v, j) => v === [$('#run').value, $('#base').value, $('#metric').value][j])));
  if (!set.length) { run++; cancelAnimationFrame(frame); cx.clearRect(0, 0, W, H); $('#axis').replaceChildren(); band = null; return tell('Nothing to compare.', 'None of these questions has a right answer to mark against. Try “Knew when to answer”.'); }
  diffs = set.map(p => p.a - p.b); draw();
}
$('#many').onclick = () => { seed++; draw(); };
$('#board').addEventListener('pointerover', e => { const q = e.target.closest('.q'); if (q) lit(+q.dataset.i); }); $('#board').addEventListener('pointerleave', () => lit(-1));
$('#board').addEventListener('click', e => { const q = e.target.closest('.q'); if (q) show(+q.dataset.i); });
$('#board').addEventListener('keydown', e => { const q = e.target.closest('.q'), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!q || !d) return; e.preventDefault(); const n = cols[(+q.dataset.i + d + cols.length) % cols.length][0]; cols.forEach(c => { c[0].tabIndex = -1; }); n.tabIndex = 0; n.focus(); show(+n.dataset.i); });

function load(data, names) { rows = data; for (const id of ['run', 'base']) $('#' + id).replaceChildren(...names.map(n => new Option(nice(n), n))); $('#base').selectedIndex = 1; }
$('#asks').append(...ASKS.map(([t, a, b, m]) => { const el = make('button', '', t); el.type = 'button'; el.append(make('i')); el.onclick = () => { if (mine) example(); $('#run').value = a; $('#base').value = b; $('#metric').value = m; setup(); }; return el; }));
for (const id of ['run', 'base', 'metric']) $('#' + id).onchange = () => setup();

/* your own results */
const START = [{ id: 'q1', question: 'What is the refund window?', references: ['30 days'], runs: { new: { answer: '30 days' }, old: { answer: '14 days' } } }, { id: 'q2', question: 'Do you ship to India?', references: ['yes'], runs: { new: { answer: 'Yes' }, old: { answer: 'yes' } } }, { id: 'q3', question: 'Who founded the company?', references: [], runs: { new: { answer: null }, old: { answer: 'Steve Jobs' } } }];
$('#json').value = '[\n' + START.map(r => `  {\n    "id": "${r.id}",\n    "question": "${r.question}",\n    "references": ${JSON.stringify(r.references)},\n    "runs": {\n      "new": ${JSON.stringify(r.runs.new)},\n      "old": ${JSON.stringify(r.runs.old)}\n    }\n  }`).join(',\n') + '\n]';
$('#use').onclick = () => { let data; try { data = JSON.parse($('#json').value); } catch { $('#msg').textContent = 'That isn’t valid JSON yet. Check for a missing comma or bracket.'; return; } try { const names = check(data); mine = true; load(data, names); $('#metric').value = 'exact'; setup(); $('#msg').textContent = `Testing ${data.length} ${data.length === 1 ? 'question' : 'questions'}.`; $('#back').hidden = false; $('#test').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); } catch (e) { $('#msg').textContent = e.message; } };
function example() { mine = false; load(sample, Object.keys(NAMES)); $('#msg').textContent = ''; $('#back').hidden = true; }
$('#back').onclick = () => { example(); setup(); $('#test').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); };
const paper = $('.paper'); for (const t of ['dragover', 'dragleave', 'drop']) paper.addEventListener(t, async e => { e.preventDefault(); paper.classList.toggle('over', t === 'dragover'); if (t === 'drop') { const f = e.dataTransfer.files[0]; if (f) { $('#json').value = await f.text(); $('#use').click(); } } });
$('#copy').onclick = async () => { const b = $('#copy'); try { await navigator.clipboard.writeText($('#code').textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#code')); b.textContent = 'Selected'; } setTimeout(() => { b.textContent = 'Copy'; }, 1600); };

reveal();
try { const r = await fetch('express.json'); if (!r.ok) throw Error(r.status); sample = await r.json(); example(); setup(); let last = cv.clientWidth; new ResizeObserver(() => { if (cv.clientWidth === last) return; last = cv.clientWidth; run++; cancelAnimationFrame(frame); if (!all.length || !set.length) return; band = interval(all); lay(); rest(dots.length); paint(); verdict(); }).observe(cv); }
catch (e) { tell('The example didn’t load.', 'Serve this folder over HTTP and reload.'); console.error(e); }
