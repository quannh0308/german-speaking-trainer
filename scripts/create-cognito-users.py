#!/usr/bin/env python3
"""
Recreate the four app users in the new Cognito pool with PERMANENT passwords.

New subs are assigned by Cognito — that is fine. All user data is keyed on the
stable username (see utils/identity.ts + migrate-restore.py), so restore
reconnects regardless of the new sub values.

Run with NEW-account creds active, after the Auth stack is deployed.
"""

import boto3

REGION = "us-east-1"
# username: password
USERS = {"papa": "papa00", "mama": "mama00", "nami": "nami00", "sumo": "sumo00"}

c = boto3.client("cognito-idp", region_name=REGION)

pools = c.list_user_pools(MaxResults=20)["UserPools"]
pool = next(p for p in pools if p["Name"].startswith("GermanTrainer"))
POOL = pool["Id"]
print(f"pool {POOL} ({pool['Name']})")

for username, password in USERS.items():
    try:
        c.admin_create_user(
            UserPoolId=POOL, Username=username,
            MessageAction="SUPPRESS", TemporaryPassword=password,
        )
        print(f"created {username}")
    except c.exceptions.UsernameExistsException:
        print(f"{username} exists, resetting password")
    c.admin_set_user_password(
        UserPoolId=POOL, Username=username, Password=password, Permanent=True
    )

print("\nResulting users + subs:")
for u in c.list_users(UserPoolId=POOL)["Users"]:
    sub = next((a["Value"] for a in u["Attributes"] if a["Name"] == "sub"), None)
    print(f"  {u['Username']}: {sub}  [{u['UserStatus']}]")
