#!/usr/bin/env python3
"""
Grade every speaking lesson with a CEFR level and keep the result in git.

  python3 scripts/grade-cefr.py            # grade lessons missing from data/cefr.json, then publish
  python3 scripts/grade-cefr.py --dry-run  # grade only, no DynamoDB writes
  python3 scripts/grade-cefr.py --publish  # only write cefr + durationSec from data/cefr.json (no Bedrock)
  python3 scripts/grade-cefr.py <id> ...   # grade only these lessons (if missing), then publish

Claude Haiku 4.5 reads the title and every sentence and answers {cefr, reason}. The
level is clamped to the band of the lesson's difficulty (beginner A1-A2, intermediate
B1-B2, advanced B2-C2). durationSec is the summed spoken time of the segments
(endTime - startTime, else the last word's endTime). Ids already in data/cefr.json are
skipped, so re-runs cost nothing; after a migration --publish restores the fields.
"""

import argparse
import json
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent
OUT = ROOT / "data" / "cefr.json"
REGION = "us-east-1"
CONTENT_TABLE = "GermanTrainer-Storage-Content"
MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0"
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
BANDS = {"beginner": ("A1", "A2"), "intermediate": ("B1", "B2"), "advanced": ("B2", "C2")}
WORKERS = 8

RUBRIC = """You are a CEFR examiner for German. Grade the German text of one speaking lesson
with exactly one CEFR level (A1, A2, B1, B2, C1, C2). Judge the text a learner must say,
not the topic. Use these criteria together:

- Vocabulary range: A1 = very frequent everyday words; A2 = common words for routine
  needs; B1 = familiar topics, some less frequent words; B2 = broad range incl. abstract
  and topic-specific words; C1 = wide, idiomatic, precise; C2 = rare, nuanced, stylistic.
- Sentence length: A1 short (up to ~6 words); A2 short simple sentences joined with und/aber;
  B1 medium; B2 long; C1/C2 long and dense.
- Subordinate clauses: A1 none; A2 few (weil, dass, wenn); B1 regular; B2 frequent and
  nested; C1/C2 complex, with infinitive and participle constructions.
- Tenses and moods: A1 present; A2 Perfekt, modal verbs; B1 Präteritum, simple Konjunktiv II
  (würde, hätte); B2 passive, Konjunktiv II past, Plusquamperfekt; C1/C2 Konjunktiv I,
  passive with modals, nominal style.
- Abstractness: A1/A2 concrete here-and-now; B1 personal experience and plans; B2 arguments
  and opinions; C1/C2 abstract, formal or rhetorical discourse.

Reply with JSON only: {"cefr": "<level>", "reason": "<one short English sentence>"}

Title: {title}
Sentences:
{sentences}"""


def lessons():
    """contentId -> (META row, segment rows in order)."""
    table = boto3.resource("dynamodb", region_name=REGION).Table(CONTENT_TABLE)
    rows, kwargs = [], {}
    while True:
        page = table.scan(**kwargs)
        rows += [r for r in page["Items"] if str(r["pk"]).startswith("CONTENT#")]
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    out = {}
    for r in rows:
        cid = r["pk"].split("#", 1)[1]
        entry = out.setdefault(cid, [None, []])
        if r["sk"] == "META":
            entry[0] = r
        elif str(r["sk"]).startswith("SEG#"):
            entry[1].append(r)
    return {c: (m, sorted(s, key=lambda x: int(x["sk"][4:]))) for c, (m, s) in out.items() if m}


def duration_sec(segments):
    total_ms = 0
    for s in segments:
        end, start = s.get("endTime"), s.get("startTime")
        if end is not None:
            total_ms += max(0, float(end) - float(start or 0))
        elif s.get("words"):
            total_ms += float(s["words"][-1].get("endTime") or 0)
    return round(total_ms / 1000)


def clamp(level, difficulty):
    lo, hi = BANDS.get(difficulty, ("A1", "C2"))
    i = min(max(LEVELS.index(level), LEVELS.index(lo)), LEVELS.index(hi))
    return LEVELS[i]


def grade(rt, meta, segments):
    text = "\n".join(s.get("germanText") or "" for s in segments)
    prompt = RUBRIC.replace("{title}", meta.get("title", "")).replace("{sentences}", text)
    body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": 200,
            "messages": [{"role": "user", "content": prompt}]}
    for attempt in range(8):
        try:
            resp = rt.invoke_model(modelId=MODEL, body=json.dumps(body))
            break
        except rt.exceptions.ThrottlingException:
            time.sleep(5 * (attempt + 1))
    else:
        raise RuntimeError("throttled")
    raw = json.loads(resp["body"].read())["content"][0]["text"]
    data = json.loads(re.search(r"\{.*\}", raw, re.S).group(0))
    level = str(data["cefr"]).upper().strip()
    if level not in LEVELS:
        raise ValueError(f"bad level {level!r}")
    return level, str(data.get("reason", "")).strip()


def save(results):
    OUT.write_text(json.dumps(dict(sorted(results.items())), indent=2, ensure_ascii=False) + "\n")


def run_grading(only=None):
    results = json.loads(OUT.read_text()) if OUT.exists() else {}
    all_lessons = lessons()
    todo = [c for c in all_lessons if c not in results and (not only or c in only)]
    print(f"lessons: {len(all_lessons)}, already graded: {len(all_lessons) - len(todo)}, to grade: {len(todo)}")
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    lock = threading.Lock()
    clamped = []

    def one(cid):
        meta, segs = all_lessons[cid]
        try:
            level, reason = grade(rt, meta, segs)
        except Exception as e:  # report and continue; a re-run picks it up
            print(f"  FAILED {cid}: {e}")
            return
        final = clamp(level, meta.get("difficulty"))
        if final != level:
            reason = f"{reason} (model said {level}, clamped to the {meta.get('difficulty')} band)"
            clamped.append(cid)
            print(f"  clamp  {cid}: {level} -> {final} ({meta.get('difficulty')})")
        with lock:
            results[cid] = {"cefr": final, "reason": reason, "durationSec": duration_sec(segs)}
            if len(results) % 25 == 0:
                save(results)

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, todo))
    save(results)
    print(f"graded {len(todo)}, clamped {len(clamped)}, total in {OUT.relative_to(ROOT)}: {len(results)}")


def publish():
    results = json.loads(OUT.read_text())
    table = boto3.resource("dynamodb", region_name=REGION).Table(CONTENT_TABLE)
    done = missing = 0
    for cid, r in sorted(results.items()):
        try:
            table.update_item(Key={"pk": f"CONTENT#{cid}", "sk": "META"},
                              UpdateExpression="SET cefr = :c, durationSec = :d",
                              ExpressionAttributeValues={":c": r["cefr"], ":d": int(r["durationSec"])},
                              ConditionExpression="attribute_exists(pk)")
            done += 1
        except table.meta.client.exceptions.ConditionalCheckFailedException:
            missing += 1
    print(f"published cefr + durationSec on {done} lessons ({missing} ids not in the table)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--publish", action="store_true", help="only write data/cefr.json to DynamoDB")
    ap.add_argument("--dry-run", action="store_true", help="grade only, no DynamoDB writes")
    ap.add_argument("ids", nargs="*", help="grade only these content ids")
    args = ap.parse_args()
    if not args.publish:
        run_grading(set(args.ids))
    if not args.dry_run:
        publish()


if __name__ == "__main__":
    sys.exit(main())
