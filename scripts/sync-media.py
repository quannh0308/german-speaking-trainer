#!/usr/bin/env python3
"""
Upload every file under data/s3-media/ that the media bucket does not have yet.

  AWS_PROFILE=<profile> python3 scripts/sync-media.py           # upload missing files
  AWS_PROFILE=<profile> python3 scripts/sync-media.py --dry-run # only count them

Keys mirror the folder layout (content/, covers/, video/, scenes/). Files already
in the bucket are skipped, so re-runs are cheap.
"""

import argparse
import mimetypes
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent / "data" / "s3-media"
REGION = "us-east-1"


def list_keys(s3, bucket):
    keys = set()
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        keys.update(o["Key"] for o in page.get("Contents", []))
    return keys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    acct = boto3.client("sts").get_caller_identity()["Account"]
    bucket = f"germantrainer-v2-media-{acct}"
    s3 = boto3.client("s3", region_name=REGION)
    have = list_keys(s3, bucket)
    todo = [f for f in ROOT.rglob("*") if f.is_file() and str(f.relative_to(ROOT)) not in have]
    print(f"s3://{bucket}/: {len(have)} objects, {len(todo)} to upload")
    if args.dry_run:
        return

    def upload(f):
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        s3.upload_file(str(f), bucket, str(f.relative_to(ROOT)), ExtraArgs={"ContentType": ctype})

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(upload, todo))
    print(f"uploaded {len(todo)}")


if __name__ == "__main__":
    sys.exit(main())
