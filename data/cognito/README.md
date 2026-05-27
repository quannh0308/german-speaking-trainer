# Cognito User Accounts

## User Pool Config
- Sign-in: username (not email)
- Self-signup: disabled
- MFA: off
- Password: min 6 chars, no complexity

## Accounts
| Username | Password | Notes |
|----------|----------|-------|
| papa | papa00 | Primary user (linked to historical scores) |
| mama | mama00 | |
| nami | nami00 | |
| sumo | sumo00 | |

## Migration Notes
- Cognito `sub` (UUID) changes on each account recreation
- App uses username as stable identifier (not sub)
- After recreating users, set permanent password with:
  ```
  aws cognito-idp admin-set-user-password --user-pool-id <POOL_ID> --username <USER> --password <PASS> --permanent
  ```
