# CDK Infrastructure — DynamoDB, S3, Cognito, API Gateway, Lambda, CloudFront

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]
#[[file:.kiro/specs/german-speaking-trainer/design.md]]

> **All tasks in this file can be executed with "run all tasks".** No external services or human interaction required.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** The terminal is not good with running long multi-line commands — it tends to ENTER too early, leaving the long command hanging forever. Break long commands into short, single-line commands. Never paste multi-line commands. If a command is long, write it to a shell script file first, then execute the script.
>
> **Commit after each task:** After completing each top-level task, commit and push all changes. Do NOT commit after individual subtasks. Each task has an explicit commit subtask at the end.
>
> **Prerequisites:** Spec 01-project-scaffold completed. AWS CDK CLI installed (`npm install -g aws-cdk`).

---

## Task 1: Initialize CDK project
- [x] 1.1 Install CDK dependencies in `packages/infrastructure`: `aws-cdk-lib`, `constructs`, `@aws-cdk/aws-lambda-nodejs` (if needed)
- [x] 1.2 Create `packages/infrastructure/tsconfig.json` with CDK-compatible settings
- [x] 1.3 Create `packages/infrastructure/bin/app.ts` — CDK app entry point that instantiates all stacks
- [x] 1.4 Create `packages/infrastructure/cdk.json` with app entry point and context defaults
- [x] 1.5 Git commit and push: `git add -A` then `git commit -m "feat(02.1): initialize CDK project"` then `git push`

## Task 2: Create StorageStack
- [x] 2.1 Create `packages/infrastructure/lib/stacks/storage-stack.ts` — DynamoDB tables: Content (PK: CONTENT#{id}, SK: META|SEG#{n}), Scores (PK: USER#{id}, SK: SCORE#...|SUMMARY#...), Exercises, Translations (cache)
- [x] 2.2 Add S3 buckets: media bucket (audio/video/images), audio-cache bucket (TTS cache), recordings bucket (learner recordings), sync bucket (for dual-write sync)
- [x] 2.3 Configure DynamoDB with on-demand billing, point-in-time recovery enabled
- [x] 2.4 Configure S3 buckets with private access, versioning on media bucket, lifecycle rules on cache buckets (expire after 90 days)
- [x] 2.5 Export table names, bucket names, and ARNs as stack outputs
- [x] 2.6 Git commit and push: `git add -A` then `git commit -m "feat(02.2): CDK StorageStack"` then `git push`

## Task 3: Create AuthStack
- [x] 3.1 Create `packages/infrastructure/lib/stacks/auth-stack.ts` — Cognito user pool with single-user configuration
- [x] 3.2 Configure user pool with email sign-in, no MFA (personal use), self-sign-up disabled
- [x] 3.3 Create user pool client for the frontend SPA (no client secret, OAuth implicit grant)
- [x] 3.4 Export user pool ID, client ID, and domain as stack outputs
- [x] 3.5 Git commit and push: `git add -A` then `git commit -m "feat(02.3): CDK AuthStack"` then `git push`

## Task 4: Create AIStack
- [x] 4.1 Create `packages/infrastructure/lib/stacks/ai-stack.ts` — IAM roles for AI service access
- [x] 4.2 Create IAM policy for Bedrock model invocation (Claude for translation/scoring/generation, Titan/Stability for images)
- [x] 4.3 Create IAM policy for Amazon Polly (SynthesizeSpeech with German neural voices)
- [x] 4.4 Create IAM policy for Amazon Transcribe (StartTranscriptionJob, GetTranscriptionJob)
- [x] 4.5 Export role ARNs as stack outputs
- [x] 4.6 Git commit and push: `git add -A` then `git commit -m "feat(02.4): CDK AIStack"` then `git push`

## Task 5: Create APIStack
- [x] 5.1 Create `packages/infrastructure/lib/stacks/api-stack.ts` — API Gateway REST API with Cognito authorizer
- [x] 5.2 Create Lambda function scaffolds (placeholder handlers) for: content, sessions, scores, translate, tts, exercises
- [x] 5.3 Wire API Gateway routes to Lambda functions: GET/POST /content, POST /sessions, GET /scores, POST /translate, POST /tts, POST/GET /exercises
- [x] 5.4 Configure Lambda execution roles with least-privilege access to DynamoDB, S3, Bedrock, Polly, Transcribe
- [x] 5.5 Add SQS queue for sync events (dual-write) with DLQ
- [x] 5.6 Export API Gateway URL as stack output
- [x] 5.7 Git commit and push: `git add -A` then `git commit -m "feat(02.5): CDK APIStack"` then `git push`

## Task 6: Create FrontendStack
- [x] 6.1 Create `packages/infrastructure/lib/stacks/frontend-stack.ts` — S3 bucket for SPA static hosting
- [x] 6.2 Add CloudFront distribution with S3 origin, HTTPS only, SPA routing (redirect 404 to index.html)
- [x] 6.3 Configure CORS on API Gateway to allow CloudFront domain
- [x] 6.4 Export CloudFront URL as stack output
- [x] 6.5 Git commit and push: `git add -A` then `git commit -m "feat(02.6): CDK FrontendStack"` then `git push`

## Task 7: Verify CDK synthesizes successfully
- [x] 7.1 Run `cd packages/infrastructure && npx cdk synth` to verify all stacks synthesize without errors
- [x] 7.2 Verify no hardcoded account IDs — all references use `Aws.ACCOUNT_ID` and `Aws.REGION` tokens
- [-] 7.3 Git commit and push: `git add -A` then `git commit -m "feat(02.7): verify CDK synth"` then `git push`
