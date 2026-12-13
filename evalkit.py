"""Evaluate saved QA outputs with a seeded paired question bootstrap."""
import argparse
from collections import Counter
from functools import lru_cache
import json
from pathlib import Path
from statistics import fmean

DEFAULT = Path(__file__).with_name("docs") / "express.json"
METRICS = ("exact", "refusal", "recall1", "recall3", "f1")
DEFAULT_RUN = "bm25-flan-t5-base"
DEFAULT_BASE = "flan-t5-base-closed-book"


@lru_cache(maxsize=4096)
def normalize(value):
    return " ".join(value.lower().split())


def f1(prediction, reference):
    left = Counter(normalize(prediction).split())
    right = Counter(normalize(reference).split())
    shared = sum((left & right).values())
    return 2 * shared / max(1, sum(left.values()) + sum(right.values()))


def score(item, system, metric):
    refs = item["references"]
    run = item["runs"][system]
    answer = run["answer"]
    if metric == "refusal":
        return int((answer is None) == (not refs))
    if not refs:
        return None
    if metric == "exact":
        return int(any(normalize(answer or "") == normalize(ref) for ref in refs))
    if metric == "f1":
        return max(f1(answer or "", ref) for ref in refs)
    if metric in ("recall1", "recall3"):
        if not item.get("gold") or "retrieved" not in run:
            return None
        return int(bool(set(item["gold"]).intersection(run["retrieved"][:int(metric[-1])])))
    raise ValueError("Unknown metric")


def validate(rows, systems):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Provide a nonempty JSON array")
    seen = set()
    for row in rows:
        key = row["id"]
        if not isinstance(key, str) or not key or key in seen:
            raise ValueError(f"Missing or duplicate id {key}")
        seen.add(key)
        for field in ("references", "gold"):
            values = row.get(field, []) if field == "gold" else row[field]
            if not isinstance(values, list) or not all(isinstance(x, str) and x.strip() for x in values):
                raise ValueError(f"{key} needs valid {field}")
        for name in systems:
            run = row["runs"][name]
            if run["answer"] is not None and not isinstance(run["answer"], str):
                raise ValueError(f"Invalid answer on {key}")
            paths = run.get("retrieved", [])
            if not isinstance(paths, list) or not all(isinstance(x, str) for x in paths):
                raise ValueError(f"Invalid retrieved ids on {key}")


@lru_cache(maxsize=64)
def bootstrap(differences, samples, seed):
    """Cache equal input vectors, including the seed and resampling budget."""
    if not differences or samples < 100:
        raise ValueError("Need at least one item and 100 resamples")
    # Same seeded 32-bit LCG in the browser, making the demo reproducible.
    state = seed & 0xffffffff
    n = len(differences)
    draws = []
    for _ in range(samples):
        total = 0
        for _ in range(n):
            state = (1664525 * state + 1013904223) & 0xffffffff
            total += differences[(state * n) >> 32]
        draws.append(total / n)
    draws.sort()
    return tuple(100 * draws[int(p * (samples - 1) + .5)] for p in (.025, .975))


def compare(rows, run=DEFAULT_RUN, base=DEFAULT_BASE, metric="exact", samples=5000, seed=13):
    validate(rows, (run, base))
    pairs = [(score(r, run, metric), score(r, base, metric)) for r in rows]
    valid = [(a, b) for a, b in pairs if a is not None and b is not None]
    deltas = tuple(a-b for a, b in valid)
    ci = bootstrap(deltas, samples, seed)
    return dict(metric=metric, n=len(valid), run=run, baseline=base,
                run_pct=100*fmean(a for a, _ in valid),
                baseline_pct=100*fmean(b for _, b in valid),
                delta_pp=100*fmean(deltas), ci95_pp=list(ci), samples=samples, seed=seed)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("file", type=Path, nargs="?", default=DEFAULT)
    cli.add_argument("--run", default=DEFAULT_RUN)
    cli.add_argument("--base", default=DEFAULT_BASE)
    cli.add_argument("--metric", choices=METRICS, default="exact")
    cli.add_argument("--samples", type=int, default=5000)
    cli.add_argument("--seed", type=int, default=13)
    args = cli.parse_args()
    try:
        rows = json.loads(args.file.read_text(encoding="utf-8"))
        result = compare(rows, args.run, args.base, args.metric, args.samples, args.seed)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        cli.error(f"Invalid input or missing field: {exc}")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
