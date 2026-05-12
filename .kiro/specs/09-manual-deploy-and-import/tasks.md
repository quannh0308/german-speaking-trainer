# Manual Deploy and Import — AWS provisioning, content seeding, E2E testing

#[[file:.kiro/specs/german-speaking-trainer/requirements.md]]
#[[file:.kiro/specs/german-speaking-trainer/design.md]]

> **These tasks require a real AWS account, external services, manual content curation, and human judgment.**
> Run these after all automated specs (01-08) are complete.
>
> ## ⚠️ Important Notes
>
> **Command line caution:** Break long commands into short, single-line commands. Never paste multi-line commands. If a command is long, write it to a shell script file first, then execute the script.
>
> **Commit after each task:** After completing each top-level task, commit and push. Do NOT commit after individual subtasks.

---

## Task 1: AWS account setup and CDK deployment
- [ ] 1.1 Create or select a personal AWS account for the project
- [ ] 1.2 Configure AWS CLI credentials and default region (e.g., `eu-central-1` for German content)
- [ ] 1.3 Bootstrap CDK: `cd packages/infrastructure && npx cdk bootstrap`
- [ ] 1.4 Deploy all stacks: `npx cdk deploy --all`
- [ ] 1.5 Note stack outputs: CloudFront URL, API Gateway URL, Cognito user pool ID, Cognito client ID
- [ ] 1.6 Create Cognito user (yourself): use AWS Console or CLI to create a user in the user pool
- [ ] 1.7 Verify API Gateway responds (health check or simple GET /content returns empty list)
- [ ] 1.8 Verify CloudFront serves the frontend (even if placeholder)
- [ ] 1.9 Git commit and push: `git add -A` then `git commit -m "chore(09.1): AWS infrastructure deployed"` then `git push`

## Task 2: Generate initial AI content
- [ ] 2.1 Trigger content generation for 3 beginner-level items: 1 political, 1 science, 1 daily life topic
- [ ] 2.2 Trigger content generation for 2 intermediate-level items: 1 political, 1 science
- [ ] 2.3 Verify generated content in DynamoDB: check ContentItem and ContentSegment records
- [ ] 2.4 Verify generated audio in S3: check media bucket for mp3 files with correct timestamps
- [ ] 2.5 Verify generated images in S3: check cover images exist
- [ ] 2.6 Run `npm run sync:pull` to download all generated content to local store
- [ ] 2.7 Verify local data directory has all JSON + binary files
- [ ] 2.8 Git commit and push (includes new data files): `git add -A` then `git commit -m "chore(09.2): seed AI-generated content"` then `git push`

## Task 3: Import Deutsche Welle content
- [ ] 3.1 Find 2-3 suitable DW "Langsam gesprochene Nachrichten" episodes
- [ ] 3.2 Import each using CLI: `npx ts-node packages/cli/src/commands/import-content.ts --url <dw-url> --topic political --difficulty beginner`
- [ ] 3.3 Review auto-generated transcripts, correct any errors using the transcript review workflow
- [ ] 3.4 Verify imported content appears in DynamoDB with `license: "cc-educational"`
- [ ] 3.5 Run `npm run sync:pull` to update local store
- [ ] 3.6 Git commit and push: `git add -A` then `git commit -m "chore(09.3): import Deutsche Welle content"` then `git push`

## Task 4: Import Bundestag content
- [ ] 4.1 Find 1-2 suitable Bundestag speech clips (short, clear German)
- [ ] 4.2 Import each using CLI with `--license public-domain`
- [ ] 4.3 Review and correct transcripts
- [ ] 4.4 Verify imported content with `license: "public-domain"` and `monetizable: true`
- [ ] 4.5 Run `npm run sync:pull` to update local store
- [ ] 4.6 Git commit and push: `git add -A` then `git commit -m "chore(09.4): import Bundestag content"` then `git push`

## Task 5: Import YouTube content (personal use)
- [ ] 5.1 Find 1-2 suitable German YouTube videos (speeches, interviews, lectures)
- [ ] 5.2 Import using CLI — verify warning about personal-use-only is displayed
- [ ] 5.3 Review and correct transcripts
- [ ] 5.4 Verify imported content with `license: "personal-use-only"` and `monetizable: false`
- [ ] 5.5 Verify video file (mp4) is stored locally and in S3
- [ ] 5.6 Run `npm run sync:pull` to update local store
- [ ] 5.7 Git commit and push: `git add -A` then `git commit -m "chore(09.5): import YouTube content (personal use)"` then `git push`

## Task 6: End-to-end testing — full user flow
- [ ] 6.1 Open CloudFront URL in browser, log in with Cognito credentials
- [ ] 6.2 Verify Content Browser shows all imported/generated content with correct topic tabs, difficulty badges, and licensing badges
- [ ] 6.3 Verify licensing disclaimer banner appears on first visit
- [ ] 6.4 Select a video content item → verify video plays with overlay subtitles
- [ ] 6.5 Select an audio-only content item → verify cover image displays with overlay
- [ ] 6.6 Complete a speaking session: record segments, verify scores appear
- [ ] 6.7 Click words in overlay/transcript → verify translation popover and TTS playback
- [ ] 6.8 Complete session → verify exercise prompt appears → complete exercises → verify results
- [ ] 6.9 Check Scores Dashboard → verify cumulative, weekly, and per-item scores display correctly
- [ ] 6.10 Git commit and push: `git add -A` then `git commit -m "chore(09.6): E2E user flow verified"` then `git push`

## Task 7: End-to-end testing — redeployment cycle
- [ ] 7.1 Run `npm run sync:pull` to ensure local store is fully up to date
- [ ] 7.2 Destroy all AWS stacks: `cd packages/infrastructure && npx cdk destroy --all`
- [ ] 7.3 Verify local data directory still has all content (JSON + blobs)
- [ ] 7.4 Redeploy to same or new AWS account: `npx cdk deploy --all`
- [ ] 7.5 Run `npm run sync:push` to restore all data to new AWS environment
- [ ] 7.6 Verify app works identically: content, scores, recordings all restored
- [ ] 7.7 Git commit and push: `git add -A` then `git commit -m "chore(09.7): redeployment cycle verified"` then `git push`

## Task 8: Performance and error handling review
- [ ] 8.1 Test with slow network: verify loading states, timeouts, retry buttons work
- [ ] 8.2 Test recording with background noise: verify analysis still produces reasonable scores
- [ ] 8.3 Test with large content library (20+ items): verify Content Browser pagination/performance
- [ ] 8.4 Review CloudWatch logs for any Lambda errors or timeouts
- [ ] 8.5 Document any issues found and create follow-up tasks
- [ ] 8.6 Update README with final setup instructions, deployment guide, and sync workflow
- [ ] 8.7 Git commit and push: `git add -A` then `git commit -m "chore(09.8): performance review and documentation"` then `git push`
