# AWS Account Rotation Runbook

⛔ **FULL MIGRATION ONLY — NO PARTIAL DEPLOYS** ⛔

When the burner AWS account expires, follow these steps to migrate to a new one.

## Last Migration (keep current)

| Field | Value |
|-------|-------|
| Date | 2026-12-25 |
| Old account | `592791080864` (still alive at the move; final export in `11050154`) |
| New account | `693521547571` (AWS profile `ceap-693521547571`, shared with another project: touch only `GermanTrainer-*` stacks and `germantrainer-*` buckets; CDK bootstrap was already at version 34) |
| Cognito pool | `us-east-1_Es6GyzIYd` |
| App client | `34n5ev38q00t3lp9v0h8cn1agh` |
| API Gateway | `https://j9wsxsjtvj.execute-api.us-east-1.amazonaws.com/prod` |
| CloudFront | `https://d35t6murxhe1r7.cloudfront.net` |
| Website bucket | `germantrainer-frontend-websitebucket75c24d94-ezezucv0w2w6` |
| Distribution ID | `E1XAHQXCPWDIU3` |
| Data buckets | `germantrainer-v2-{recordings,audio-cache,media,sync}-693521547571` |
| Bedrock models | `us.anthropic.claude-haiku-4-5-20251001-v1:0`; grammar reviews `global.anthropic.claude-sonnet-5-5` (both answer) |
| Scoring image | `german-trainer-scoring:971eab3a` (sound-level scorer `phoneme-v1`, ~2.9 s per call from the CLI) |
| Lambda memory | deployed with `-c lambdaMemoryMb=512`; concurrency limit 10 |
| Region | `us-east-1` (pinned in `bin/app.ts`) |
| Login | `papa` / `papa00` (also mama/nami/sumo) |
| Data volume | Content 11419 · Scores 297 · Exercises 202 · Translations 394 · Drills 1425 · 470 recordings · 285 audio-cache · 14020 media · papa 242 sessions |

## Pre-flight Checklist (verify ALL before calling it "done")

- [ ] Lossless export taken from OLD account and committed (durable backup) BEFORE creds swap
- [ ] CDK bootstrapped on new account
- [ ] Docker scoring image built and pushed to ECR
- [ ] ALL 6 CDK stacks deployed (Storage, Auth, AI, API, Frontend, **Scoring**)
- [ ] **Bedrock model answers on the new account** (Step 5b): one `invoke-model` call returns text
- [ ] Cognito users recreated with permanent passwords
- [ ] Data restored with `migrate-restore.py` (username remap + drill repair) — verifies 0 orphans
- [ ] S3 recordings + audio-cache uploaded
- [ ] Frontend `.env.production` updated + built + uploaded + CloudFront invalidated
- [ ] **Tested live: `/scores` AND `/scores/activity` both return 200 with the IdToken**
- [ ] All code + data committed to git

## Identity model (READ THIS FIRST)

User-owned rows are keyed on the **stable Cognito username** (papa/mama/nami/sumo),
NOT the `sub`. Cognito regenerates `sub` on every pool recreation, so sub-keyed data
orphans on each account move. `utils/identity.ts::getUserId()` resolves
`cognito:username` first; all 7 handlers use it. `migrate-restore.py` rewrites every
old sub → username on restore (handles `pk`/`sk`/`PK`/`SK` + `userId` attr, all
prefixes) and repairs historically-orphaned `DRILL_SCORE#` rows.

> The old `scripts/remap-user-ids.py` is OBSOLETE and BROKEN (targeted a `userId`
> attribute the real rows lack, tried to mutate an immutable PK, crashed on key
> casing). Do NOT use it. `migrate-restore.py` supersedes it.

## Step 1: Export from OLD account FIRST (durable backup)

`ada` swaps the `default` profile — once you switch to the new account you LOSE read
access to the old one. Export and commit BEFORE switching.

```bash
ada credentials update --account <OLD_ACCOUNT_ID> --role IibsAdminAccess-DO-NOT-DELETE --provider conduit --once
python3 scripts/migrate-export.py          # -> migration-export/ (DynamoDB-JSON + S3 + manifest w/ SHA256)
git add migration-export scripts && git commit -F - <<'EOF'
chore(migration): Lossless export from old account
EOF
```

The export is low-level DynamoDB-JSON (exact value preservation) with per-table SHA256
in `migration-export/manifest.json`. This is the safety net for the whole migration.

## Step 2: Credentials for New Account

```bash
ada credentials update --account <NEW_ACCOUNT_ID> --role IibsAdminAccess-DO-NOT-DELETE --provider conduit --once
aws sts get-caller-identity   # verify Account == new
```

## Step 3: Bootstrap CDK

```bash
cd packages/infrastructure
AWS_REGION=us-east-1 npx cdk bootstrap aws://<NEW_ACCOUNT_ID>/us-east-1
```

> Region is pinned to us-east-1 in `bin/app.ts` (`env = { region: "us-east-1" }`).
> Still pass `AWS_REGION=us-east-1` on the CLI — the profile's default region can
> otherwise send the deploy to an un-bootstrapped region (seen: us-west-2).

## Step 4: Build Scoring Docker Image FIRST

⚠️ **BEFORE CDK DEPLOY** — the Scoring stack references this ECR image.

```bash
cd packages/scoring-model
bash build-and-push.sh <NEW_ACCOUNT_ID> us-east-1   # Whisper image, 5-10 min; prints the git tag to deploy
```

## Step 5: Deploy ALL 6 Stacks (NO EXCEPTIONS)

```bash
cd packages/infrastructure
AWS_REGION=us-east-1 npx cdk deploy --all -c scoringImageTag=<GIT_TAG from Step 4> --require-approval never
# Fresh account: Lambda allows only 512 MB at first, so add -c lambdaMemoryMb=512 (see Known Gotchas)
# Or one at a time (dashboard parser prefers single clean commands):
#   AWS_REGION=us-east-1 npx cdk deploy GermanTrainer-Storage --require-approval never
#   ... Auth, AI, API, Frontend, Scoring (Scoring endpoint takes ~10 min)
```

> ⛔ **NEVER skip the Scoring stack.** Without it, pronunciation scoring falls back to
> Transcribe (word-level only) and users get low scores. Deploy ALL 6 every time.

## Step 5b: Check Bedrock Model Access (new account)

A fresh burner account may not be allowed to call the pinned model
`BEDROCK_MODEL_ID` (now `us.anthropic.claude-haiku-4-5-20251001-v1:0`). Anthropic models can need a one-time
use-case form per account, and AWS can refuse a legacy model to an account that
has not used it recently. The deploy succeeds either way, so test it:

```bash
cat > /tmp/bedrock-ping.json <<'EOF'
{"anthropic_version":"bedrock-2023-05-31","max_tokens":20,
 "messages":[{"role":"user","content":"Sag Hallo."}]}
EOF
aws bedrock-runtime invoke-model --region us-east-1 \
  --model-id us.anthropic.claude-haiku-4-5-20251001-v1:0 \
  --cli-binary-format raw-in-base64-out \
  --body file:///tmp/bedrock-ping.json /tmp/bedrock-out.json \
  && cat /tmp/bedrock-out.json
```

- **Pass:** the output JSON has a `content[0].text` reply.
- **AccessDeniedException / ResourceNotFoundException:** open Bedrock console →
  Model access and request the Anthropic model (fill in the use-case form). If the
  model is refused as legacy, list what the account can call with
  `aws bedrock list-foundation-models --by-provider anthropic --region us-east-1`,
  set a newer on-demand id in `BEDROCK_MODEL_ID` (`packages/infrastructure/lib/stacks/api-stack.ts`),
  redeploy `GermanTrainer-API`, and run this check again.

Why it matters: the one model id serves translation, exercises, drills,
conversation AI, content generation, and the Bedrock speech-scoring path
(`session-analyze-status.ts` → `bedrock-scoring.ts`). That scoring path has no
fallback, so a refused model fails the segment. It also scores **text only**
(Transcribe output vs expected text, no audio), so it is lenient on
pronunciation. The SageMaker Scoring stack stays the primary scorer.

## Step 6: Recreate Cognito Users (permanent passwords)

```bash
python3 scripts/create-cognito-users.py   # papa/mama/nami/sumo, MessageAction=SUPPRESS, permanent pwd
```

New subs are assigned — **this is fine**. Data is keyed on username, so restore
reconnects regardless of the new sub values.

## Step 7: Restore Data (remap + repair + verify, one command)

```bash
AWS_REGION=us-east-1 python3 scripts/migrate-restore.py
```

This single script:
1. Builds a sub → username map from all backups + the live pool + orphan overrides.
2. Restores all 5 tables, rewriting identity (pk/sk/PK/SK + `userId`) to username.
3. Repairs historically-orphaned `DRILL_SCORE#` rows to their owner.
4. Uploads S3 recordings + audio-cache, then media from `data/s3-media/`.

> It also restores all media from git (`data/s3-media/`): segment audio,
> covers, loop videos and per-sentence scene images, and links them to the
> content rows. No Bedrock calls. Details: [MEDIA.md](MEDIA.md).
5. Verifies: per-table counts match the manifest AND zero rows reference a dead sub.
   Exits non-zero if either check fails.

## Step 8: Update Frontend Config, Build, Upload

```bash
# Pull live values
API_URL=$(aws cloudformation describe-stacks --stack-name GermanTrainer-API \
  --query 'Stacks[0].Outputs[?contains(OutputKey,`ApiGatewayUrl`)].OutputValue' --output text --region us-east-1)
POOL_ID=$(aws cognito-idp list-user-pools --max-results 10 --region us-east-1 \
  --query 'UserPools[?starts_with(Name,`GermanTrainer`)].Id' --output text)
CLIENT_ID=$(aws cognito-idp list-user-pool-clients --user-pool-id $POOL_ID --region us-east-1 \
  --query 'UserPoolClients[0].ClientId' --output text)

cat > packages/frontend/.env.production <<EOF
VITE_API_MODE=aws
VITE_COGNITO_USER_POOL_ID=${POOL_ID}
VITE_COGNITO_CLIENT_ID=${CLIENT_ID}
VITE_API_BASE_URL=${API_URL%/}
EOF

cd packages/frontend && npm run build
# Upload: aws s3 sync --delete may be blocked in restricted shells; use the boto3 uploader:
python3 ../../scripts/upload-frontend.py     # sets content-types + cache headers
aws cloudfront create-invalidation --distribution-id <DIST_ID> --paths "/*" --region us-east-1
```

## Step 9: Verify Live (with the IdToken, NOT the AccessToken)

```bash
python3 scripts/verify-live.py   # auths as papa, asserts /scores + /scores/activity == 200
```

> ⚠️ The Cognito User Pools authorizer accepts the **IdToken**. Testing with the
> AccessToken returns a misleading `403 "Authorization header requires 'Credential'
> parameter"` (a SigV4 message) — that is a TEST artifact, not an app bug.

## Step 10: Commit Everything

```bash
git add -A && git commit -F - <<'EOF'
chore(migration): Migrate to account <NEW_ACCOUNT_ID>
EOF
```

Update the **Last Migration** table at the top of this file with the new account's facts.

## Known Gotchas

| Issue | Cause | Fix |
|-------|-------|-----|
| **Scores/activity cards flicker to "No data yet"** | API only registered exact `/scores`; `GET /scores/activity` 403s before Lambda runs; frontend silent-catches to empty localStorage | `/scores/{proxy+}` (GET+POST) routes sub-paths to the dispatcher Lambda — already in `api-stack.ts`. Don't remove it. |
| **403 SigV4 "requires Credential" when testing** | Used Cognito AccessToken instead of IdToken | Use the IdToken (`AuthenticationResult.IdToken`) |
| **Low pronunciation scores** | Scoring stack not deployed → Transcribe fallback | Deploy Scoring stack. NEVER skip it. |
| **Progress missing after login** | Data keyed on rotating sub | Already fixed: username keying + `migrate-restore.py`. Never reintroduce sub-keying. |
| **CDK deploy targets wrong region** | Profile default region overrides | `AWS_REGION=us-east-1` on the CLI; `env` pinned in `bin/app.ts` |
| **`aws s3 sync`/`cp` denied** | Restricted shell blocks S3 writes | Run the boto3 scripts yourself (`upload-frontend.py`, `sync-media.py`, `migrate-restore.py`); an agent session is not allowed to upload local files |
| **Bedrock AccessDenied / model not found** | Account-scoped inference-profile ARN | Use the system-defined `us.` profile id (already set). Claude 3 Haiku and 3.5 Haiku are end of life (seen 2026-12-07) |
| **Bedrock AccessDenied on a fresh account, correct model id** | Model access not granted (Anthropic use-case form) or legacy model refused | Step 5b: request access, or switch `BEDROCK_MODEL_ID` to a model the account can call |
| **Scores look too generous when SageMaker is down** | Bedrock path compares Transcribe text only; Transcribe auto-corrects mispronounced words | Deploy the Scoring stack; treat `transcribe-*` scores as rough |
| S3 bucket / Cognito domain "already exists" | Old account still owns the name | Bucket names + domain prefix include account ID suffix (already set) |
| **API stack fails: `MemorySize ... less than or equal to 512`** | A fresh account caps Lambda memory at 512 MB and concurrency at 5 (seen 2026-12-13) | Deploy with `-c lambdaMemoryMb=512`. Ask for concurrency 1000: `aws service-quotas request-service-quota-increase --service-code lambda --quota-code L-B99A9384 --desired-value 1000`. Redeploy without the flag once `aws lambda get-account-settings` shows the higher limit |
| **Streak / XP show 0 on the first visit to the new site** | Streak and XP are kept in the cloud and copied into the new site's browser storage on the first load | Reload the page once. The Scores dashboard is right at once |
| Python scripts hit the wrong account while `aws` works | boto3 reads `AWS_DEFAULT_PROFILE` before `AWS_PROFILE`; the CLI reads `AWS_PROFILE` first | Set both: `AWS_DEFAULT_PROFILE=<p> AWS_PROFILE=<p> python3 scripts/...` |
| SageMaker stack fails | Docker image not in new ECR | Build & push first (Step 4) |
| Scoring spins forever after an image change | SageMaker never re-pulls a tag; or gunicorn `--preload` deadlocks torch after fork | Deploy with `-c scoringImageTag=<git tag>` (new model name); never add `--preload` |
| CLI says "profile could not be found" for a profile that is in `~/.aws/config` | The shell's `AWS_CONFIG_FILE` points at an older copy of the config | Prefix aws/cdk/python commands with `AWS_CONFIG_FILE=$HOME/.aws/config` (seen 2026-12-25) |
| `ThrottlingException: Too many tokens` on `us.anthropic.claude-sonnet-5-5` with a 20-token ping on a fresh account | The `us.` cross-region profile is throttled on new accounts even though the quota shows 6M tokens/min | Grammar reviews use `global.anthropic.claude-sonnet-5-5` (set in `api-stack.ts`; IAM allows `*`). Ping both in Step 5b |
| Restored streak row shows an older `lastActiveDate` than the previous export | An open browser on the old site wrote its stale local streak back to the cloud before the final export (2026-12-25 09:17Z) | Close the old site's tabs before the final export. Streak `current`/`longest` were 0 either way |
| Playwright login check: `undefined symbol: ippValidateAttributes` | The full `chromium-*` build needs a newer libcups than this host has | Launch with `executablePath` set to `~/.cache/ms-playwright/chromium_headless_shell-<rev>/chrome-headless-shell-linux64/chrome-headless-shell` |
