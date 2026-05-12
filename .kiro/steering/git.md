# Git Workflow (Workspace Override)

**This workspace overrides the global "no git push" rule.** The global `amazon-builder-git.md` steering prohibits `git push` because it's tuned for Amazon internal repos. This workspace is a personal project where the expected workflow is **commit often, push to origin often** so work isn't lost to a local-machine failure.

## Push is allowed

- `git push` to `origin` is allowed and encouraged.
- Push to the current branch (typically `main` for this project since it's a solo workspace).
- Never force-push (`git push --force` / `-f`). The global rule about remote history being immutable still applies — once it's on origin, fix forward with new commits.

## When to push

- After completing each top-level spec task (e.g., after all of Task 3, after all of Task 4), commit and push.
- At any natural stopping point where losing the local changes would be painful.

## Still prohibited

The following rules from the global git steering still apply:

- No force pushes, no `git push --force-with-lease` without explicit user approval.
- No destructive history rewrites of pushed commits (no rebase / amend on commits already on origin).
- No `git reset --hard` or `git clean -f` without explicit approval.
- Do not configure new remotes or push to services other than the existing `origin`.

## Commit message format

Conventional Commits, imperative mood, 50-char subject line.
Example: `feat: add sync service and rate limiter`
