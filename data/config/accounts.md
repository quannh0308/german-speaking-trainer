# GermanLearningApp — User Accounts

## Accounts (username / password)

| Username | Password | Notes |
|----------|----------|-------|
| papa | papa00 | Main account (has all historical scores) |
| mama | mama00 | Fresh |
| nami | nami00 | Fresh |
| sumo | sumo00 | Fresh |

## Migration Instructions

When migrating to a new AWS account:
1. Run `scripts/sync-data-local.py` (backs up DynamoDB + S3)
2. Deploy CDK to new account
3. Run `scripts/restore-data.py` (restores DynamoDB + S3)
4. Recreate Cognito users using this file (usernames + passwords above)
5. Map userId in DynamoDB records to new Cognito subs:
   - Query each user's `sub` from new Cognito pool
   - Update all records with old sub → new sub

## Key Design Decision
- `userId` in DynamoDB = Cognito `sub` (UUID)
- This UUID changes on every migration (new pool = new UUIDs)
- The restore script should auto-remap based on username matching

## TODO (future improvement)
- Switch userId to username (stable across migrations) instead of Cognito sub
- Then no remapping needed — data just works after restore
