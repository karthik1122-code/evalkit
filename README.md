# evalkit

[Open the interactive lab](https://karthikuppari.vercel.app/labs/evalkit/) · [Original report](https://karthikuppari.vercel.app/studies/evalkit-report.html) · [Replay data](docs/express.json)

**Does retrieval help FLAN-T5 base answer Express 5 questions?** On 26 answerable questions, the BM25-assisted run matched 10 references. The closed-book run matched one. The paired difference was **+34.6 percentage points** with a bootstrap 95% interval of **+15.4 to +53.8 points**.

The page in `docs/` compares any two of the four systems, drops one dot for each of the 5,000 resamples, lists every answer, and takes your own results as pasted or dropped JSON. Everything runs in the browser.

## Reproduce the comparison

Use Python 3.9+ with the standard library.

```sh
python3 evalkit.py
python3 evalkit.py --metric refusal
python3 evalkit.py --run bm25-flan-t5-small --base bm25-flan-t5-base --metric f1
python3 -m unittest discover -v
node --test tests/parity.test.mjs
python3 -m http.server 8000 --directory docs
```

Open [localhost:8000](http://localhost:8000). The static site fetches a relative JSON file over HTTP. It works from a subdirectory and requires no API keys. To put it online, point any static host at `docs/`. Page motion is [Motion](https://motion.dev) (MIT, bundled).

## Bring your own saved predictions

Provide a JSON array of paired results and identify the systems to compare. Every question must have a unique string ID. Use an empty reference list for unanswerable questions and a null answer for an explicit refusal.

```json
[
  {
    "id": "example",
    "question": "How many arguments does an Express error handler take?",
    "references": ["4", "four"],
    "gold": ["error-handler"],
    "runs": {
      "new": {"answer": "four", "retrieved": ["error-handler"]},
      "old": {"answer": null, "retrieved": []}
    }
  }
]
```

```sh
python3 evalkit.py predictions.json --run new --base old --samples 5000 --seed 13
```

- **exact** accepts any reference after lowercasing and whitespace normalization.
- **f1** computes multiset overlap on whitespace tokens and takes the best reference. Punctuation is retained. This scoring convention differs from the archived F1 scorer.
- **refusal** measures whether the system answered when a reference existed and declined otherwise. It does not grade the answer text.
- **recall1** and **recall3** measure whether at least one gold passage appears in the first one or three results. Missing retrieval fields exclude a row. An explicit empty list earns zero, including for the closed-book system, whose retrieval metrics the original report left undefined.

The paired bootstrap resamples question-level differences with replacement. Both implementations use the same seeded 32-bit linear congruential generator and nearest-index percentile endpoints. Python caches normalized strings and bootstrap intervals in process. The confidence interval assumes independent questions and describes this small test set. Questions sharing passages may be correlated.

## Provenance and scope

This implementation reconstructs an evaluation workflow from an archived Express 5 QA report. It replays 144 saved predictions across four systems and 36 questions, including ten unanswerable prompts. It does not rerun model inference. The paired comparison against closed-book FLAN-T5 base is computed from the individual responses, independently of the report's extractive baseline intervals.

To rebuild the dataset from a local copy of the linked report, run `python3 import_report.py path/to/evalkit-report.html`. The test suite checks per-question exact-match and refusal labels against the original report, validates inputs, and covers bootstrap reproducibility and cache behavior. `tests/parity.test.mjs` checks that the page and `evalkit.py` give the same gap and interval for every pair of systems and every score the page offers.
