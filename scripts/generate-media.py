#!/usr/bin/env python3
"""
Generate lesson cover images and short loop videos with Bedrock, keep them in
git, and publish them to the app.

  python3 scripts/generate-media.py            # generate missing files + publish
  python3 scripts/generate-media.py --all      # also write cover prompts for every lesson
  python3 scripts/generate-media.py --publish  # only upload existing files + set DDB

Prompts live in data/media-prompts.json. Outputs:
  data/s3-media/covers/<contentId>.jpg   (Stability SD3.5 Large, us-west-2)
  data/s3-media/video/<contentId>.mp4    (Luma Ray2 5s 540p loop, us-west-2, async)

Existing files are never regenerated, so re-runs cost nothing. After a migration
the restore uploads data/s3-media/ and this script's --publish sets the fields.
"""

import argparse
import base64
import json
import subprocess
import sys
import time
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent
PROMPTS = ROOT / "data" / "media-prompts.json"
MEDIA = ROOT / "data" / "s3-media"
APP_REGION = "us-east-1"
GEN_REGION = "us-west-2"
IMAGE_MODEL = "stability.sd3-5-large-v1:0"
VIDEO_MODEL = "luma.ray-v2:0"
CONTENT_TABLE = "GermanTrainer-Storage-Content"


def account_id():
    return boto3.client("sts").get_caller_identity()["Account"]


def generate_image(rt, content_id, prompt, style):
    out = MEDIA / "covers" / f"{content_id}.jpg"
    if out.exists():
        return out
    body = {"prompt": f"{prompt}. {style}", "aspect_ratio": "16:9", "output_format": "png"}
    resp = rt.invoke_model(modelId=IMAGE_MODEL, body=json.dumps(body))
    data = json.loads(resp["body"].read())
    if data.get("finish_reasons") and data["finish_reasons"][0]:
        raise RuntimeError(f"{content_id}: image filtered: {data['finish_reasons']}")
    png = out.with_suffix(".png")
    out.parent.mkdir(parents=True, exist_ok=True)
    png.write_bytes(base64.b64decode(data["images"][0]))
    subprocess.run(["convert", str(png), "-resize", "1280x", "-quality", "82", str(out)], check=True)
    png.unlink()
    print(f"  image  {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")
    return out


PROMPT_MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0"
PROMPT_INSTRUCTIONS = (
    "Write one English image prompt (25-45 words) for the cover illustration of a German "
    "speaking lesson. Show a concrete, friendly scene that matches the lesson, set in Germany "
    "or a German-speaking place where it fits. Name people, setting and objects. No text, "
    "letters, signs or logos in the picture. Reply with the prompt only.\n\n"
    "Lesson title: {title}\nEnglish title: {english}\nTopic: {topic}\nSentences:\n{sentences}"
)


def lesson_rows():
    """Live speaking lessons: contentId -> (META row, segment texts)."""
    table = boto3.resource("dynamodb", region_name=APP_REGION).Table(CONTENT_TABLE)
    rows, kwargs = [], {}
    while True:
        page = table.scan(**kwargs)
        rows += [r for r in page["Items"] if str(r["pk"]).startswith("CONTENT#")]
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    lessons = {}
    for r in rows:
        cid = r["pk"].split("#", 1)[1]
        meta, segs = lessons.setdefault(cid, [None, []])
        if r["sk"] == "META":
            lessons[cid][0] = r
        elif str(r["sk"]).startswith("SEG#"):
            segs.append((int(r["sk"][4:]), r.get("germanText") or r.get("text") or ""))
    return {c: (m, [t for _, t in sorted(s)]) for c, (m, s) in lessons.items() if m}


def write_prompt(text_rt, meta, sentences):
    msg = PROMPT_INSTRUCTIONS.format(
        title=meta.get("title", ""), english=meta.get("englishTitle") or "",
        topic=meta.get("topic", ""), sentences="\n".join(sentences[:4]))
    body = {"anthropic_version": "bedrock-2023-05-31", "max_tokens": 200,
            "messages": [{"role": "user", "content": msg}]}
    resp = text_rt.invoke_model(modelId=PROMPT_MODEL, body=json.dumps(body))
    return json.loads(resp["body"].read())["content"][0]["text"].strip().strip('"')


def fill_prompts(cfg):
    from concurrent.futures import ThreadPoolExecutor

    text_rt = boto3.client("bedrock-runtime", region_name=APP_REGION)
    todo = {c: v for c, v in lesson_rows().items() if c not in cfg["items"]}
    with ThreadPoolExecutor(8) as pool:
        prompts = dict(zip(todo, pool.map(lambda v: write_prompt(text_rt, *v), todo.values())))
    for cid in sorted(prompts):
        cfg["items"][cid] = {"image": prompts[cid]}
    PROMPTS.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")
    print(f"  prompts {len(prompts)} new, {len(cfg['items'])} total")


def generate_images(rt, items, style, workers=3):
    # SD3.5 Large allows 15 requests per minute: 3 workers, back off on throttling.
    from concurrent.futures import ThreadPoolExecutor

    def one(cid):
        for attempt in range(8):
            try:
                return generate_image(rt, cid, items[cid]["image"], style)
            except rt.exceptions.ThrottlingException:
                time.sleep(15 * (attempt + 1))
            except Exception as e:  # filtered prompt or transient error: report, continue
                print(f"  image  FAILED {cid}: {e}")
                return None
        print(f"  image  GAVE UP {cid} (throttled)")

    todo = [c for c in items if not (MEDIA / "covers" / f"{c}.jpg").exists()]
    print(f"  images to make: {len(todo)}")
    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, todo))


def ensure_bucket(s3, name):
    try:
        s3.head_bucket(Bucket=name)
    except s3.exceptions.ClientError:
        s3.create_bucket(Bucket=name, CreateBucketConfiguration={"LocationConstraint": GEN_REGION})
        s3.put_public_access_block(Bucket=name, PublicAccessBlockConfiguration={
            "BlockPublicAcls": True, "IgnorePublicAcls": True,
            "BlockPublicPolicy": True, "RestrictPublicBuckets": True})


def existing_jobs(rt):
    """Map contentId -> latest async job summary, so re-runs never pay twice."""
    jobs = {}
    for page in rt.get_paginator("list_async_invokes").paginate():
        for j in page["asyncInvokeSummaries"]:
            uri = j["outputDataConfig"]["s3OutputDataConfig"]["s3Uri"]
            if "/ray/" in uri and j["status"] in ("InProgress", "Completed"):
                jobs.setdefault(uri.split("/ray/", 1)[1].split("/", 1)[0], j)
    return jobs


def generate_videos(rt, s3w, bucket, items, style):
    # Luma Ray2 allows one concurrent request per account, so run one at a time.
    known = existing_jobs(rt)
    for cid, p in items.items():
        out = MEDIA / "video" / f"{cid}.mp4"
        if out.exists():
            continue
        if cid in known:
            arn = known[cid]["invocationArn"]
            print(f"  video  reusing job for {cid}")
        else:
            arn = rt.start_async_invoke(
                modelId=VIDEO_MODEL,
                modelInput={"prompt": f"{p['video']}. {style}", "aspect_ratio": "16:9",
                            "loop": True, "duration": "5s", "resolution": "540p"},
                outputDataConfig={"s3OutputDataConfig": {"s3Uri": f"s3://{bucket}/ray/{cid}/"}},
            )["invocationArn"]
            print(f"  video  started {cid}")
        st = rt.get_async_invoke(invocationArn=arn)
        while st["status"] == "InProgress":
            time.sleep(15)
            st = rt.get_async_invoke(invocationArn=arn)
        if st["status"] != "Completed":
            print(f"  video  FAILED {cid}: {st.get('failureMessage')}")
            continue
        prefix = st["outputDataConfig"]["s3OutputDataConfig"]["s3Uri"].split(f"{bucket}/", 1)[1]
        key = next(o["Key"] for o in s3w.list_objects_v2(Bucket=bucket, Prefix=prefix)["Contents"]
                   if o["Key"].endswith(".mp4"))
        out.parent.mkdir(parents=True, exist_ok=True)
        s3w.download_file(bucket, key, str(out))
        print(f"  video  {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")


def publish(items):
    acct = account_id()
    bucket = f"germantrainer-v2-media-{acct}"
    s3 = boto3.client("s3", region_name=APP_REGION)
    table = boto3.resource("dynamodb", region_name=APP_REGION).Table(CONTENT_TABLE)
    for cid in items:
        fields = {}
        for kind, attr, ctype in (("covers", "coverImageUrl", "image/jpeg"), ("video", "videoUrl", "video/mp4")):
            ext = "jpg" if kind == "covers" else "mp4"
            f = MEDIA / kind / f"{cid}.{ext}"
            if f.exists():
                key = f"{kind}/{cid}.{ext}"
                s3.upload_file(str(f), bucket, key, ExtraArgs={"ContentType": ctype})
                fields[attr] = key
        if fields:
            expr = "SET " + ", ".join(f"{k} = :{k}" for k in fields)
            table.update_item(Key={"pk": f"CONTENT#{cid}", "sk": "META"}, UpdateExpression=expr,
                              ExpressionAttributeValues={f":{k}": v for k, v in fields.items()},
                              ConditionExpression="attribute_exists(pk)")
            print(f"  publish {cid}: {', '.join(fields)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--publish", action="store_true", help="skip generation")
    ap.add_argument("--no-video", action="store_true")
    ap.add_argument("--all", action="store_true",
                    help="write missing cover prompts (Claude) for every live lesson first")
    args = ap.parse_args()
    cfg = json.loads(PROMPTS.read_text())
    if args.all and not args.publish:
        print("Prompts:")
        fill_prompts(cfg)
    items = cfg["items"]
    if not args.publish:
        rt = boto3.client("bedrock-runtime", region_name=GEN_REGION)
        print("Images:")
        generate_images(rt, items, cfg["style"])
        videos = {c: p for c, p in items.items() if "video" in p}
        if videos and not args.no_video:
            print("Videos:")
            s3w = boto3.client("s3", region_name=GEN_REGION)
            bucket = f"germantrainer-genmedia-{account_id()}-usw2"
            ensure_bucket(s3w, bucket)
            generate_videos(rt, s3w, bucket, videos, cfg["videoStyle"])
    print("Publish:")
    publish(items)


if __name__ == "__main__":
    sys.exit(main())
