"use strict";
const $ = (id) => document.getElementById(id);
const names = {
  "bm25-flan-t5-base": "Base + BM25",
  "flan-t5-base-closed-book": "Base only",
  "bm25-flan-t5-small": "Small + BM25",
  "bm25-extractive": "Extractive",
};
const definitions = {
  exact:
    "Exact match compares the answer with any accepted reference after lowercasing and collapsing whitespace. A refusal scores zero on answerable questions.",
  f1: "Token F1 counts shared whitespace-delimited tokens with repetition, using the best reference. Refusals score zero on answerable questions.",
  refusal:
    "Refusal accuracy checks if a model answered answerable questions and declined unanswerable ones. Answer correctness is separate.",
};
const pct = (value) => (100 * value).toFixed(1) + "%";
const signed = (value) => (value > 0 ? "+" : "") + (100 * value).toFixed(1);
function element(tag, text, style) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (style) el.className = style;
  return el;
}
const normalize = (x) => x.trim().toLowerCase().replace(/\s+/g, " ");
function f1(pred, ref) {
  if (!pred) return 0;
  const a = pred.split(" "),
    b = ref.split(" ");
  const count = a.length + b.length;
  let shared = 0;
  for (const word of a) {
    const i = b.indexOf(word);
    if (i !== -1) {
      shared++;
      b.splice(i, 1);
    }
  }
  return (2 * shared) / count;
}
function score(row, name, metric) {
  const answer = row.runs[name].answer;
  if (metric === "refusal")
    return Number((answer === null) === (row.references.length === 0));
  const pred = normalize(answer ?? "");
  return Math.max(
    ...row.references
      .map(normalize)
      .map((ref) =>
        metric === "exact" ? Number(pred === ref) : f1(pred, ref),
      ),
  );
}
function bootstrap(values) {
  let state = 13;
  const draws = new Float64Array(5000);
  for (let i = 0; i < draws.length; i++) {
    let total = 0;
    for (let j = 0; j < values.length; j++) {
      state = (1664525 * state + 1013904223) >>> 0;
      total += values[Math.floor((state * values.length) / 4294967296)];
    }
    draws[i] = total / values.length;
  }
  draws.sort();
  return { lo: draws[125], hi: draws[4874], draws };
}
let rows = [],
  pairs = [];
function update() {
  const a = $("run").value,
    b = $("base").value,
    m = $("metric").value;
  pairs = rows
    .filter((row) => row.references.length || m === "refusal")
    .map((row) => {
      const x = score(row, a, m),
        y = score(row, b, m);
      return { row, x, y, status: x > y ? "up" : x < y ? "down" : "tie" };
    });
  const n = pairs.length;
  const mean = (key) => pairs.reduce((t, p) => t + p[key], 0) / n;
  const x = mean("x"),
    y = mean("y"),
    delta = x - y;
  const { lo, hi, draws } = bootstrap(pairs.map((p) => p.x - p.y));
  const summary = element("div", null, "summary");
  const number = element("strong", signed(delta), delta >= 0 ? "up" : "down");
  number.append(element("span", " pp"));
  summary.append(
    element("small", "Paired difference / " + n + " questions"),
    number,
    element(
      "p",
      "95% interval from " + signed(lo) + " to " + signed(hi) + " points",
    ),
  );
  for (const [key, s] of [
    [a, x],
    [b, y],
  ]) {
    const line = element("div", names[key], "legend");
    line.append(element("b", pct(s)));
    summary.append(line);
  }
  const graph = element("div", null, "chart");
  const hist = element("div", null, "hist");
  hist.setAttribute("aria-hidden", "true");
  const bins = Array(51).fill(0);
  for (const draw of draws) bins[Math.round((draw + 1) * 25)]++;
  const peak = Math.max(...bins);
  bins.forEach((count, i) => {
    const value = (i - 25) / 25;
    const bar = element(
      "i",
      null,
      value >= lo - 0.02 && value <= hi + 0.02 ? "inside" : "",
    );
    bar.style.height = (100 * count) / peak + "%";
    bar.title = "Around " + signed(value) + " pp · " + count + " samples";
    hist.append(bar);
  });
  const axis = element("div", null, "axis");
  for (const label of ["−100 pp", "0", "+100 pp"])
    axis.append(element("span", label));
  graph.append(
    element("small", "Paired bootstrap / 5,000 draws"),
    hist,
    axis,
    element("p", "Light bars mark the middle 95% of resampled differences."),
  );
  $("result").replaceChildren(summary, graph);
  window.labMotion?.evaluate();
  $("definition").textContent = definitions[m];
  trace();
}
function trace() {
  const trace = $("trace");
  trace.replaceChildren();
  for (const { row, x, y, status } of pairs) {
    if ($("filter").value !== "all" && $("filter").value !== status) continue;
    const entry = element("details"),
      label = element("summary");
    label.append(
      element("span", row.id, "key"),
      element("span", row.question),
      element("span", pct(x) + " / " + pct(y), "score " + status),
    );
    const evidence = element("div", null, "evidence");
    const gold = element("div");
    gold.append(
      element("small", "Reference"),
      element("p", row.references.join(" · ") || "Unanswerable"),
    );
    evidence.append(gold);
    for (const key of [$("run").value, $("base").value]) {
      const run = row.runs[key],
        col = element("div");
      col.append(
        element("small", key),
        element("p", run.answer ?? "Refused"),
        element("code", run.retrieved.join(" · ") || "No retrieval"),
      );
      evidence.append(col);
    }
    entry.append(label, evidence);
    trace.append(entry);
  }
  if (!trace.childElementCount)
    trace.append(element("p", "No question pairs match this filter."));
}
async function init() {
  const response = await fetch("./express.json");
  if (!response.ok) throw Error(response.status);
  rows = await response.json();
  for (const id of ["run", "base"]) {
    for (const [value, label] of Object.entries(names))
      $(id).add(new Option(label, value));
    $(id).onchange = update;
  }
  $("base").selectedIndex = 1;
  $("metric").onchange = update;
  $("filter").onchange = trace;
  $("swap").onclick = () => {
    const run = $("run"),
      base = $("base");
    [run.value, base.value] = [base.value, run.value];
    update();
  };
  update();
}
init().catch(() => {
  $("result").textContent =
    "Could not load the test set. Serve this directory over HTTP and retry.";
});
