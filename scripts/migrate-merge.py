"""Merge progress made on the OLD account after a migration into the NEW account.

Reads migration-export/ (a fresh export of the old account) and, for the user tables
(Scores, Translations, Drills), writes into the new account:
  - rows the new account does not have;
  - rows both have, when the old copy is newer (updatedAt / createdAt / data.lastActiveDate).
Rows the new account changed more recently are kept. Then uploads old recordings and
audio-cache objects the new buckets lack.

Usage: AWS_PROFILE=<new> python3 scripts/migrate-merge.py [--dry-run]
"""

import argparse
import json
from pathlib import Path

import boto3
from boto3.dynamodb.types import TypeDeserializer

ROOT = Path(__file__).parent.parent
EXPORT = ROOT / "migration-export"
REGION = "us-east-1"
TABLES = ["GermanTrainer-Storage-Scores", "GermanTrainer-Storage-Translations", "GermanTrainer-Storage-Drills"]
BUCKETS = ["germantrainer-v2-recordings", "germantrainer-v2-audio-cache"]

deser = TypeDeserializer()


def stamp(item: dict) -> str:
    plain = {k: deser.deserialize(v) for k, v in item.items()}
    data = plain.get("data") if isinstance(plain.get("data"), dict) else {}
    return str(plain.get("updatedAt") or data.get("updatedAt") or data.get("lastActiveDate")
               or plain.get("createdAt") or "")


def key_of(item: dict, key_names: list) -> dict:
    return {k: item[k] for k in key_names}


def merge_table(ddb, table: str, dry: bool) -> None:
    raw = json.loads((EXPORT / "dynamodb" / f"{table}.json").read_text())
    items = raw if isinstance(raw, list) else raw.get("Items", raw)
    key_names = [k["AttributeName"] for k in ddb.describe_table(TableName=table)["Table"]["KeySchema"]]
    added = updated = kept = same = 0
    for item in items:
        live = ddb.get_item(TableName=table, Key=key_of(item, key_names)).get("Item")
        if live == item:
            same += 1
            continue
        if live is not None and stamp(live) >= stamp(item):
            kept += 1
            continue
        if not dry:
            ddb.put_item(TableName=table, Item=item)
        if live is None:
            added += 1
        else:
            updated += 1
    print(f"  {table}: added {added}, updated {updated}, kept newer {kept}, identical {same}")


def merge_bucket(s3, prefix: str, account: str, dry: bool) -> None:
    bucket = f"{prefix}-{account}"
    have = set()
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        have.update(o["Key"] for o in page.get("Contents", []))
    local_root = EXPORT / "s3" / prefix
    uploaded = 0
    for path in sorted(p for p in local_root.rglob("*") if p.is_file()):
        key = str(path.relative_to(local_root))
        if key not in have:
            if not dry:
                s3.upload_file(str(path), bucket, key)
            uploaded += 1
    print(f"  s3://{bucket}/: {uploaded} uploaded")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    account = boto3.client("sts", region_name=REGION).get_caller_identity()["Account"]
    source = json.loads((EXPORT / "manifest.json").read_text()).get("sourceAccount")
    if account == source:
        raise SystemExit(f"target account {account} is the export's source account; refusing")
    print(f"Merging export of {source} into {account}{' (dry run)' if args.dry_run else ''}")
    ddb = boto3.client("dynamodb", region_name=REGION)
    for table in TABLES:
        merge_table(ddb, table, args.dry_run)
    s3 = boto3.client("s3", region_name=REGION)
    for prefix in BUCKETS:
        merge_bucket(s3, prefix, account, args.dry_run)


if __name__ == "__main__":
    main()
