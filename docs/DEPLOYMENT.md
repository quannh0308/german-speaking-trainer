# Deployment

## Prerequisites

- AWS CLI configured (`aws configure`)
- AWS CDK CLI installed (`npm install -g aws-cdk`)
- Node.js 20+
- An AWS account (personal or Merlon burner account)

## Local-Only Mode (No AWS Required)

The app runs fully locally without any AWS account:

```bash
npm install
cd packages/frontend
VITE_API_MODE=local npx vite
```

This provides:
- Content browsing from `data/content/*.json`
- Mock scoring (deterministic ~80% scores)
- Mock auth (always authenticated)
- Mock TTS (silent/placeholder)
- Full UI including speaking player, exercises, dark mode, keyboard shortcuts

**Limitations in local mode:**
- No real speech-to-text (can't validate pronunciation)
- No AI-generated feedback
- No real TTS audio playback
- Content must be manually created or pre-generated

## First-Time Setup

### 1. Bootstrap CDK

```bash
cd packages/infrastructure
npx cdk bootstrap aws://ACCOUNT_ID/REGION
```

### 2. Deploy All Stacks

```bash
npx cdk deploy --all
```

This deploys 5 core stacks in dependency order:
1. **StorageStack** — DynamoDB tables + S3 buckets
2. **AuthStack** — Cognito User Pool
3. **AIStack** — IAM policies for Bedrock/Transcribe/Polly
4. **APIStack** — API Gateway + Lambda functions + SQS
5. **FrontendStack** — CloudFront + S3 static hosting

Plus 1 optional stack (requires Docker):
6. **ScoringStack** — SageMaker real-time endpoint (ml.c5.xlarge) for pronunciation scoring (~2s). Deploy with `-c scoringImageTag=<commit>`; pitfalls in docs/SCORING.md

> ⚠️ **Without the ScoringStack**, pronunciation scoring falls back to Transcribe batch (15-30s, poor UX). Deploy it for the fast "sagemaker" scoring path.

### 3. Note Stack Outputs

After deployment, CDK prints outputs including:
- API Gateway URL
- CloudFront distribution URL
- Cognito User Pool ID
- Cognito App Client ID
- S3 bucket names
- DynamoDB table names

### 4. Create Cognito User

```bash
aws cognito-idp admin-create-user \
  --user-pool-id REGION_POOL_ID \
  --username your@email.com \
  --temporary-password TempPass123!

aws cognito-idp admin-set-user-password \
  --user-pool-id REGION_POOL_ID \
  --username your@email.com \
  --password YourPermanentPass123! \
  --permanent
```

### 5. Import Local Data

```bash
npm run post-deploy
```

This detects existing content in `data/` and uploads it to the new AWS environment (DynamoDB + S3).

## Post-Deploy Data Import

The `post-deploy` command:
1. Checks if `data/content/` has any JSON files
2. If yes, runs `sync:push` to upload all local data to AWS
3. Uploads content metadata → DynamoDB
4. Uploads media files → S3
5. Uses incremental mode (skips unchanged files via ETag comparison)

## Budget Alerts

Set up a billing alarm to avoid surprise charges:

```bash
aws budgets create-budget \
  --account-id ACCOUNT_ID \
  --budget '{
    "BudgetName": "GermanTrainer-Monthly",
    "BudgetLimit": {"Amount": "10", "Unit": "USD"},
    "TimeUnit": "MONTHLY",
    "BudgetType": "COST"
  }' \
  --notifications-with-subscribers '[{
    "Notification": {"NotificationType": "ACTUAL", "ComparisonOperator": "GREATER_THAN", "Threshold": 80},
    "Subscribers": [{"SubscriptionType": "EMAIL", "Address": "your@email.com"}]
  }]'
```

Expected monthly costs (low usage):
- DynamoDB: ~$0 (PAY_PER_REQUEST, free tier covers light use)
- S3: ~$0.01-0.10 (small media files)
- Lambda: ~$0 (free tier: 1M requests/month)
- Bedrock: ~$0.01-1.00 per content generation/scoring session
- Transcribe: ~$0.024/min of audio
- Polly: ~$4/1M characters

## Redeployment to New Account

If you need to move to a different AWS account:

```bash
# 1. Configure new account
aws configure --profile new-account

# 2. Bootstrap CDK in new account
cd packages/infrastructure
npx cdk bootstrap aws://NEW_ACCOUNT_ID/REGION --profile new-account

# 3. Deploy
npx cdk deploy --all --profile new-account

# 4. Import all data from local store
npm run post-deploy
```

All data is preserved locally in `data/` — the new account gets a complete copy.

## Teardown

To destroy all AWS resources:

```bash
cd packages/infrastructure
npx cdk destroy --all
```

This removes:
- All DynamoDB tables (data is lost in AWS, but preserved locally)
- All S3 buckets and objects
- API Gateway, Lambda functions
- Cognito User Pool
- CloudFront distribution

Your local `data/` directory retains everything. You can redeploy to any account at any time.

## Stack Configuration

All stacks use:
- `RemovalPolicy.DESTROY` — resources deleted on stack teardown
- `autoDeleteObjects: true` — S3 buckets emptied before deletion
- No hardcoded account IDs — uses CDK tokens (`Aws.ACCOUNT_ID`, `Aws.REGION`)
- PAY_PER_REQUEST billing for DynamoDB (no provisioned capacity)
- Point-in-time recovery enabled on all DynamoDB tables

## Scoring Model Deployment (SageMaker — Stack 6)

**Current account:** 179904150443 (Merlon burner, us-east-1)

Without this stack, the app falls back to Transcribe batch scoring (15-30s delay, shows "transcribe-batch" badge). With it, scoring takes about 2s and shows "sagemaker" badge.

### Prerequisites
- Docker installed and running
- AWS CLI configured with ECR access for account 179904150443

### Steps

1. Build and push Docker container:
```bash
cd packages/scoring-model
chmod +x build-and-push.sh
./build-and-push.sh 179904150443 us-east-1
```

2. Deploy SageMaker stack:
```bash
cd packages/infrastructure
npx cdk deploy GermanTrainer-Scoring
```

3. Verify endpoint:
```bash
aws sagemaker describe-endpoint --endpoint-name GermanTrainer-Scoring-endpoint --region us-east-1
```

**Note:** Docker image is ~3-4GB (Whisper + Montreal Forced Aligner). Build takes 5-10 min. The SageMaker endpoint costs ~$0.07/hr (free on burner accounts).

## Data Persistence & Account Recycling

All data is stored in git (`data/` directory). When a burner account expires:

### Before Account Expires
```bash
# Download latest data from AWS to local git
python3 scripts/sync-data-local.py
git add data/ && git commit -m "data: sync from AWS"
git push origin main
```

### After Creating New Account
```bash
# 1. Get credentials for new account
ada credentials update --provider=conduit --role=IibsAdminAccess-DO-NOT-DELETE --account=<NEW_ID> --once

# 2. Bootstrap CDK
cd packages/infrastructure && cdk bootstrap

# 3. Deploy all stacks
AWS_DEFAULT_REGION=us-east-1 npx cdk deploy --all --require-approval never

# 4. Build and push scoring container
cd packages/scoring-model && ./build-and-push.sh <NEW_ID> us-east-1

# 5. Restore all data (DynamoDB + S3)
python3 scripts/restore-data.py

# 6. Build and deploy frontend
cd packages/frontend && npm run build
aws s3 sync dist/ s3://<new-frontend-bucket>/
aws cloudfront create-invalidation --distribution-id <NEW_DIST_ID> --paths "/*"

# 7. Create Cognito users
# (manual step or add to restore script)
```

### What's Persisted in Git
| Data | Location | Size |
|------|----------|------|
| Content metadata | `data/dynamodb/GermanTrainer-Storage-Content.json` | ~200KB |
| User scores | `data/dynamodb/GermanTrainer-Storage-Scores.json` | ~50KB |
| Translation cache | `data/dynamodb/GermanTrainer-Storage-Translations.json` | ~5KB |
| Audio files (Polly) | `data/s3/germantrainer-storage-media/` | ~7MB |
| User recordings | `data/s3/germantrainer-storage-recordings/` | ~1.5MB |
| **Total** | | **~8.8MB** |

### Scripts
- `scripts/sync-data-local.py` — Download all AWS data to `data/` directory
- `scripts/restore-data.py` — Upload `data/` directory to new AWS account
