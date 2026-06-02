# AWS Account Rotation Runbook

⛔ **FULL MIGRATION ONLY — NO PARTIAL DEPLOYS** ⛔

When the burner AWS account expires, follow these steps to migrate to a new one.

## Pre-flight Checklist (verify ALL are done before calling it "done")

- [ ] CDK bootstrapped on new account
- [ ] Docker scoring image built and pushed to ECR
- [ ] ALL 6 CDK stacks deployed (Storage, Auth, AI, API, Frontend, **Scoring**)
- [ ] DynamoDB data imported with user sub remapping
- [ ] S3 media + recordings uploaded
- [ ] Cognito users recreated with correct passwords
- [ ] Frontend built with new API URL/Pool ID/Client ID
- [ ] Frontend deployed to S3 + CloudFront invalidated
- [ ] **Tested: login works, scores use SageMaker (not Transcribe)**
- [ ] Data committed to git

## Prerequisites

- New AWS account ID (from `ada credentials update --provider conduit`)
- Local data backup in `data/` directory (run `scripts/sync-data-local.py` BEFORE old account expires)

## Step 1: Get Credentials for New Account

```bash
ada credentials update --account <NEW_ACCOUNT_ID> --role IibsAdminAccess-DO-NOT-DELETE --provider conduit --once
aws sts get-caller-identity  # verify
```

## Step 2: Bootstrap CDK

```bash
cd packages/infrastructure
AWS_DEFAULT_REGION=us-east-1 npx cdk bootstrap aws://<NEW_ACCOUNT_ID>/us-east-1
```

## Step 3: Build Scoring Docker Image FIRST

⚠️ **DO THIS BEFORE CDK DEPLOY** — the Scoring stack references this image.

```bash
cd packages/scoring-model
bash build-and-push.sh <NEW_ACCOUNT_ID> us-east-1
```

## Step 4: Deploy ALL 6 Stacks (NO EXCEPTIONS)

```bash
cd packages/infrastructure
AWS_DEFAULT_REGION=us-east-1 npx cdk deploy --all --require-approval never
```

> ⛔ **NEVER skip the Scoring stack.** Without it, pronunciation scoring falls back to Transcribe (word-level only) and users get low scores. There is NO partial migration — deploy ALL 6 stacks every time.

> **Note:** S3 bucket names include `${ACCOUNT_ID}` suffix and Cognito domain uses account prefix — no conflicts with old account.

## Step 5: Restore Data

### DynamoDB (table names are fixed, no account suffix):
```bash
AWS_DEFAULT_REGION=us-east-1 python3 scripts/restore-data.py
```

### S3 (bucket names include account ID):
```bash
ACCT=<NEW_ACCOUNT_ID>
aws s3 sync data/s3/germantrainer-v2-media/ s3://germantrainer-v2-media-${ACCT}/
aws s3 sync data/s3/germantrainer-v2-recordings/ s3://germantrainer-v2-recordings-${ACCT}/
aws s3 sync data/s3/germantrainer-v2-audio-cache/ s3://germantrainer-v2-audio-cache-${ACCT}/
```

## Step 6: Recreate Cognito Users

```bash
POOL_ID=$(aws cognito-idp list-user-pools --max-results 10 --region us-east-1 \
  --query 'UserPools[?starts_with(Name,`GermanTrainer`)].Id' --output text)

for creds in "papa:papa00" "mama:mama00" "nami:nami00" "sumo:sumo00"; do
  USER="${creds%%:*}"; PASS="${creds##*:}"
  aws cognito-idp admin-create-user --user-pool-id $POOL_ID --username $USER \
    --temporary-password "TempPass1!" --message-action SUPPRESS --region us-east-1
  aws cognito-idp admin-set-user-password --user-pool-id $POOL_ID --username $USER \
    --password $PASS --permanent --region us-east-1
  echo "✅ $USER"
done
```

## Step 7: ⚠️ CRITICAL — Remap User IDs in DynamoDB

**Cognito assigns NEW UUIDs (sub) to recreated users.** Score/drill records are keyed by the OLD sub. You MUST remap them.

```bash
AWS_DEFAULT_REGION=us-east-1 python3 scripts/remap-user-ids.py
```

This script:
1. Reads old subs from `data/cognito/users.json`
2. Gets new subs from the live Cognito pool
3. Updates `userId` field in Scores table (and any other tables using sub)

**If you skip this step, users will see empty progress after login!**

## Step 8: Update Frontend Config

```bash
# Get new values from CDK outputs
API_URL=$(aws cloudformation describe-stacks --stack-name GermanTrainer-API \
  --query 'Stacks[0].Outputs[?contains(OutputKey,`Endpoint`)].OutputValue' --output text --region us-east-1)
POOL_ID=$(aws cognito-idp list-user-pools --max-results 10 --region us-east-1 \
  --query 'UserPools[?starts_with(Name,`GermanTrainer`)].Id' --output text)
CLIENT_ID=$(aws cognito-idp list-user-pool-clients --user-pool-id $POOL_ID --region us-east-1 \
  --query 'UserPoolClients[0].ClientId' --output text)

cat > packages/frontend/.env.production << EOF
VITE_API_MODE=aws
VITE_COGNITO_USER_POOL_ID=${POOL_ID}
VITE_COGNITO_CLIENT_ID=${CLIENT_ID}
VITE_API_BASE_URL=${API_URL}
EOF
```

## Step 9: Build & Deploy Frontend

```bash
cd packages/frontend
npm run build
BUCKET=$(aws cloudformation describe-stacks --stack-name GermanTrainer-Frontend \
  --query 'Stacks[0].Outputs[?contains(OutputKey,`WebsiteBucket`)].OutputValue' --output text --region us-east-1)
DIST_ID=$(aws cloudformation describe-stacks --stack-name GermanTrainer-Frontend \
  --query 'Stacks[0].Outputs[?contains(OutputKey,`DistributionId`)].OutputValue' --output text --region us-east-1)
aws s3 sync dist/ s3://${BUCKET}/ --delete
aws cloudfront create-invalidation --distribution-id $DIST_ID --paths "/*"
```

## Step 10: Sync Fresh Backup to Git

After confirming everything works, update the local backup:
```bash
python3 scripts/sync-data-local.py
git add data/ && git commit -m "data: sync from account <NEW_ACCOUNT_ID>"
```

## Known Gotchas

| Issue | Cause | Fix |
|-------|-------|-----|
| **Low pronunciation scores** | **Scoring stack not deployed → falls back to Transcribe (word-level only)** | **Deploy Scoring stack (Step 3+4). NEVER skip it.** |
| S3 bucket "already exists" | Old account still owns the name | Bucket names now include account ID suffix |
| Cognito domain "already exists" | Old account still owns the prefix | Domain now uses account-specific prefix |
| Scores/progress missing after login | Cognito sub (UUID) changes on user recreation | Run `scripts/remap-user-ids.py` (Step 7) |
| SageMaker stack fails | Docker image not in new ECR | Build & push first (Step 3) |
| CDK deploy targets wrong region | AWS_DEFAULT_REGION not set | Always prefix with `AWS_DEFAULT_REGION=us-east-1` |
