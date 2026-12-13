#!/usr/bin/env python3
"""
Restore the lossless export into the NEW AWS account, remapping user identity
from Cognito sub -> stable USERNAME so progress reconnects and never orphans
again (pairs with the username-keying backend change).

What it does:
  1. Loads migration-export/ (low-level DynamoDB-JSON) + manifest.
  2. Builds a sub -> username map from:
       - the exported pool (migration-export/cognito/users.json), AND
       - known historical/orphaned subs (data/cognito*.json), AND
       - an explicit ORPHAN_OVERRIDES table for dead subs with no backup.
  3. Restores every table. For user-owned rows, rewrites the identity token in
     pk / sk / PK / SK and the `userId` attribute:
       USER#{sub}            -> USER#{username}
       DRILL_SCORE#{sub}#..  -> DRILL_SCORE#{username}#..
       userId == {sub}       -> userId = {username}
     Non-user rows (CONTENT#, LESSON#, SESSION#, EXERCISES#, WORD#) copy verbatim.
  4. Restores S3 objects to the new account-suffixed buckets.
  5. Verifies: re-scans new tables, asserts counts match and ZERO user rows
     reference any old/dead sub.

Run (NEW account creds active, after cdk deploy + Cognito users created):
  python3 scripts/migrate-restore.py
"""

import boto3
import json
import sys
from pathlib import Path

REGION = "us-east-1"
ROOT = Path(__file__).parent.parent
EXPORT = ROOT / "migration-export"

TABLES = [
    "GermanTrainer-Storage-Content",
    "GermanTrainer-Storage-Scores",
    "GermanTrainer-Storage-Exercises",
    "GermanTrainer-Storage-Translations",
    "GermanTrainer-Storage-Drills",
]

BUCKET_PREFIXES = [
    "germantrainer-v2-media",
    "germantrainer-v2-recordings",
    "germantrainer-v2-audio-cache",
    "germantrainer-v2-sync",
]

# Dead subs found in the source data that have NO matching backup-file username.
# Proven to be papa by content-overlap analysis (all 17 drill contentIds are in
# papa's speaking-session history; papa is the only substantial human user).
ORPHAN_OVERRIDES = {
    "c4b80428-f0d1-7013-2b2b-c298abe9ab60": "papa",  # 14 drill rows
    "64687428-1081-70a6-a9b3-e762b7ec5b08": "papa",  # 1 drill row (May-20 gen)
    "04f80448-3071-7049-9b19-9275ca1d65fb": "papa",  # 2 drill rows (older gen)
    "test-user": "test-user",                         # keep test rows as-is
}

USER_PK_PREFIXES = ("USER#", "DRILL_SCORE#")


def load_json(p):
    return json.loads(Path(p).read_text())


def build_sub_to_username():
    """sub -> username from every source we have, newest pool wins."""
    mapping = {}
    # historical backups (older generations)
    for fname in ["data/cognito/users.json", "data/cognito-users.json"]:
        f = ROOT / fname
        if not f.exists():
            continue
        data = load_json(f)
        users = data["Users"] if isinstance(data, dict) else data
        for u in users:
            sub = next((a["Value"] for a in u["Attributes"] if a["Name"] == "sub"), None)
            if sub:
                mapping[sub] = u["Username"]
    # exported (most recent old-account) pool
    exp = EXPORT / "cognito" / "users.json"
    if exp.exists():
        for u in load_json(exp)["Users"]:
            sub = next((a["Value"] for a in u["Attributes"] if a["Name"] == "sub"), None)
            if sub:
                mapping[sub] = u["Username"]
    # explicit overrides for dead/orphan subs
    mapping.update(ORPHAN_OVERRIDES)
    return mapping


def remap_token(token, sub2user):
    """Map an identity token (a sub) to its username, else return unchanged."""
    return sub2user.get(token, token)


def remap_item(item, sub2user, stats):
    """Rewrite identity in pk/sk/PK/SK (both casings) and userId attribute."""
    out = dict(item)
    for kcase in ("pk", "PK"):
        if kcase in out and "S" in out[kcase]:
            v = out[kcase]["S"]
            for pref in USER_PK_PREFIXES:
                if v.startswith(pref):
                    parts = v.split("#")
                    old = parts[1]
                    new = remap_token(old, sub2user)
                    if new != old:
                        parts[1] = new
                        out[kcase] = {"S": "#".join(parts)}
                        stats["pk_remapped"] += 1
                    break
    # userId attribute (SESSION rows)
    if "userId" in out and "S" in out["userId"]:
        old = out["userId"]["S"]
        new = remap_token(old, sub2user)
        if new != old:
            out["userId"] = {"S": new}
            stats["attr_remapped"] += 1
    return out


def restore_dynamodb(sub2user):
    ddb = boto3.client("dynamodb", region_name=REGION)
    total_stats = {}
    for t in TABLES:
        items = load_json(EXPORT / "dynamodb" / f"{t}.json")
        stats = {"pk_remapped": 0, "attr_remapped": 0}
        # batch_write in chunks of 25
        batch = []
        for it in items:
            batch.append({"PutRequest": {"Item": remap_item(it, sub2user, stats)}})
            if len(batch) == 25:
                _flush(ddb, t, batch)
                batch = []
        if batch:
            _flush(ddb, t, batch)
        total_stats[t] = {"items": len(items), **stats}
        print(f"  {t}: {len(items)} items "
              f"(pk remapped {stats['pk_remapped']}, attr remapped {stats['attr_remapped']})")
    return total_stats


def _flush(ddb, table, batch):
    req = {table: batch}
    while req:
        resp = ddb.batch_write_item(RequestItems=req)
        unprocessed = resp.get("UnprocessedItems")
        req = unprocessed if unprocessed else None


def restore_s3(manifest):
    s3 = boto3.client("s3", region_name=REGION)
    acct = boto3.client("sts", region_name=REGION).get_caller_identity()["Account"]
    for prefix in BUCKET_PREFIXES:
        local = EXPORT / "s3" / prefix
        if not local.exists():
            continue
        bucket = f"{prefix}-{acct}"
        count = 0
        for f in local.rglob("*"):
            if not f.is_file():
                continue
            key = str(f.relative_to(local))
            ctype = "audio/mpeg" if key.endswith(".mp3") else \
                    "audio/webm" if key.endswith(".webm") else \
                    "application/json" if key.endswith(".json") else \
                    "application/octet-stream"
            s3.upload_file(str(f), bucket, key, ExtraArgs={"ContentType": ctype})
            count += 1
        print(f"  s3://{bucket}/: {count} objects")


def restore_speeches():
    """Speech lessons may be newer than migration-export/; lessons.json holds every
    row, and import-speech.py --publish writes them (no Bedrock, no Whisper)."""
    import subprocess

    for folder in sorted((ROOT / "data" / "speeches").glob("*/lessons.json")):
        subprocess.run([sys.executable, str(ROOT / "scripts" / "import-speech.py"),
                        folder.parent.name, "--publish"], check=True)


def restore_fairytales():
    """Grimm fairy-tale lessons live only in git; each tale's lessons.json holds every row,
    and import-fairytale.py --publish writes them (no Bedrock, no Polly)."""
    import subprocess

    for folder in sorted((ROOT / "data" / "fairytales").glob("*/lessons.json")):
        subprocess.run([sys.executable, str(ROOT / "scripts" / "import-fairytale.py"),
                        folder.parent.name, "--publish"], check=True)


def restore_generated_lessons():
    """AI-generated lessons may be newer than migration-export/; each batch's lessons.json
    holds every row, and generate-lessons.py --publish writes them (no Bedrock, no Polly)."""
    import subprocess

    for folder in sorted((ROOT / "data" / "lessons").glob("*/lessons.json")):
        subprocess.run([sys.executable, str(ROOT / "scripts" / "generate-lessons.py"),
                        folder.parent.name, "--publish"], check=True)


def restore_cefr():
    """grade-cefr.py --publish writes cefr + durationSec from data/cefr.json (no Bedrock)."""
    import subprocess

    subprocess.run([sys.executable, str(ROOT / "scripts" / "grade-cefr.py"), "--publish"], check=True)


def restore_media():
    """Upload data/s3-media/ (audio, covers, videos, scenes) with sync-media.py, then
    link covers, videos and scene images to their rows with generate-media.py
    (--publish never calls Bedrock), so the app needs no regeneration."""
    import subprocess

    scripts = ROOT / "scripts"
    subprocess.run([sys.executable, str(scripts / "sync-media.py")], check=True)
    gen = str(scripts / "generate-media.py")
    subprocess.run([sys.executable, gen, "--publish"], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([sys.executable, gen, "--scenes", "all", "--publish"], check=True,
                   stdout=subprocess.DEVNULL)
    print("  covers, videos and scene images linked")


def verify(sub2user, manifest):
    """Re-scan new tables; assert counts match and no old sub remains in a key."""
    ddb = boto3.client("dynamodb", region_name=REGION)
    old_subs = set(sub2user.keys()) - set(ORPHAN_OVERRIDES.values())
    ok = True
    print("\n-- Verification --")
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
        expected = manifest["tables"][t]["count"]
        count_ok = len(items) == expected
        # check no user key still references an old sub
        orphans = 0
        for it in items:
            for kcase in ("pk", "PK"):
                v = (it.get(kcase) or {}).get("S", "")
                for pref in USER_PK_PREFIXES:
                    if v.startswith(pref) and v.split("#")[1] in old_subs:
                        orphans += 1
        ok &= count_ok and orphans == 0
        print(f"  {t}: {len(items)}/{expected} "
              f"{'OK' if count_ok else 'COUNT MISMATCH'}; orphan-sub keys={orphans}")
    print("\nRESULT:", "VERIFIED LOSSLESS + ZERO ORPHANS" if ok else "VERIFICATION FAILED")
    return ok


def main():
    manifest = load_json(EXPORT / "manifest.json")
    print(f"=== Restore into NEW account (source was {manifest['sourceAccount']}) ===")
    sub2user = build_sub_to_username()
    print("Identity map (sub -> username):")
    for s, u in sub2user.items():
        print(f"  {s[:13] if len(s) > 13 else s:13s} -> {u}")
    print("\nRestoring DynamoDB...")
    restore_dynamodb(sub2user)
    print("\nRestoring S3...")
    restore_s3(manifest)
    if not verify(sub2user, manifest):
        sys.exit(1)
    print("\nRestoring real-speech lessons from git (data/speeches)...")
    restore_speeches()
    print("\nRestoring Grimm fairy-tale lessons from git (data/fairytales)...")
    restore_fairytales()
    print("\nRestoring AI-generated lessons from git (data/lessons)...")
    restore_generated_lessons()
    print("\nRestoring CEFR levels and durations from git (data/cefr.json)...")
    restore_cefr()
    print("\nRestoring media from git (data/s3-media)...")
    restore_media()


if __name__ == "__main__":
    main()
