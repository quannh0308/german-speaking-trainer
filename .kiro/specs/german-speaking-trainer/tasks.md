# Implementation Plan — German Speaking Trainer

This spec has been broken down into smaller, focused specs for incremental execution.

## Spec Execution Order

| # | Spec | Type | Description |
|---|------|------|-------------|
| 01 | [01-project-scaffold](../01-project-scaffold/tasks.md) | Automatic | Monorepo, dependencies, Git LFS, shared types |
| 02 | [02-cdk-infrastructure](../02-cdk-infrastructure/tasks.md) | Automatic | DynamoDB, S3, Cognito, API Gateway, Lambda, CloudFront |
| 03 | [03-backend-apis](../03-backend-apis/tasks.md) | Automatic | Lambda handlers, speech analysis pipeline, scoring |
| 04 | [04-frontend-core](../04-frontend-core/tasks.md) | Automatic | React app, auth, content browser, licensing disclaimer |
| 05 | [05-frontend-player](../05-frontend-player/tasks.md) | Automatic | Video overlay player, recording, score display |
| 06 | [06-frontend-exercises](../06-frontend-exercises/tasks.md) | Automatic | Translation, TTS, scoring dashboard, exercises UI |
| 07 | [07-data-sync](../07-data-sync/tasks.md) | Automatic | Sync CLI tools, dual-write, post-deploy import |
| 08 | [08-content-generation](../08-content-generation/tasks.md) | Automatic | AI generation Lambdas, CLI import tool |
| 09 | [09-manual-deploy-and-import](../09-manual-deploy-and-import/tasks.md) | **Manual** | AWS deploy, content seeding, E2E testing |

## Notes

- **Specs 01–08** are fully automatic — each can be executed with "Run All Tasks" without human interaction.
- **Spec 09** requires a real AWS account, manual content curation, and human judgment. Run after all automated specs are complete.
- Each spec references the shared requirements.md and design.md for context.
- Within each spec, git commit and push happens after each top-level task (not subtasks).
