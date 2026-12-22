# git-cleanup

Audits local Git branches and linked worktrees in a repository, removes only verified-safe items, and asks before touching anything unmerged or dirty. It is opt-in (`disable-model-invocation: true`).

## How it works

1. Runs `git fetch --prune`, resolves the default branch, and lists every local branch and linked worktree.
2. Classifies each item by ancestry, `git cherry` patch equivalence to catch squash-merged PRs, remote and PR state via `gh`, and worktree dirtiness.
3. Deletes only merged branches, patch-equivalent branches and worktrees, and prunable entries. Keeps active branches and open PRs, and lists items that need confirmation in a table.

See [SKILL.md](SKILL.md) for full details.
