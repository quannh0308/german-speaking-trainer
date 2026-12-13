"""Prints the score distribution per clip kind from run_eval.py output.

Usage: python3 packages/scoring-model/eval/summarize.py <results.json>
"""

import json
import statistics
import sys

ORDER = ["native", "correct", "missing-sounds", "mistake", "missing-word", "learner", "english-voice", "wrong-sentence", "silence"]


def main():
    results = json.load(open(sys.argv[1]))
    by_kind = {}
    for row in results:
        by_kind.setdefault(row["kind"], []).append(row)
    print("| Clips | n | New median | New range | Old median | Old range |")
    print("|---|---|---|---|---|---|")
    for kind in sorted(by_kind, key=lambda k: ORDER.index(k) if k in ORDER else 99):
        rows = by_kind[kind]
        new = [r["newPct"] for r in rows]
        old = [r["oldPct"] for r in rows if r.get("oldPct") is not None]
        old_cols = f"{statistics.median(old):.0f} | {min(old):.0f}-{max(old):.0f}" if old else "- | -"
        print(f"| {kind} | {len(rows)} | {statistics.median(new):.0f} | {min(new):.0f}-{max(new):.0f} | {old_cols} |")


if __name__ == "__main__":
    main()
