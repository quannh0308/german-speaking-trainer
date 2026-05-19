#!/usr/bin/env python3
"""
Download all remote AWS data locally for backup before account expiry.
Run: python3 scripts/sync-data-local.py

Requires: boto3, ada credentials active
"""

import boto3
import json
import os
from pathlib import Path
from decimal import Decimal

REGION = "us-east-1"
DATA_DIR = Path(__file__).parent.parent / "data"

TABLES = [
    "GermanTrainer-Storage-Content",
    "GermanTrainer-Storage-Scores",
    "GermanTrainer-Storage-Exercises",
    "GermanTrainer-Storage-Translations",
    "GermanTrainer-Storage-Drills",
]

BUCKETS = [
    "germantrainer-storage-media",
    "germantrainer-storage-recordings",
    "germantrainer-storage-audio-cache",
]


class DecimalEncoder(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, Decimal):
            return float(o)
        return super().default(o)


def sync_dynamodb():
    """Download all DynamoDB tables as JSON files."""
    dynamodb = boto3.resource("dynamodb", region_name=REGION)
    db_dir = DATA_DIR / "dynamodb"
    db_dir.mkdir(parents=True, exist_ok=True)

    for table_name in TABLES:
        print(f"📥 Scanning {table_name}...")
        table = dynamodb.Table(table_name)
        items = []
        scan_kwargs = {}

        while True:
            response = table.scan(**scan_kwargs)
            items.extend(response.get("Items", []))
            if "LastEvaluatedKey" not in response:
                break
            scan_kwargs["ExclusiveStartKey"] = response["LastEvaluatedKey"]

        out_file = db_dir / f"{table_name}.json"
        with open(out_file, "w") as f:
            json.dump(items, f, cls=DecimalEncoder, indent=2, ensure_ascii=False)
        print(f"   ✅ {len(items)} items → {out_file}")


def sync_s3():
    """Download all S3 bucket contents."""
    s3 = boto3.client("s3", region_name=REGION)

    for bucket_name in BUCKETS:
        bucket_dir = DATA_DIR / "s3" / bucket_name
        bucket_dir.mkdir(parents=True, exist_ok=True)

        print(f"📥 Syncing s3://{bucket_name}/...")
        paginator = s3.get_paginator("list_objects_v2")
        count = 0

        for page in paginator.paginate(Bucket=bucket_name):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                local_path = bucket_dir / key
                local_path.parent.mkdir(parents=True, exist_ok=True)

                # Skip if already downloaded and same size
                if local_path.exists() and local_path.stat().st_size == obj["Size"]:
                    count += 1
                    continue

                s3.download_file(bucket_name, key, str(local_path))
                count += 1

        print(f"   ✅ {count} files → {bucket_dir}")


def main():
    print("=" * 60)
    print("German Trainer — Data Sync (Remote → Local)")
    print("=" * 60)
    print(f"Output directory: {DATA_DIR}")
    print()

    sync_dynamodb()
    print()
    sync_s3()

    print()
    print("=" * 60)
    print("✅ All data synced locally!")
    print(f"   Location: {DATA_DIR}")
    print()
    print("To restore to a new account, run: scripts/restore-data.py")
    print("=" * 60)


if __name__ == "__main__":
    main()
