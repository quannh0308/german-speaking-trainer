# Development Workflow

## Command Line Caution

**The terminal is not good with running long multi-line commands.** It tends to ENTER too early, leaving the long command hanging forever.

### Rules

- Break long commands into short, single-line commands.
- Never paste multi-line commands into the terminal.
- If a command is long (over ~80 characters), write it to a shell script file first, then execute the script:
  ```bash
  # Write the script
  cat > /tmp/run.sh << 'EOF'
  your long command here
  EOF
  bash /tmp/run.sh
  ```
- Never use command chaining (`&&`, `||`, `;`) in terminal commands. Run each command separately.
- For `npm install` with many packages, split into multiple calls or write a script.

### Build Output Management

Build commands can produce very large output. Always redirect to a file and inspect the tail:

```bash
npm run build > /tmp/build.log 2>&1
tail -20 /tmp/build.log
```

If the build fails, inspect incrementally:
```bash
grep -i "error" /tmp/build.log
tail -50 /tmp/build.log
```

## Local Development Setup

### Prerequisites

- Node.js 20+ installed
- Docker Desktop installed (for local DynamoDB if needed)
- AWS CDK CLI installed (`npm install -g aws-cdk`)
- AWS CLI configured with personal account credentials
- Git LFS installed (`brew install git-lfs` then `git lfs install`)
- yt-dlp installed (`brew install yt-dlp`) for video import

### Starting Local Development

```bash
# Install dependencies
npm install

# Start frontend dev server
cd packages/frontend
npm run dev

# In separate terminal — run backend locally (if applicable)
cd packages/backend
npm run dev
```

## Test Verification

After code changes, verify with:

```bash
npx vitest run              # unit + property tests
npx tsc --noEmit            # type checking
```

## Data Sync Workflow

```bash
# Pull all data from AWS to local
npm run sync:pull

# Push all local data to AWS (after redeployment)
npm run sync:push
```

## Credential Safety — NEVER COMMIT

- **NEVER** commit AWS account IDs, credentials, tokens, or session keys
- **NEVER** commit `.env` files with real values
- **NEVER** hardcode account IDs in source code or CDK stacks (use `Aws.ACCOUNT_ID` token)
- AWS access uses `ada credentials update --provider=conduit --role=IibsAdminAccess-DO-NOT-DELETE --once`
- Credentials are ephemeral (session-based) — never persisted in repo
- If you need to reference the account in scripts, use environment variables or `aws sts get-caller-identity`

## CDK Deployment

```bash
cd packages/infrastructure
npx cdk deploy --all
```
