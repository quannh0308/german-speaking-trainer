#!/usr/bin/env python3
"""
Remap userId (Cognito sub) in DynamoDB after account rotation.
Reads old subs from data/cognito/users.json, gets new subs from live pool.

Run: AWS_DEFAULT_REGION=us-east-1 python3 scripts/remap-user-ids.py
"""

import boto3
import json
from pathlib import Path

REGION = "us-east-1"
DATA_DIR = Path(__file__).parent.parent / "data"
TABLES_WITH_USERID = [
    "GermanTrainer-Storage-Scores",
    "GermanTrainer-Storage-Drills",
]


def get_pool_id():
    client = boto3.client("cognito-idp", region_name=REGION)
    pools = client.list_user_pools(MaxResults=10)["UserPools"]
    for p in pools:
        if p["Name"].startswith("GermanTrainer"):
            return p["Id"]
    raise RuntimeError("GermanTrainer user pool not found")


def get_new_subs(pool_id):
    client = boto3.client("cognito-idp", region_name=REGION)
    users = client.list_users(UserPoolId=pool_id)["Users"]
    return {
        u["Username"]: next(a["Value"] for a in u["Attributes"] if a["Name"] == "sub")
        for u in users
    }


def get_old_subs():
    users_file = DATA_DIR / "cognito" / "users.json"
    if not users_file.exists():
        raise RuntimeError(f"No backup at {users_file} — run sync-data-local.py first")
    data = json.loads(users_file.read_text())
    return {
        u["Username"]: next(a["Value"] for a in u["Attributes"] if a["Name"] == "sub")
        for u in data["Users"]
    }


def remap_table(table_name, sub_map):
    ddb = boto3.resource("dynamodb", region_name=REGION)
    table = ddb.Table(table_name)
    resp = table.scan()
    items = resp["Items"]
    while resp.get("LastEvaluatedKey"):
        resp = table.scan(ExclusiveStartKey=resp["LastEvaluatedKey"])
        items.extend(resp["Items"])

    updated = 0
    for item in items:
        old_uid = item.get("userId", "")
        if old_uid in sub_map:
            table.update_item(
                Key={"pk": item["pk"], "sk": item["sk"]},
                UpdateExpression="SET userId = :new",
                ExpressionAttributeValues={":new": sub_map[old_uid]},
            )
            updated += 1
    return updated, len(items)


def main():
    print("=== Remap User IDs (old Cognito sub → new) ===\n")

    old_subs = get_old_subs()
    pool_id = get_pool_id()
    new_subs = get_new_subs(pool_id)

    # Build old_sub -> new_sub mapping
    sub_map = {}
    for username, old_sub in old_subs.items():
        new_sub = new_subs.get(username)
        if new_sub and new_sub != old_sub:
            sub_map[old_sub] = new_sub
            print(f"  {username}: {old_sub[:8]}... → {new_sub[:8]}...")
        elif new_sub == old_sub:
            print(f"  {username}: unchanged (same sub)")
        else:
            print(f"  ⚠️  {username}: not found in new pool!")

    if not sub_map:
        print("\n✅ No remapping needed (subs unchanged or users missing)")
        return

    print(f"\nRemapping {len(sub_map)} users across {len(TABLES_WITH_USERID)} tables...\n")

    for table_name in TABLES_WITH_USERID:
        updated, total = remap_table(table_name, sub_map)
        print(f"  ✅ {table_name}: {updated}/{total} items remapped")

    print("\n✅ Done! Users should see their scores after login.")


if __name__ == "__main__":
    main()
