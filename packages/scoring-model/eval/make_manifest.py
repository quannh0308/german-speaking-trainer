"""Builds eval/manifest.json: real learner recordings and native segment audio, each with its expected text.

Usage (repo root): python3 packages/scoring-model/eval/make_manifest.py [--native N]
"""

import argparse
import glob
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
DATA = os.path.join(ROOT, "data")


def load_segments():
    texts = {}
    for item in json.load(open(os.path.join(DATA, "dynamodb", "GermanTrainer-Storage-Content.json"))):
        if str(item.get("sk", "")).startswith("SEG#") and item.get("germanText"):
            content_id = item["pk"].split("#", 1)[1]
            texts[(content_id, int(item["segmentIndex"]))] = item["germanText"]
    return texts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--native", type=int, default=30)
    args = parser.parse_args()

    texts = load_segments()
    sessions = {}
    for item in json.load(open(os.path.join(DATA, "dynamodb", "GermanTrainer-Storage-Scores.json"))):
        if item.get("sk") == "META" and item.get("sessionId"):
            sessions[item["sessionId"]] = item

    cases = []
    for path in sorted(glob.glob(os.path.join(DATA, "s3-recordings", "recordings", "*", "seg-*.*"))):
        session_id = os.path.basename(os.path.dirname(path))
        segment = int(os.path.basename(path).split("-")[1].split(".")[0])
        session = sessions.get(session_id)
        if not session:
            continue
        text = texts.get((session["contentId"], segment))
        if not text:
            continue
        old = session.get(f"score_seg{segment}") or {}
        old_pct = round(100 * float(old["score"]) / float(old["maxScore"]), 1) if old.get("maxScore") else None
        cases.append({"kind": "learner", "audio": os.path.relpath(path, ROOT), "text": text, "storedOldPct": old_pct})

    native = []
    for path in sorted(glob.glob(os.path.join(DATA, "s3-media", "content", "*", "seg-*.mp3"))):
        content_id = os.path.basename(os.path.dirname(path))
        segment = int(os.path.basename(path).split("-")[1].split(".")[0])
        text = texts.get((content_id, segment))
        if text and os.path.getsize(path) > 1000:
            native.append({"kind": "native", "audio": os.path.relpath(path, ROOT), "text": text})
    step = max(1, len(native) // max(args.native, 1))
    native = native[::step][: args.native]

    wrong_text = []
    for i, case in enumerate(native[:10]):
        other = native[(i + 5) % len(native)]
        wrong_text.append({"kind": "wrong-sentence", "audio": case["audio"], "text": other["text"]})

    out = os.path.join(os.path.dirname(__file__), "manifest.json")
    json.dump(cases + native + wrong_text, open(out, "w"), ensure_ascii=False, indent=1)
    print(f"{len(cases)} learner, {len(native)} native, {len(wrong_text)} wrong-sentence -> {out}")


if __name__ == "__main__":
    main()
