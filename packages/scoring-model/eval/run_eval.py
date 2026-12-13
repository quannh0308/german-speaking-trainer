"""Scores every clip in the given manifests with the new scorer (and optionally the old one).

Runs inside the scoring image with the repo mounted at /repo:
  docker run --rm -v $PWD:/repo -w /repo --entrypoint python <image> \
    packages/scoring-model/eval/run_eval.py eval/manifest.json eval/synthetic.json --old /old/scoring.py --out /out/results.json
"""

import argparse
import importlib.util
import json
import os
import shutil
import statistics
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import scoring  # noqa: E402


def load_old(path):
    spec = importlib.util.spec_from_file_location("old_scoring", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def score_copy(fn, audio, text):
    with tempfile.TemporaryDirectory() as tmp:
        local = os.path.join(tmp, os.path.basename(audio))
        shutil.copy(audio, local)
        return fn(local, text)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("manifests", nargs="+")
    parser.add_argument("--old")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    old = load_old(args.old) if args.old else None
    scoring.get_model()
    if old:
        old.get_model()
        scoring.torch.set_num_threads(len(os.sched_getaffinity(0)))

    cases = []
    for manifest in args.manifests:
        cases.extend(json.load(open(os.path.join(os.path.dirname(__file__), os.path.basename(manifest)))))

    results, times = [], []
    for i, case in enumerate(cases):
        start = time.time()
        try:
            new = score_copy(scoring.score_pronunciation, case["audio"], case["text"])
        except Exception as e:
            print(f"[{i}] new failed {case['audio']}: {e}", flush=True)
            continue
        times.append(time.time() - start)
        row = dict(case, newPct=round(100 * new["overallScore"], 1), new=new)
        if old:
            try:
                row["oldPct"] = round(100 * score_copy(old.score_pronunciation, case["audio"], case["text"])["overallScore"], 1)
            except Exception as e:
                row["oldPct"] = None
                print(f"[{i}] old failed: {e}", flush=True)
        results.append(row)
        print(f"[{i}] {case['kind']:<14} new={row['newPct']:5.1f} old={row.get('oldPct')} {case['text'][:50]}", flush=True)

    json.dump(results, open(args.out, "w"), ensure_ascii=False, indent=1)
    print(f"new scorer: median {statistics.median(times):.2f}s, max {max(times):.2f}s per clip (this host)")


if __name__ == "__main__":
    main()
