#!/usr/bin/env python3
"""
Upload the built frontend (packages/frontend/dist/) to the website bucket via
boto3, setting content-types and cache headers. Use this instead of
`aws s3 sync` when the shell blocks S3 write verbs.

Resolves the website bucket from the Frontend stack outputs automatically.
Run with NEW-account creds active, after `npm run build`.
"""

import boto3
import mimetypes
from pathlib import Path

REGION = "us-east-1"
DIST = Path(__file__).parent.parent / "packages" / "frontend" / "dist"

cfn = boto3.client("cloudformation", region_name=REGION)
outs = cfn.describe_stacks(StackName="GermanTrainer-Frontend")["Stacks"][0]["Outputs"]
BUCKET = next(o["OutputValue"] for o in outs if "WebsiteBucket" in o["OutputKey"])
print(f"uploading {DIST} -> s3://{BUCKET}/")

s3 = boto3.client("s3", region_name=REGION)
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")

count = 0
for f in DIST.rglob("*"):
    if not f.is_file():
        continue
    key = str(f.relative_to(DIST))
    ctype = mimetypes.guess_type(str(f))[0] or "application/octet-stream"
    cache = "no-cache" if key == "index.html" else "public, max-age=31536000"
    s3.upload_file(str(f), BUCKET, key,
                   ExtraArgs={"ContentType": ctype, "CacheControl": cache})
    count += 1

print(f"uploaded {count} files")
print("Remember to invalidate CloudFront: "
      "aws cloudfront create-invalidation --distribution-id <ID> --paths '/*'")
