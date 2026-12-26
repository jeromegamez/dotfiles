---
name: git-cleanup
description: Clean up local Git branches and worktrees. Use when pruning merged or squash-merged branches, removing stale worktrees, or triaging old WIP branches.
disable-model-invocation: true
---

# Git Cleanup

Audit every local branch and linked worktree in the target repository, remove only verified-safe items, and present unmerged work for the user's call.

## Steps

1. **Fetch and inventory.**
   Run `git fetch --prune` on the default remote (usually `origin`) and resolve the default branch (`git symbolic-ref --short refs/remotes/origin/HEAD`, falling back to `main`, `master`, or the current release branch). Collect every linked worktree (`git worktree list --porcelain`) and every local branch (`git for-each-ref --sort=-committerdate refs/heads/`). Account for every branch and every linked worktree before moving on.

2. **Gather signals and classify every item.**
   Plain `git branch --merged` misses squash-merged PRs, so inspect all four signals for every non-default branch and linked worktree:
   - **Ancestry and patch equivalence**: `git merge-base --is-ancestor <ref> <base>` proves ancestry. Use `git cherry <base> <ref>` only as a review signal for triage (never as standalone authorization to delete), because `git cherry` ignores whitespace changes and omits merge commits.
   - **Remote and PR state**: upstream `[gone]` tracking status, live remote release branches, and `gh pr list --state all --limit 100 --json number,headRefName,headRefOid,state` (when `gh` is available on a GitHub repo) to match branches to `OPEN`, `MERGED`, or `CLOSED` PRs and verify whether `<ref>` matches or is an ancestor of the merged PR's `headRefOid`.
   - **Worktree state**: for each linked worktree, check whether its directory exists and inspect both tracked/untracked changes and ignored files (`git -C <path> status --porcelain --ignored=traditional --untracked-files=all`, or explicitly inspect any collapsed ignored directories before classifying them as disposable). Distinguish real uncommitted work and user-owned ignored files (such as `.env*`, local databases, or local configs) from positively identified disposable artifacts (such as `.codex/`, `.t3/`, `node_modules/`, `vendor/`, `.venv/`, or build caches). Any unrecognized ignored file requires confirmation.
   - **Unique commits**: for unmerged branches, read `git log --oneline <base>..<branch>` to summarize what is still unique and flag branches superseded by newer branches or landed work.

   Assign every branch and linked worktree to exactly one bucket:
   - **Safe to delete**:
     - Branches that are ancestors of `<base>` (`git merge-base --is-ancestor`), or correspond to a `MERGED` PR whose `headRefOid` contains `<ref>` (no unmerged local commits after the merged head), provided they are not checked out in the primary working tree and any attached worktree has no real uncommitted changes and no non-disposable or unrecognized ignored files.
     - Detached linked worktrees whose `HEAD` is an ancestor of `<base>` with no real uncommitted changes and no non-disposable or unrecognized ignored files.
     - Prunable worktree entries whose directories are already missing on disk.
   - **Keep**: the default branch, the currently checked-out branch in the primary working tree, active release/maintenance branches tracking a live remote branch (for example `7.x`, `8.x`), and branches with an `OPEN` PR.
   - **Needs confirmation**: branches with unmerged commits, branches or detached worktrees that are only patch-equivalent via `git cherry` (without ancestry or a verified merged PR head), branches tied to a `CLOSED` (unmerged) PR, or any worktree containing real uncommitted changes or non-disposable/unrecognized ignored files. Split these into **recent unmerged work** and **older / likely superseded WIP**.

3. **Delete only the Safe bucket.**
   If the user asked for a read-only audit, skip deletion and present all buckets first. Otherwise delete only the **Safe to delete** items:
   - Remove linked worktrees before deleting their branches (`git worktree remove <path>`; pass `--force` only when the sole untracked or ignored entries are positively identified disposable artifacts such as `.codex/` or build caches), then run `git worktree prune`.
   - Delete safe local branches (`git branch -d` for ancestors; `git branch -D` for verified merged-PR squash/rebase branches).
   - Leave remote branches, the primary checkout, and every item in **Keep** or **Needs confirmation** untouched until the user explicitly selects them.

4. **Report concisely and ask about the rest.**
   - List deleted worktrees and branches with the reason each qualified (ancestor or merged PR `#N`).
   - List kept branches briefly (release branches and open PR `#N`).
   - Present **Needs confirmation** in a scannable table (branch, linked worktree if any, commits ahead, date, and a one-line summary of unique commits, patch-equivalence signal, dirty files, or preserved ignored files), grouped into recent work vs older/superseded WIP so the user can approve deletions in one reply.
