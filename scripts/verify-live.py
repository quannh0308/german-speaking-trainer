#!/usr/bin/env python3
"""
Post-migration live verification. Authenticates as papa and asserts that the
key dashboard endpoints return HTTP 200 — in particular BOTH /scores (Speaking)
and /scores/activity (Vocabulary/Grammar/Conversations), which read via
different paths.

Resolves pool / client / API URL from live AWS automatically. Temporarily
enables ADMIN_USER_PASSWORD_AUTH on the app client to obtain a token, then
restores the client's original auth flows.

Run with NEW-account creds active.

  IMPORTANT: the Cognito User Pools authorizer accepts the IdToken, NOT the
  AccessToken. An AccessToken yields a misleading 403 SigV4 error.
"""

import boto3
import urllib.request
import urllib.error
import json
import sys

REGION = "us-east-1"
PASSWORD = "papa00"

cog = boto3.client("cognito-idp", region_name=REGION)
cfn = boto3.client("cloudformation", region_name=REGION)

pool = next(p for p in cog.list_user_pools(MaxResults=20)["UserPools"]
            if p["Name"].startswith("GermanTrainer"))["Id"]
client = cog.list_user_pool_clients(UserPoolId=pool)["UserPoolClients"][0]["ClientId"]
api = next(o["OutputValue"] for o in
           cfn.describe_stacks(StackName="GermanTrainer-API")["Stacks"][0]["Outputs"]
           if o["OutputKey"] == "ApiGatewayUrl").rstrip("/")
print(f"pool={pool} client={client}\napi={api}\n")

# remember + temporarily enable admin password auth
orig = cog.describe_user_pool_client(
    UserPoolId=pool, ClientId=client)["UserPoolClient"]["ExplicitAuthFlows"]
if "ALLOW_ADMIN_USER_PASSWORD_AUTH" not in orig:
    cog.update_user_pool_client(
        UserPoolId=pool, ClientId=client,
        ExplicitAuthFlows=orig + ["ALLOW_ADMIN_USER_PASSWORD_AUTH"])

try:
    tok = cog.admin_initiate_auth(
        UserPoolId=pool, ClientId=client, AuthFlow="ADMIN_USER_PASSWORD_AUTH",
        AuthParameters={"USERNAME": "papa", "PASSWORD": PASSWORD},
    )["AuthenticationResult"]["IdToken"]

    def get(path):
        req = urllib.request.Request(api + path, headers={"Authorization": tok})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    checks = ["/content", "/scores", "/scores/summary", "/scores/activity?type=all"]
    ok = True
    for p in checks:
        code, body = get(p)
        flag = "OK" if code == 200 else "FAIL"
        ok &= code == 200
        extra = ""
        if p.startswith("/scores/activity") and code == 200:
            extra = f"  summaries={len(json.loads(body).get('summaries', []))}"
        print(f"  {p:34s} HTTP {code}  {flag}{extra}")
    print("\nRESULT:", "ALL ENDPOINTS LIVE" if ok else "FAILURES PRESENT")
    sys.exit(0 if ok else 1)
finally:
    # restore original auth flows
    cog.update_user_pool_client(
        UserPoolId=pool, ClientId=client, ExplicitAuthFlows=orig)
