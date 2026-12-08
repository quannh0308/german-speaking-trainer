#!/usr/bin/env python3
"""
Lossless export of ALL German Trainer data from the CURRENT AWS account.

Uses the LOW-LEVEL DynamoDB client so items are captured in native
DynamoDB-JSON (AttributeValue) form — byte-for-byte exact, no Decimal/float
round-trip loss. Pairs with migrate-restore.py.

Output layout (default: <repo>/migration-export/):
  dynamodb/<Table>.json        raw [{ "pk": {"S": ...}, ... }, ...]
  s3/<bucket-prefix>/<key>     binary objects (prefix without account suffix)
  cognito/users.json           live pool users (full attributes)
  manifest.json                counts, hashes, account, pool, subs, timestamp

Run (old account creds active):
  python3 scripts/migrate-export.py
"""

import boto3
import json
import hashlib
from pathlib import Path

REGION = "us-east-1"
OUT = Path(__file__).parent.parent / "migration-export"

TABLES = [
    "GermanTrainer-Storage-Content",
    "GermanTrainer-Storage-Scores",
    "GermanTrainer-Storage-Exercises",
    "GermanTrainer-Storage-Translations",
    "GermanTrainer-Storage-Drills",
]

# The media bucket is not exported: its source of truth is data/s3-media/ in
# Git LFS (audio, covers, videos, scenes). migrate-restore.py uploads it.
BUCKET_PREFIXES = [
    "germantrainer-v2-recordings",
    "germantrainer-v2-audio-cache",
    "germantrainer-v2-sync",
]


def account_id():
    return boto3.client("sts", region_name=REGION).get_caller_identity()["Account"]


def export_dynamodb(manifest):
    ddb = boto3.client("dynamodb", region_name=REGION)
    d = OUT / "dynamodb"
    d.mkdir(parents=True, exist_ok=True)
    manifest["tables"] = {}
    for t in TABLES:
        items, start = [], None
        while True:
            kw = {"TableName": t, "ConsistentRead": True}
            if start:
                kw["ExclusiveStartKey"] = start
            r = ddb.scan(**kw)
            items.extend(r.get("Items", []))
            start = r.get("LastEvaluatedKey")
            if not start:
                break
        # deterministic ordering for stable hashes
        blob = json.dumps(items, sort_keys=True, ensure_ascii=False, indent=2)
        (d / f"{t}.json").write_text(blob)
        manifest["tables"][t] = {
            "count": len(items),
            "sha256": hashlib.sha256(blob.encode()).hexdigest(),
        }
        print(f"  DynamoDB {t}: {len(items)} items")


def export_s3(manifest):
    s3 = boto3.client("s3", region_name=REGION)
    acct = manifest["sourceAccount"]
    manifest["buckets"] = {}
    for prefix in BUCKET_PREFIXES:
        bucket = f"{prefix}-{acct}"
        local = OUT / "s3" / prefix
        count, total = 0, 0
        try:
            pages = s3.get_paginator("list_objects_v2").paginate(Bucket=bucket)
            for page in pages:
                for obj in page.get("Contents", []):
                    key = obj["Key"]
                    dst = local / key
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    s3.download_file(bucket, key, str(dst))
                    count += 1
                    total += obj["Size"]
        except s3.exceptions.NoSuchBucket:
            print(f"  S3 {bucket}: (missing)")
            manifest["buckets"][bucket] = {"objects": 0, "bytes": 0, "missing": True}
            continue
        manifest["buckets"][bucket] = {"objects": count, "bytes": total}
        print(f"  S3 {bucket}: {count} objects, {total} bytes")


def export_cognito(manifest):
    c = boto3.client("cognito-idp", region_name=REGION)
    pools = c.list_user_pools(MaxResults=20)["UserPools"]
    pool = next((p for p in pools if p["Name"].startswith("GermanTrainer")), None)
    if not pool:
        print("  Cognito: NO POOL FOUND")
        manifest["cognito"] = {"poolId": None, "users": []}
        return
    users = []
    kw = {"UserPoolId": pool["Id"]}
    while True:
        r = c.list_users(**kw)
        users.extend(r["Users"])
        if "PaginationToken" in r:
            kw["PaginationToken"] = r["PaginationToken"]
        else:
            break
    d = OUT / "cognito"
    d.mkdir(parents=True, exist_ok=True)
    (d / "users.json").write_text(json.dumps({"Users": users}, indent=2, default=str))
    summary = []
    for u in users:
        sub = next((a["Value"] for a in u["Attributes"] if a["Name"] == "sub"), None)
        summary.append({"username": u["Username"], "sub": sub})
    manifest["cognito"] = {"poolId": pool["Id"], "poolName": pool["Name"], "users": summary}
    print(f"  Cognito {pool['Id']}: {len(users)} users")
    for s in summary:
        print(f"    {s['username']}: {s['sub']}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"sourceAccount": account_id(), "region": REGION}
    print(f"=== Lossless export from account {manifest['sourceAccount']} ===")
    export_dynamodb(manifest)
    export_cognito(manifest)
    export_s3(manifest)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"\nManifest -> {OUT / 'manifest.json'}")
    print("Export complete.")


if __name__ == "__main__":
    main()
