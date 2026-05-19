#!/usr/bin/env python3
"""
Restore local data to a new AWS account after redeployment.
Run: python3 scripts/restore-data.py

Prerequisites: CDK stacks deployed, ada credentials active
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


def restore_dynamodb():
    """Upload JSON data back to DynamoDB tables."""
    dynamodb = boto3.resource("dynamodb", region_name=REGION)
    db_dir = DATA_DIR / "dynamodb"

    for table_name in TABLES:
        json_file = db_dir / f"{table_name}.json"
        if not json_file.exists():
            print(f"⏭️  Skipping {table_name} (no local data)")
            continue

        print(f"📤 Restoring {table_name}...")
        table = dynamodb.Table(table_name)

        with open(json_file) as f:
            items = json.load(f, parse_float=Decimal)

        with table.batch_writer() as batch:
            for item in items:
                batch.put_item(Item=item)

        print(f"   ✅ {len(items)} items restored")


def restore_s3():
    """Upload local files back to S3 buckets."""
    s3 = boto3.client("s3", region_name=REGION)

    for bucket_name in BUCKETS:
        bucket_dir = DATA_DIR / "s3" / bucket_name
        if not bucket_dir.exists():
            print(f"⏭️  Skipping {bucket_name} (no local data)")
            continue

        print(f"📤 Restoring s3://{bucket_name}/...")
        count = 0

        for local_path in bucket_dir.rglob("*"):
            if local_path.is_file():
                key = str(local_path.relative_to(bucket_dir))
                content_type = "audio/mpeg" if key.endswith(".mp3") else "application/octet-stream"
                s3.upload_file(str(local_path), bucket_name, key, ExtraArgs={"ContentType": content_type})
                count += 1

        print(f"   ✅ {count} files restored")


def main():
    print("=" * 60)
    print("German Trainer — Data Restore (Local → Remote)")
    print("=" * 60)
    print(f"Source directory: {DATA_DIR}")
    print()

    restore_dynamodb()
    print()
    restore_s3()

    print()
    print("✅ All data restored to new account!")
    print("=" * 60)


if __name__ == "__main__":
    main()
