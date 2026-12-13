#!/usr/bin/env python3
"""
Generate new AI-written speaking lessons from a plan, with Polly audio.

  python3 scripts/generate-lessons.py <batch>            # generate missing lessons, write DynamoDB
  python3 scripts/generate-lessons.py <batch> --review   # Claude checks each lesson's CEFR level;
                                                         # flagged lessons are regenerated once
  python3 scripts/generate-lessons.py <batch> --publish  # rewrite DynamoDB from lessons.json only
  python3 scripts/generate-lessons.py <batch> --redo <id> "<note>"  # regenerate one lesson with a fix note

Input data/lessons/<batch>/plan.json: a list of
  {id, title, englishTitle, topic, cefr, difficulty, tone, voiceId, brief}
A dialog lesson adds {format: "dialog", register, lines: [min, max], cast: [{name, role, voice}]}
  and, for A1, stage: "A1.1"|"A1.2" (other levels use the CEFR level guide): one segment per line, each with its speaker, spoken by that
  speaker's voice.

Steps per lesson:
  1. Claude Haiku 4.5 writes 6-10 sentences at exactly the plan's CEFR level, with an
     English translation and a per-word English gloss.
  2. Polly speaks each sentence into data/s3-media/content/<id>/seg-<n>.mp3. Vicki and
     Daniel use the generative engine (no word speech marks, so word times are 0);
     Hannah (de-AT) has no generative voice and uses neural with word speech marks.
  3. The lesson (META + SEG rows) is added to data/lessons/<batch>/lessons.json and
     written to DynamoDB.

Lessons already in lessons.json are skipped, so re-runs cost nothing. --review keeps its
verdicts in review.json. Covers and scene images: generate-media.py; upload: sync-media.py
(run by a person).
"""

import argparse
import difflib
import json
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent
LESSONS = ROOT / "data" / "lessons"
MEDIA = ROOT / "data" / "s3-media"
REGION = "us-east-1"
TABLE = "GermanTrainer-Storage-Content"
MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0"
GENERATIVE = {"Vicki", "Daniel"}
LANGUAGE = {"Hannah": "de-AT"}
WORKERS = 6

LEVEL_GUIDE = {
    "A1": "very frequent everyday words, present tense, main clauses up to 6 words.",
    "A2": "common words for routine needs, Perfekt and modal verbs, short sentences joined with und/aber/weil.",
    "B1": "familiar topics, Präteritum, simple Konjunktiv II (würde, hätte, könnte), regular subordinate "
          "clauses (weil, dass, wenn, obwohl), 8-16 words per sentence.",
    "B2": "a real-world register (interview, commentary, podcast, negotiation, complaint), broad and topic-"
          "specific vocabulary, arguments and opinions, passive voice, Plusquamperfekt, nested subordinate "
          "clauses, 12-22 words per sentence.",
    "C1": "a formal or rhetorical register, wide and precise vocabulary with idioms, Konjunktiv II "
          "(also past), Passiv with modal verbs, Nominalstil, infinitive and participle constructions, "
          "15-26 words per sentence.",
    "C2": "a sophisticated, stylistically rich register (essay, feuilleton, festive speech, analysis), rare "
          "and nuanced vocabulary, idioms, Konjunktiv I for reported speech, Konjunktiv II, Nominalstil, "
          "dense participle attributes, 16-28 words per sentence.",
}

WRITE_PROMPT = """Write a German speaking lesson for adult learners at CEFR level {cefr} exactly.

Title: {title}
Situation: {brief}
Tone: {tone}
Language at {cefr}: {guide}

Rules:
- 6 to 10 natural, idiomatic sentences that a native speaker would really say or write in
  this situation, forming one coherent text. Each sentence must make sense when spoken alone.
- No real, identifiable living person by name. No numbers written as digits; write them as words.
- Mark direct speech with German quotation marks „…“, never with straight double quotes.
- For each sentence give a natural English translation.
{feedback}
Reply with JSON only:
{{"sentences": [{{"de": "...", "en": "..."}}]}}"""

STAGE_GUIDE = {
    "A1.1": "present tense only, sein/haben, W-questions and yes/no questions, very frequent words, "
            "3-8 words per line, no subordinate clauses.",
    "A1.2": "present tense, modal verbs (möchten, können, müssen), the imperative, a little Perfekt "
            "with haben/sein, und/aber/oder, 3-9 words per line, no subordinate clauses.",
}

REGISTER = {
    "Sie": "formal: both speakers say Sie to each other (Herr/Frau + last name).",
    "du": "informal: both speakers say du to each other.",
    "du/Sie": "mixed: the child says Sie to the adult, the adult says du to the child.",
    "Sie→du": "they start with Sie; in the middle one speaker offers du, and from then on both say du.",
}

DIALOG_PROMPT = """Write an everyday German dialog for a German textbook at level {stage}
(like the dialogs in Menschen, Netzwerk or Schritte).

Title: {title}
Situation: {brief}
Tone: {tone}
Speakers: {cast}
Register: {register}
Language at {stage}: {guide}

Rules:
- {lo} to {hi} lines. One short line per turn; the speakers take turns. Each line must make sense
  when spoken alone and sound like what people really say in Germany in this situation.
- Use only these speakers, with exactly these names. Check that every line fits its speaker's
  role (who sells and who pays, who asks and who answers back). People who meet for the first
  time do not know each other's names yet.
- Numbers must add up (prices, change). Say codes and phone numbers digit by digit.
- No real, identifiable person by name. No numbers written as digits; write them as words
  (also prices, times and phone numbers).
- For each line give a natural English translation.
{feedback}
Reply with JSON only:
{{"lines": [{{"speaker": "<name>", "de": "...", "en": "..."}}]}}"""

PROOFREAD_PROMPT = """You are a strict German proofreader. Fix every grammar, spelling, case, article,
conjugation, word-order and idiom error in these German sentences, and make any unnatural phrase
sound like a native speaker. Keep the meaning, the level of difficulty and the number of sentences.
Keep the register (du or Sie) of each sentence. Write numbers as words. Keep German quotation
marks „…“ for direct speech. Update the English
translation if the German changed.
Reply with JSON only, same shape: {"sentences": [{"de": "...", "en": "..."}]}

"""

GLOSS_PROMPT = """Give a short English meaning (1-3 words) for every numbered German token below,
in the context of its sentence. Each sentence is followed by the index=token pairs to gloss.
Give a meaning for every listed index, also for verb parts at the end of a clause and for each
word of an idiom; ignore punctuation attached to a token.
Reply with JSON only: {"s0": {"0": "meaning", "1": "meaning", ...}, "s1": {...}}

"""

REVIEW_PROMPT = """You are a CEFR examiner for German. A lesson is meant to be at level {cefr}.
Read the sentences a learner must say. Does the language (vocabulary, sentence length, clauses,
tenses and moods, abstractness) match {cefr}? Answer "matches": false only if it is clearly at a
different level (too easy or too hard) or sounds unnatural.

Reply with JSON only: {{"matches": true|false, "level": "<your level>", "reason": "<one sentence>",
"fix": "<if false: what to change to reach {cefr}>"}}

Title: {title}
Sentences:
{sentences}"""


def claude(rt, prompt, max_tokens=4000):
    body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": prompt}]}
    for attempt in range(8):
        try:
            resp = rt.invoke_model(modelId=MODEL, body=json.dumps(body))
            text = json.loads(resp["body"].read())["content"][0]["text"]
            text = re.sub(r'„([^"„“]*)"', r"„\1“", text[text.index("{"):text.rindex("}") + 1])
            return json.loads(text)
        except rt.exceptions.ThrottlingException:
            time.sleep(5 * (attempt + 1))
        except ValueError:
            continue
    raise RuntimeError("no valid JSON from Claude")


def dialog_prompt(item, feedback):
    lo, hi = item["lines"]
    stage = item.get("stage", item["cefr"])
    return DIALOG_PROMPT.format(
        stage=stage, title=item["title"], brief=item["brief"], tone=item.get("tone", "conversational"),
        guide=STAGE_GUIDE.get(stage) or LEVEL_GUIDE[item["cefr"]],
        cast="; ".join(f"{c['name']} ({c['role']})" for c in item["cast"]),
        register=REGISTER[item["register"]], lo=lo, hi=hi,
        feedback=f"- A reviewer asked for this change to the last draft: {feedback}\n" if feedback else "")


def draft(rt, item, feedback):
    if item.get("format") == "dialog":
        names = {c["name"] for c in item["cast"]}
        lines = claude(rt, dialog_prompt(item, feedback), 5000).get("lines", [])
        lo, hi = item["lines"]
        ok = lo <= len(lines) <= hi and all(l.get("speaker") in names for l in lines)
        return lines if ok else []
    prompt = WRITE_PROMPT.format(cefr=item["cefr"], title=item["title"], brief=item["brief"],
                                 tone=item.get("tone", "conversational"), guide=LEVEL_GUIDE[item["cefr"]],
                                 feedback=f"- An examiner said the last draft missed the level: {feedback}\n"
                                 if feedback else "")
    sents = claude(rt, prompt).get("sentences", [])
    return sents if 6 <= len(sents) <= 10 else []


def write_sentences(rt, item, feedback=""):
    for attempt in range(4):
        sents = draft(rt, item, feedback)
        if sents and all(s.get("de") and s.get("en") for s in sents):
            fixed = proofread(rt, sents)
            sents = [{**({"speaker": s["speaker"]} if s.get("speaker") else {}),
                      "de": re.sub(r"\s+", " ", f["de"]).strip(), "en": f["en"].strip()}
                     for s, f in zip(sents, fixed)]
            for s, gloss in zip(sents, gloss_sentences(rt, item["id"], [s["de"] for s in sents])):
                s["gloss"] = gloss
            return sents
        print(f"  write retry {item['id']} ({attempt + 1})")
    raise RuntimeError(f"{item['id']}: no valid sentences")


def proofread(rt, sents):
    numbered = json.dumps({"sentences": [{"de": s["de"], "en": s["en"]} for s in sents]}, ensure_ascii=False)
    for attempt in range(3):
        fixed = claude(rt, PROOFREAD_PROMPT + numbered).get("sentences", [])
        if len(fixed) == len(sents) and all(f.get("de") and f.get("en") for f in fixed):
            return fixed
    return sents


def gloss_sentences(rt, cid, texts):
    tokens = [t.split() for t in texts]
    out = [[t if not normalize(t) else "" for t in toks] for toks in tokens]
    for attempt in range(5):
        todo = [i for i in range(len(texts)) if not all(out[i])]
        if not todo:
            return out
        if attempt:
            print(f"  gloss {cid}: {sum(not g for o in out for g in o)} words left (try {attempt + 1})")
        listing = "\n".join(
            f"s{i}: {texts[i]}\n  give: " + " ".join(f"{k}={t}" for k, t in enumerate(tokens[i]) if not out[i][k])
            for i in todo)
        answer = claude(rt, GLOSS_PROMPT + listing, 6000)
        for i in todo:
            got = answer.get(f"s{i}") or {}
            for k in range(len(tokens[i])):
                if not out[i][k]:
                    out[i][k] = str(got.get(str(k), "")).strip()
    raise RuntimeError(f"{cid}: gloss incomplete")


def polly_call(polly, text, voice, **kw):
    engine = "generative" if voice in GENERATIVE else "neural"
    for attempt in range(6):
        try:
            return polly.synthesize_speech(Engine=engine, VoiceId=voice, Text=text,
                                           LanguageCode=LANGUAGE.get(voice, "de-DE"), **kw)
        except polly.exceptions.ThrottlingException:
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("Polly throttled")


def duration_ms(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=nw=1:nk=1", str(path)], capture_output=True, text=True, check=True)
    return int(float(out.stdout.strip()) * 1000)


def speech_marks(polly, text, voice):
    resp = polly_call(polly, text, voice, OutputFormat="json", SpeechMarkTypes=["word"])
    return [json.loads(line) for line in resp["AudioStream"].read().decode().splitlines() if line.strip()]


def normalize(token):
    return re.sub(r"[^\wäöüß]", "", token.lower())


def timed_words(sentence, marks, end_ms):
    tokens = sentence["de"].split()
    times = [(0, 0)] * len(tokens)
    if marks:
        a = [normalize(t) for t in tokens]
        b = [normalize(m["value"]) for m in marks]
        match = {}
        for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
            for k in range(blk.size):
                match[blk.a + k] = blk.b + k
        starts = [marks[match[i]]["time"] if i in match else None for i in range(len(tokens))]
        for i in range(len(starts)):
            if starts[i] is None:
                starts[i] = starts[i - 1] if i else 0
        times = [(s, starts[i + 1] if i + 1 < len(starts) and starts[i + 1] > s else end_ms)
                 for i, s in enumerate(starts)]
    return [{"german": t, "english": g, "startTime": s, "endTime": e}
            for t, g, (s, e) in zip(tokens, sentence["gloss"], times)]


def synthesize(polly, item, sentences):
    folder = MEDIA / "content" / item["id"]
    for old in folder.glob("seg-*.mp3"):
        old.unlink()
    folder.mkdir(parents=True, exist_ok=True)
    voices = {c["name"]: c["voice"] for c in item.get("cast", [])}
    segments = []
    for i, s in enumerate(sentences):
        voice = voices.get(s.get("speaker"), item["voiceId"])
        out = folder / f"seg-{i}.mp3"
        out.write_bytes(polly_call(polly, s["de"], voice, OutputFormat="mp3")["AudioStream"].read())
        end = duration_ms(out)
        marks = [] if voice in GENERATIVE else speech_marks(polly, s["de"], voice)
        segments.append({
            "pk": f"CONTENT#{item['id']}", "sk": f"SEG#{i}", "segmentIndex": i,
            **({"speaker": s["speaker"], "voiceId": voice} if s.get("speaker") else {}),
            "germanText": s["de"], "englishTranslation": s["en"],
            "startTime": 0, "endTime": end, "words": timed_words(s, marks, end),
        })
    return segments


def build_lesson(rt, polly, item, feedback=""):
    sentences = write_sentences(rt, item, feedback)
    segments = synthesize(polly, item, sentences)
    now = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    meta = {
        "pk": f"CONTENT#{item['id']}", "sk": "META", "id": item["id"],
        "title": item["title"], "englishTitle": item["englishTitle"],
        "topic": item["topic"], "difficulty": item["difficulty"], "cefr": item["cefr"],
        "tone": item.get("tone", ""), "voiceId": item["voiceId"],
        "mediaType": "audio-with-image", "mediaUrl": "", "coverImageUrl": "",
        "license": "owned", "monetizable": True, "sourceAttribution": "AI-generated",
        "totalSegments": len(segments), "maxScore": sum(len(s["germanText"]) for s in segments),
        "durationSec": round(sum(s["endTime"] for s in segments) / 1000),
        "createdAt": now,
        **({"register": item["register"]} if item.get("format") == "dialog" else {}),
        **({"stage": item["stage"]} if item.get("stage") else {}),
    }
    print(f"  made {item['id']}: {len(segments)} sentences, {meta['durationSec']} s ({item['voiceId']})")
    return {"meta": meta, "segments": segments}


def with_media_links(lesson):
    cid = lesson["meta"]["id"]
    meta = dict(lesson["meta"])
    if (MEDIA / "covers" / f"{cid}.jpg").exists():
        meta["coverImageUrl"] = f"covers/{cid}.jpg"
    segments = []
    for seg in lesson["segments"]:
        seg = dict(seg)
        if (MEDIA / "scenes" / cid / f"seg-{seg['segmentIndex']}.jpg").exists():
            seg["imageUrl"] = f"scenes/{cid}/seg-{seg['segmentIndex']}.jpg"
        segments.append(seg)
    return meta, segments


def write_ddb(lessons):
    table = boto3.resource("dynamodb", region_name=REGION).Table(TABLE)
    with table.batch_writer(overwrite_by_pkeys=["pk", "sk"]) as batch:
        for lesson in lessons:
            meta, segments = with_media_links(lesson)
            batch.put_item(Item=meta)
            for seg in segments:
                batch.put_item(Item=json.loads(json.dumps(seg), parse_float=Decimal))
    print(f"  wrote {len(lessons)} lessons, {sum(len(l['segments']) for l in lessons)} segments")


def delete_extra_segments(lesson, old_count):
    table = boto3.resource("dynamodb", region_name=REGION).Table(TABLE)
    for i in range(len(lesson["segments"]), old_count):
        table.delete_item(Key={"pk": lesson["meta"]["pk"], "sk": f"SEG#{i}"})


class Batch:
    def __init__(self, name):
        self.folder = LESSONS / name
        self.plan = json.loads((self.folder / "plan.json").read_text())
        self.path = self.folder / "lessons.json"
        rows = json.loads(self.path.read_text()) if self.path.exists() else []
        self.lessons = {l["meta"]["id"]: l for l in rows}
        self.lock = threading.Lock()

    def put(self, lesson):
        with self.lock:
            self.lessons[lesson["meta"]["id"]] = lesson
            order = [p["id"] for p in self.plan]
            rows = sorted(self.lessons.values(), key=lambda l: order.index(l["meta"]["id"])
                          if l["meta"]["id"] in order else len(order))
            self.path.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n")

    def rows(self):
        return list(self.lessons.values())


def generate(batch):
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    polly = boto3.client("polly", region_name=REGION)
    todo = [p for p in batch.plan if p["id"] not in batch.lessons]
    print(f"plan: {len(batch.plan)}, done: {len(batch.plan) - len(todo)}, to make: {len(todo)}")

    def one(item):
        try:
            lesson = build_lesson(rt, polly, item)
        except Exception as e:
            print(f"  FAILED {item['id']}: {e}")
            return
        batch.put(lesson)
        write_ddb([lesson])

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, todo))


def review(batch):
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    polly = boto3.client("polly", region_name=REGION)
    path = batch.folder / "review.json"
    verdicts = json.loads(path.read_text()) if path.exists() else {}
    lock = threading.Lock()
    plan = {p["id"]: p for p in batch.plan}

    def check(lesson):
        meta = lesson["meta"]
        return claude(rt, REVIEW_PROMPT.format(
            cefr=f"{meta['cefr']} ({meta['stage']})" if meta.get("stage") else meta["cefr"], title=meta["title"],
            sentences="\n".join(s["germanText"] for s in lesson["segments"])), 400)

    def one(cid):
        lesson = batch.lessons[cid]
        entry = verdicts.get(cid, {})
        if "first" not in entry:
            entry["first"] = check(lesson)
        if not entry["first"].get("matches") and "retry" not in entry:
            print(f"  flagged {cid}: {entry['first'].get('level')} - {entry['first'].get('reason')}")
            old = len(lesson["segments"])
            new = build_lesson(rt, polly, plan[cid], entry["first"].get("fix") or entry["first"].get("reason"))
            batch.put(new)
            write_ddb([new])
            delete_extra_segments(new, old)
            entry["retry"] = check(new)
        with lock:
            verdicts[cid] = entry
            path.write_text(json.dumps(dict(sorted(verdicts.items())), indent=2, ensure_ascii=False) + "\n")

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, [c for c in batch.lessons if c in plan]))
    flagged = [c for c, v in verdicts.items() if not v["first"].get("matches")]
    still = [c for c in flagged if not v_ok(verdicts[c].get("retry"))]
    print(f"reviewed {len(verdicts)}, flagged {len(flagged)}, still flagged after retry {len(still)}")


def redo(batch, fixes):
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    polly = boto3.client("polly", region_name=REGION)
    plan = {p["id"]: p for p in batch.plan}

    def one(fix):
        cid, note = fix
        old = len(batch.lessons[cid]["segments"]) if cid in batch.lessons else 0
        try:
            new = build_lesson(rt, polly, plan[cid], note)
        except Exception as e:
            print(f"  FAILED {cid}: {e}")
            return
        batch.put(new)
        write_ddb([new])
        delete_extra_segments(new, old)

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, fixes))


def v_ok(verdict):
    return bool(verdict and verdict.get("matches"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("batch")
    ap.add_argument("--publish", action="store_true", help="only rewrite DynamoDB from lessons.json")
    ap.add_argument("--review", action="store_true", help="CEFR self-review; regenerate flagged once")
    ap.add_argument("--redo", nargs=2, action="append", metavar=("ID", "NOTE"),
                    help="regenerate one lesson with a reviewer's note (repeatable)")
    args = ap.parse_args()
    batch = Batch(args.batch)
    if args.redo:
        redo(batch, args.redo)
    elif args.publish:
        write_ddb(batch.rows())
    elif args.review:
        review(batch)
    else:
        generate(batch)


if __name__ == "__main__":
    sys.exit(main())
