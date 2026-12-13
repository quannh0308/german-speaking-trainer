#!/usr/bin/env python3
"""
Turn a Grimm fairy tale (Kinder- und Hausmärchen, 7th edition 1857, public domain) into
practice lessons, one per scene-sized part, with Polly narration.

Input folder data/fairytales/<slug>/ (all kept in git):
  tale.json    {title, englishTitle, wikisource, difficulty, cast, cover}

  python3 scripts/import-fairytale.py <slug>            # fetch, modernise, split, translate,
                                                        # narrate, write DynamoDB
  python3 scripts/import-fairytale.py <slug> --build-only  # same, without DynamoDB
                                                        # (run sync-media.py, then --publish)
  python3 scripts/import-fairytale.py <slug> --prompts  # cover + scene prompts into media-prompts.json
  python3 scripts/import-fairytale.py <slug> --publish  # rewrite DynamoDB from lessons.json,
                                                        # linking covers and scenes that exist

Steps:
  1. source.txt: the 1857 text from German Wikisource (parse API), one paragraph per block.
  2. text.txt: the same words in modern spelling (daß -> dass, Thier -> Tier, gieng -> ging).
     Claude changes spelling only; a token-by-token check keeps the original word wherever
     the answer added, dropped or changed a word.
  3. Sentences are split at clause boundaries into segments of 5-22 words; Claude translates
     and glosses each one (segments.json).
  4. Parts of 12-20 segments, cut at paragraph breaks. Each part is one lesson
     grimm-<slug>-<nn> (topic "fairytales", license public-domain, series = the tale).
  5. Polly (Vicki, generative) speaks each segment into data/s3-media/content/<id>/seg-<n>.mp3.

Covers and scenes: --prompts, then generate-media.py --covers / --scenes; levels: grade-cefr.py;
upload: sync-media.py.
"""

import argparse
import html
import importlib.util
import json
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path

import boto3
import boto3.dynamodb.conditions

ROOT = Path(__file__).parent.parent
TALES = ROOT / "data" / "fairytales"
MEDIA = ROOT / "data" / "s3-media"
PROMPTS = ROOT / "data" / "media-prompts.json"
REGION = "us-east-1"
TABLE = "GermanTrainer-Storage-Content"
VOICE = "Vicki"
SPEAKER = "Brüder Grimm"
YEAR = "1857"
PART_MIN, PART_TARGET, PART_MAX = 12, 16, 20
WIKISOURCE = "https://de.wikisource.org/w/api.php"
USER_AGENT = "german-speaking-trainer/1.0 (personal study app)"


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "scripts" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


GEN = load("generate-lessons")
SPEECH = load("import-speech")
SPEECH.MAX_WORDS = 22

MODERNISE_PROMPT = """Rewrite this paragraph from the 1857 edition of the Grimm fairy tales in modern
German spelling (the 1996/2006 reform). Change SPELLING ONLY: daß -> dass, wußte -> wusste,
muß -> muss, Thier -> Tier, thun -> tun, roth -> rot, Noth -> Not, gieng -> ging, fieng -> fing,
hieng -> hing, giebt -> gibt, Brod -> Brot, seyn -> sein, Grethel -> Gretel, Rothkäppchen ->
Rotkäppchen, Geislein -> Geißlein, and similar. Never add, drop, join, split or reorder words,
never replace a word with a different word, and keep every punctuation mark and quotation mark.
Reply with the rewritten paragraph only.

"""

TRANSLATE_PROMPT = (
    "Translate each numbered segment of a German fairy tale by the Brothers Grimm into natural, "
    "simple English. Keep the numbering. Return JSON only: an array of strings, one per segment, "
    "in order.\n\n"
)

SCENES_PROMPT = """A German fairy-tale lesson shows one storybook illustration per sentence. The same
characters must look the same in every picture, so the image generator puts this fixed cast line
in front of every scene (do not repeat it in the scenes):
{cast}

Write exactly {n} scenes, in order: one concrete moment per sentence, 15-30 words each, that makes
the sentence's meaning visible. Keep it gentle, like a children's picture book: no blood, no
injuries, no weapons in use, nothing frightening; show danger by mood (a dark forest, a worried
face) and leave out cruel details. Never give ages of children. No text, letters or signs.
Return JSON only: {{"scenes": ["...", ...]}}

Tale: {title}, part {part} of {parts}
Sentences:
{sentences}"""


def tale_meta(slug):
    return json.loads((TALES / slug / "tale.json").read_text())


def fetch_source(slug, meta):
    out = TALES / slug / "source.txt"
    if out.exists():
        return out.read_text()
    q = urllib.parse.urlencode({"action": "parse", "page": meta["wikisource"], "prop": "text",
                                "format": "json", "formatversion": "2"})
    req = urllib.request.Request(f"{WIKISOURCE}?{q}", headers={"User-Agent": USER_AGENT})
    for attempt in range(6):
        try:
            page = json.loads(urllib.request.urlopen(req).read())["parse"]["text"]
            break
        except Exception:
            time.sleep(20 * (attempt + 1))
    page = re.sub(r'<span class="PageNumber".*?</span>', " ", page, flags=re.S)
    page = re.sub(r'<div style="text-align:center[^"]*">.*?</div>', " ", page, flags=re.S)
    page = re.sub(r"<sup.*?</sup>", "", page, flags=re.S).split("Anmerkungen (Wikisource)")[0]
    paras = []
    for p in re.findall(r"<p>(.*?)</p>", page, flags=re.S):
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", p))).strip()
        if not text:
            continue
        if paras and text[0].islower():
            paras[-1] += " " + text
        else:
            paras.append(text)
    out.write_text("\n\n".join(paras) + "\n")
    return out.read_text()


def spelling_key(word):
    """Collapse the 1857 -> modern spelling differences, so only spelling changes compare equal."""
    w = SPEECH.normalize(word).replace("ss", "s")
    for old, new in (("th", "t"), ("ie", "i"), ("ey", "ei"), ("y", "i"), ("d", "t"), ("c", "k")):
        w = w.replace(old, new)
    return re.sub(r"(.)\1+", r"\1", w)


def respell(old, new):
    """The modern spelling of `old` from `new`, keeping old's punctuation; else old unchanged."""
    lead, core, tail = re.match(r"^(\W*)(.*?)(\W*)$", old).groups()
    new_core = re.match(r"^\W*(.*?)\W*$", new).group(1)
    if not new_core or spelling_key(core) != spelling_key(new_core):
        return old
    return lead + new_core + tail


def modernise_paragraph(rt, para):
    old = para.split()
    for attempt in range(3):
        body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": 4000,
                "messages": [{"role": "user", "content": MODERNISE_PROMPT + para}]}
        try:
            resp = rt.invoke_model(modelId=GEN.MODEL, body=json.dumps(body))
        except rt.exceptions.ThrottlingException:
            time.sleep(5 * (attempt + 1))
            continue
        new = json.loads(resp["body"].read())["content"][0]["text"].strip().split()
        if len(new) == len(old):
            return " ".join(respell(o, n) for o, n in zip(old, new))
    return para


def modernise(slug, source):
    out = TALES / slug / "text.txt"
    if out.exists():
        return out.read_text()
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    paras = [p for p in source.split("\n\n") if p.strip()]
    with ThreadPoolExecutor(6) as pool:
        modern = list(pool.map(lambda p: modernise_paragraph(rt, p.strip()), paras))
    out.write_text("\n\n".join(modern) + "\n")
    return out.read_text()


def plan_segments(slug, text):
    cache = TALES / slug / "segments.json"
    if cache.exists():
        return json.loads(cache.read_text())
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    segs = []
    for p, para in enumerate(t for t in text.split("\n\n") if t.strip()):
        for sentence in SPEECH.split_sentences(para):
            for part in SPEECH.split_long(sentence):
                segs.append({"paragraph": p, "de": " ".join(part)})
    batches = [segs[i:i + 30] for i in range(0, len(segs), 30)]
    with ThreadPoolExecutor(6) as pool:
        english = [e for b in pool.map(lambda b: translate(rt, [s["de"] for s in b]), batches) for e in b]
        glosses = [g for b in pool.map(lambda b: GEN.gloss_sentences(rt, slug, [s["de"] for s in b]), batches)
                   for g in b]
    for s, en, gloss in zip(segs, english, glosses):
        s["en"], s["gloss"] = en, gloss
    cache.write_text(json.dumps(segs, indent=1, ensure_ascii=False) + "\n")
    return segs


def translate(rt, texts):
    numbered = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(texts))
    for attempt in range(4):
        body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": 6000,
                "messages": [{"role": "user", "content": TRANSLATE_PROMPT + numbered}]}
        try:
            out = json.loads(rt.invoke_model(modelId=GEN.MODEL, body=json.dumps(body))["body"].read())
        except rt.exceptions.ThrottlingException:
            time.sleep(5 * (attempt + 1))
            continue
        out = out["content"][0]["text"]
        try:
            en = json.loads(out[out.index("["):out.rindex("]") + 1])
        except ValueError:
            continue
        if len(en) == len(texts):
            return [re.sub(r"^\d+\.\s*", "", e).strip() for e in en]
    if len(texts) == 1:
        raise RuntimeError("translation failed")
    half = len(texts) // 2
    return translate(rt, texts[:half]) + translate(rt, texts[half:])


def split_parts(segs):
    """Parts of PART_MIN-PART_MAX segments, cut at paragraph breaks where possible."""
    n_parts = max(1, round(len(segs) / PART_TARGET))
    size = len(segs) / n_parts
    breaks = [i for i in range(1, len(segs)) if segs[i]["paragraph"] != segs[i - 1]["paragraph"]]
    sentence_ends = [i for i in range(1, len(segs)) if segs[i - 1]["de"].rstrip(" “\"")[-1:] in ".!?"]
    cuts, start = [], 0
    for k in range(1, n_parts):
        ideal = round(k * size)
        lo, hi = start + PART_MIN, min(start + PART_MAX, len(segs) - PART_MIN)
        pick = [b for b in breaks if lo <= b <= hi] or [b for b in sentence_ends if lo <= b <= hi] \
            or [max(lo, min(ideal, hi))]
        start = min(pick, key=lambda b: abs(b - ideal))
        cuts.append(start)
    bounds = [0] + cuts + [len(segs)]
    return [segs[a:b] for a, b in zip(bounds, bounds[1:])]


def narrate(polly, cid, part):
    folder = MEDIA / "content" / cid
    folder.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, s in enumerate(part):
        out = folder / f"seg-{i}.mp3"
        if not out.exists():
            out.write_bytes(GEN.polly_call(polly, s["de"], VOICE, OutputFormat="mp3")["AudioStream"].read())
        end = GEN.duration_ms(out)
        rows.append({
            "pk": f"CONTENT#{cid}", "sk": f"SEG#{i}", "segmentIndex": i,
            "germanText": s["de"], "englishTranslation": s["en"],
            "startTime": 0, "endTime": end,
            "words": [{"german": w, "english": g, "startTime": 0, "endTime": 0}
                      for w, g in zip(s["de"].split(), s["gloss"])],
        })
    return rows


def build_lessons(slug):
    meta = tale_meta(slug)
    text = modernise(slug, fetch_source(slug, meta))
    parts = split_parts(plan_segments(slug, text))
    series_id = f"grimm-{slug}"
    source_url = "https://de.wikisource.org/wiki/" + urllib.parse.quote(meta["wikisource"].replace(" ", "_"))
    polly = boto3.client("polly", region_name=REGION)

    def one(item):
        p, part = item
        cid = f"{series_id}-{p:02d}"
        segments = narrate(polly, cid, part)
        return {
            "meta": {
                "pk": f"CONTENT#{cid}", "sk": "META", "id": cid,
                "title": f"{meta['title']} · Teil {p}/{len(parts)}",
                "englishTitle": f"{meta['englishTitle']} (Brothers Grimm, {YEAR}) · Part {p}/{len(parts)}",
                "topic": "fairytales", "difficulty": meta["difficulty"], "voiceId": VOICE,
                "mediaType": "audio-with-image", "mediaUrl": "", "coverImageUrl": "",
                "license": "public-domain", "monetizable": True,
                "sourceAttribution": f"{SPEAKER}, Kinder- und Hausmärchen ({YEAR}), public domain; "
                                     f"{source_url}; modern spelling",
                "totalSegments": len(segments), "maxScore": sum(len(s["germanText"]) for s in segments),
                "durationSec": round(sum(s["endTime"] for s in segments) / 1000),
                "createdAt": f"{meta['createdAt']}{p:02d}.000Z",
                "series": {"id": series_id, "title": meta["title"], "speaker": SPEAKER,
                           "date": YEAR, "part": p, "parts": len(parts)},
            },
            "segments": segments,
        }

    with ThreadPoolExecutor(4) as pool:
        lessons = list(pool.map(one, enumerate(parts, start=1)))
    (TALES / slug / "lessons.json").write_text(json.dumps(lessons, indent=1, ensure_ascii=False) + "\n")
    print(f"  {slug}: {sum(len(p) for p in parts)} segments in {len(parts)} parts "
          f"({', '.join(str(len(p)) for p in parts)})")
    return lessons


def write_prompts(slug):
    meta = tale_meta(slug)
    lessons = json.loads((TALES / slug / "lessons.json").read_text())
    cfg = json.loads(PROMPTS.read_text())
    rt = boto3.client("bedrock-runtime", region_name=REGION)
    cast = f"Storybook watercolour illustration of the Grimm fairy tale {meta['englishTitle']}: {meta['cast']}"

    def plan(lesson):
        cid, segs = lesson["meta"]["id"], lesson["segments"]
        series = lesson["meta"]["series"]
        prompt = SCENES_PROMPT.format(cast=cast, n=len(segs), title=meta["title"], part=series["part"],
                                      parts=series["parts"],
                                      sentences="\n".join(f"{i + 1}. {s['englishTranslation']}"
                                                          for i, s in enumerate(segs)))
        for attempt in range(4):
            scenes = GEN.claude(rt, prompt, 3000).get("scenes", [])
            if len(scenes) == len(segs):
                return cid, scenes
        raise RuntimeError(f"{cid}: scene count mismatch")

    todo = [l for l in lessons if "scenes" not in cfg["items"].get(l["meta"]["id"], {})]
    with ThreadPoolExecutor(6) as pool:
        planned = dict(pool.map(plan, todo))
    for lesson in lessons:
        cid = lesson["meta"]["id"]
        item = cfg["items"].setdefault(cid, {})
        item["image"] = f"Storybook watercolour illustration of the Grimm fairy tale: {meta['cover']}"
        if cid in planned:
            item["scenes"] = {"cast": cast, "scenes": planned[cid]}
    PROMPTS.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")
    print(f"  {slug}: prompts for {len(lessons)} parts ({len(planned)} scene plans new)")


def share_cover(slug):
    """One cover per tale: copy the first part's cover to every other part."""
    lessons = json.loads((TALES / slug / "lessons.json").read_text())
    first = MEDIA / "covers" / f"{lessons[0]['meta']['id']}.jpg"
    if not first.exists():
        return
    for lesson in lessons[1:]:
        out = MEDIA / "covers" / f"{lesson['meta']['id']}.jpg"
        if not out.exists():
            shutil.copyfile(first, out)


OLD_WORDS = {
    "dirne": ("girl (old word)", "Dirne is an old word for 'girl'; today it means 'prostitute'"),
    "weib": ("woman, wife (old word)", "Weib is an old word for 'woman, wife'; today it sounds rude"),
    "weibes": ("woman, wife (old word)", "Weib is an old word for 'woman, wife'; today it sounds rude"),
    "knabe": ("boy (old word)", "Knabe is an old word for 'boy' (today: Junge)"),
    "knaben": ("boy (old word)", "Knabe is an old word for 'boy' (today: Junge)"),
    "magd": ("maid, servant girl (old word)", "Magd is an old word for a servant girl on a farm or in a house"),
    "jungfer": ("young unmarried woman (old word)", "Jungfer is an old word for a young unmarried woman"),
    "jungfrau": ("maiden (old word)", "Jungfrau here means 'maiden, young woman'; today it usually means 'virgin'"),
    "jungfrauen": ("maidens (old word)", "Jungfrau here means 'maiden, young woman'; today it usually means 'virgin'"),
    "geselle": ("fellow, companion (old word)", "Geselle here means 'fellow, companion'; today it means 'journeyman'"),
    "gesellen": ("fellows, companions (old word)", "Geselle here means 'fellow, companion'; today it means 'journeyman'"),
    "wams": ("doublet, jacket (old word)", None),
    "geschwind": ("quickly (old word)", None),
}


def mark_old_words(lessons):
    """Gloss 1857 words whose meaning changed, and add a note to the segment's translation."""
    for lesson in lessons:
        for seg in lesson["segments"]:
            for word in seg["words"]:
                hit = OLD_WORDS.get(SPEECH.normalize(word["german"]))
                if not hit:
                    continue
                word["english"] = hit[0]
                if hit[1] and hit[1] not in seg["englishTranslation"]:
                    seg["englishTranslation"] = f"{seg['englishTranslation']} ({hit[1]}.)"
    return lessons


def write_ddb(lessons):
    table = boto3.resource("dynamodb", region_name=REGION).Table(TABLE)
    with table.batch_writer(overwrite_by_pkeys=["pk", "sk"]) as batch:
        for lesson in lessons:
            meta, segments = GEN.with_media_links(lesson)
            batch.put_item(Item=json.loads(json.dumps(meta), parse_float=Decimal))
            for seg in segments:
                batch.put_item(Item=json.loads(json.dumps(seg), parse_float=Decimal))
    for lesson in lessons:
        pk = lesson["meta"]["pk"]
        rows = table.query(KeyConditionExpression=boto3.dynamodb.conditions.Key("pk").eq(pk))["Items"]
        for row in rows:
            if row["sk"].startswith("SEG#") and int(row["sk"][4:]) >= len(lesson["segments"]):
                table.delete_item(Key={"pk": pk, "sk": row["sk"]})
    print(f"  wrote {len(lessons)} lessons, {sum(len(l['segments']) for l in lessons)} segments")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug")
    ap.add_argument("--publish", action="store_true", help="only rewrite DynamoDB from lessons.json")
    ap.add_argument("--prompts", action="store_true", help="write cover and scene prompts")
    ap.add_argument("--build-only", action="store_true",
                    help="make text and audio but do not write DynamoDB (sync audio first)")
    ap.add_argument("--share-cover", action="store_true", help="copy part 1's cover to every part")
    args = ap.parse_args()
    if args.prompts:
        return write_prompts(args.slug)
    if args.share_cover:
        return share_cover(args.slug)
    path = TALES / args.slug / "lessons.json"
    lessons = json.loads(path.read_text()) if args.publish else build_lessons(args.slug)
    lessons = mark_old_words(lessons)
    path.write_text(json.dumps(lessons, indent=1, ensure_ascii=False) + "\n")
    if not args.build_only:
        write_ddb(lessons)


if __name__ == "__main__":
    sys.exit(main())
