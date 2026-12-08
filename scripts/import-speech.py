#!/usr/bin/env python3
"""
Turn a real recorded speech into practice lessons (one per chapter).

Input folder data/speeches/<slug>/ (all kept in git):
  speech.json   metadata (title, speaker, date, source, license, chapter size)
  text.txt      the official text (Bundestag protocol, government transcript...)
  audio.mp3     the original recording
  asr.json      Whisper word timings: {"words": [{"w","s","e"}]}

  python3 scripts/import-speech.py <slug>            # plan, cut, write DynamoDB
  python3 scripts/import-speech.py <slug> --publish  # rewrite DynamoDB from lessons.json

Steps:
  1. The official text is split into sentences, and sentences over 18 words are
     split at commas and conjunctions into parts of 5-18 words. Claude translates
     each segment. Cached in segments.json.
  2. The official words are aligned to the Whisper words (difflib), so every
     segment gets the real start and end time of its words in the recording.
     Segments the speaker did not say as written (< 50 % of words matched) are
     dropped.
  3. Each segment is cut from audio.mp3 into data/s3-media/content/<id>/seg-<n>.mp3.
  4. Segments are grouped into chapters of about `chapterSize`, and each chapter
     becomes one CONTENT#<slug>-<nn> lesson with topic "speeches". Everything
     written to DynamoDB is also kept in lessons.json.

Upload the cut audio with scripts/sync-media.py (the agent cannot upload files).
"""

import argparse
import difflib
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent
SPEECHES = ROOT / "data" / "speeches"
MEDIA = ROOT / "data" / "s3-media"
REGION = "us-east-1"
TABLE = "GermanTrainer-Storage-Content"
MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0"
PAD_BEFORE = 0.20
PAD_AFTER = 0.35

MAX_WORDS = 18
MIN_WORDS = 5
ABBREVIATIONS = {"dr", "prof", "z", "b", "bzw", "ca", "nr", "st", "vgl", "usw", "u", "a"}
CONJUNCTIONS = {"und", "aber", "oder", "denn", "weil", "dass", "wenn", "als", "doch", "sondern",
                "damit", "obwohl", "während", "die", "der", "das", "wie", "wo"}
TRANSLATE_PROMPT = (
    "Translate each numbered segment of a real German speech into natural English. "
    "Keep the numbering. Return JSON only: an array of strings, one per segment, in order.\n\n"
)


def normalize(token):
    return re.sub(r"[^\wäöüß]", "", token.lower().replace("ß", "ss"))


def split_sentences(text):
    words, out, cur = re.sub(r"\s+", " ", text).strip().split(" "), [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else ""
        stem = normalize(w)
        ends = w[-1:] in ".!?" or w.endswith((".“", "!“", "?“", '."'))
        if ends and (not nxt or nxt[:1].isupper() or nxt[:1] in "„\"(") \
                and not stem.isdigit() and stem not in ABBREVIATIONS:
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out


def split_long(words):
    if len(words) <= MAX_WORDS:
        return [words]
    cuts = [i for i in range(MIN_WORDS, len(words) - MIN_WORDS + 1)
            if words[i - 1][-1:] in ",;:–" or words[i - 1] == "–"
            or (normalize(words[i]) in CONJUNCTIONS and words[i - 1][-1:] == ",")]
    cuts = cuts or [i for i in range(MIN_WORDS, len(words) - MIN_WORDS + 1)
                    if normalize(words[i]) in CONJUNCTIONS]
    if not cuts:
        return [words]
    mid = min(cuts, key=lambda i: abs(i - len(words) / 2))
    return split_long(words[:mid]) + split_long(words[mid:])


def translate(rt, texts):
    numbered = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(texts))
    for attempt in range(3):
        body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": 6000,
                "messages": [{"role": "user", "content": TRANSLATE_PROMPT + numbered}]}
        out = json.loads(rt.invoke_model(modelId=MODEL, body=json.dumps(body))["body"].read())
        out = out["content"][0]["text"]
        try:
            en = json.loads(out[out.index("["):out.rindex("]") + 1])
        except ValueError:
            continue
        if len(en) == len(texts):
            return [re.sub(r"^\d+\.\s*", "", e) for e in en]
        print(f"  translate retry {attempt + 1}: {len(en)} for {len(texts)}")
    raise RuntimeError("translation count mismatch")


def plan_segments(folder):
    cache = folder / "segments.json"
    if cache.exists():
        return json.loads(cache.read_text())
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    de = [" ".join(p) for s in split_sentences((folder / "text.txt").read_text())
          for p in split_long(s)]
    batches = [de[i:i + 40] for i in range(0, len(de), 40)]
    with ThreadPoolExecutor(6) as pool:
        en = [e for part in pool.map(lambda b: translate(rt, b), batches) for e in part]
    segs = [{"de": d, "en": e} for d, e in zip(de, en)]
    cache.write_text(json.dumps(segs, indent=1, ensure_ascii=False) + "\n")
    return segs


def align(segs, asr_words):
    off = [(i, w) for i, s in enumerate(segs) for w in s["de"].split()]
    a = [normalize(w) for _, w in off]
    b = [normalize(w["w"]) for w in asr_words]
    match = {}
    for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            match[blk.a + k] = blk.b + k
    timed, pos = [], 0
    for i, s in enumerate(segs):
        n = len(s["de"].split())
        idx = [match[j] for j in range(pos, pos + n) if j in match]
        words = s["de"].split()
        if len(idx) >= max(2, 0.5 * n):
            start, end = asr_words[idx[0]]["s"], asr_words[idx[-1]]["e"]
            word_times = []
            for j, w in zip(range(pos, pos + n), words):
                hit = asr_words[match[j]] if j in match else None
                word_times.append((w, hit["s"] if hit else None, hit["e"] if hit else None))
            timed.append({**s, "start": start, "end": end, "words": word_times})
        pos += n
    for k, t in enumerate(timed):
        lo = timed[k - 1]["end"] if k else 0.0
        hi = timed[k + 1]["start"] if k + 1 < len(timed) else t["end"] + PAD_AFTER
        t["start"] = max(lo, t["start"] - PAD_BEFORE)
        t["end"] = min(hi, t["end"] + PAD_AFTER)
    return timed


def chapters(timed, size):
    out, cur = [], []
    for t in timed:
        cur.append(t)
        if len(cur) >= size and t["de"].rstrip()[-1:] in ".!?":
            out.append(cur)
            cur = []
    if cur:
        if out and len(cur) < size // 2:
            out[-1].extend(cur)
        else:
            out.append(cur)
    return out


def word_rows(t):
    rows, base = [], t["start"]
    for w, s, e in t["words"]:
        rows.append({"german": w, "english": "",
                     "startTime": int(max(0, (s - base)) * 1000) if s is not None else 0,
                     "endTime": int(max(0, (e - base)) * 1000) if e is not None else 0})
    return rows


def cut(audio, cid, i, t):
    out = MEDIA / "content" / cid / f"seg-{i}.mp3"
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t['start']:.3f}", "-to", f"{t['end']:.3f}",
                    "-i", str(audio), "-ac", "1", "-ar", "24000", "-b:a", "48k", str(out)], check=True)


def build_lessons(slug):
    folder = SPEECHES / slug
    meta = json.loads((folder / "speech.json").read_text())
    segs = plan_segments(folder)
    asr = json.loads((folder / "asr.json").read_text())["words"]
    timed = align(segs, asr)
    print(f"  {slug}: {len(segs)} segments planned, {len(timed)} aligned to the recording")
    groups = chapters(timed, meta.get("chapterSize", 10))
    lessons = []
    for p, group in enumerate(groups, start=1):
        cid = f"{slug}-{p:02d}"
        for i, t in enumerate(group):
            cut(folder / "audio.mp3", cid, i, t)
        lessons.append({
            "meta": {
                "pk": f"CONTENT#{cid}", "sk": "META", "id": cid,
                "title": f"{meta['title']} · Teil {p}/{len(groups)}",
                "englishTitle": f"{meta['speaker']}, {meta['place']}, {meta['date']}",
                "topic": "speeches", "difficulty": meta["difficulty"],
                "mediaType": "audio-with-image", "mediaUrl": "", "coverImageUrl": "",
                "license": meta["license"], "monetizable": False,
                "sourceAttribution": meta["attribution"],
                "totalSegments": len(group), "maxScore": sum(len(t["de"]) for t in group),
                "createdAt": f"{meta['createdAt'][:-5]}{p:02d}.000Z",
                "series": {"id": slug, "title": meta["title"], "speaker": meta["speaker"],
                           "date": meta["date"], "part": p, "parts": len(groups)},
            },
            "segments": [{
                "pk": f"CONTENT#{cid}", "sk": f"SEG#{i}", "segmentIndex": i,
                "germanText": t["de"], "englishTranslation": t["en"],
                "startTime": 0, "endTime": int((t["end"] - t["start"]) * 1000),
                "words": word_rows(t),
                "source": {"start": round(t["start"], 3), "end": round(t["end"], 3)},
            } for i, t in enumerate(group)],
        })
    (folder / "lessons.json").write_text(json.dumps(lessons, indent=1, ensure_ascii=False) + "\n")
    return lessons


def write_ddb(lessons):
    table = boto3.resource("dynamodb", region_name=REGION).Table(TABLE)
    with table.batch_writer() as batch:
        for lesson in lessons:
            batch.put_item(Item=lesson["meta"])
            for seg in lesson["segments"]:
                batch.put_item(Item=json.loads(json.dumps(seg), parse_float=Decimal))
    print(f"  wrote {len(lessons)} lessons, {sum(len(l['segments']) for l in lessons)} segments")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug")
    ap.add_argument("--publish", action="store_true", help="only rewrite DynamoDB from lessons.json")
    args = ap.parse_args()
    folder = SPEECHES / args.slug
    if args.publish:
        lessons = json.loads((folder / "lessons.json").read_text())
    else:
        lessons = build_lessons(args.slug)
    write_ddb(lessons)


if __name__ == "__main__":
    sys.exit(main())
