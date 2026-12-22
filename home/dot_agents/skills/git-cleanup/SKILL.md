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
   - **Ancestry and patch equivalence**: `git merge-base --is-ancestor <ref> <base>` and `git cherry <base> <ref>` (zero `+` lines means all patches are already on `<base>`).
   - **Remote and PR state**: upstream `[gone]` tracking status, live remote release branches, and `gh pr list --state all --limit 100` (when `gh` is available on a GitHub repo) to match branches to `OPEN`, `MERGED`, or `CLOSED` PRs.
   - **Worktree state**: for each linked worktree, check whether its directory exists and run `git -C <path> status --porcelain`. Distinguish real uncommitted work from disposable tool scaffolding (such as untracked `.codex/` or `.t3/` metadata).
   - **Unique commits**: for unmerged branches, read `git log --oneline <base>..<branch>` to summarize what is still unique and flag branches superseded by newer branches or landed work.

   Assign every branch and linked worktree to exactly one bucket:
   - **Safe to delete**:
     - Branches whose commits are ancestors of `<base>`, or have zero `+` lines in `git cherry`, or correspond to a `MERGED` PR with no unmerged local commits after the merged head, provided they are not checked out in the primary working tree and any attached worktree has no real uncommitted changes.
     - Detached linked worktrees whose `HEAD` is an ancestor of `<base>` (or patch-equivalent) with no real uncommitted changes.
     - Prunable worktree entries whose directories are already missing on disk.
   - **Keep**: the default branch, the currently checked-out branch in the primary working tree, active release/maintenance branches tracking a live remote branch (for example `7.x`, `8.x`), and branches with an `OPEN` PR.
   - **Needs confirmation**: branches with unmerged commits, branches tied to a `CLOSED` (unmerged) PR, or any worktree containing real uncommitted changes. Split these into **recent unmerged work** and **older / likely superseded WIP**.

3. **Delete only the Safe bucket.**
   If the user asked for a read-only audit, skip deletion and present all buckets first. Otherwise delete only the **Safe to delete** items:
   - Remove linked worktrees before deleting their branches (`git worktree remove <path>`; pass `--force` only when the sole untracked entries are verified disposable tool scaffolding such as `.codex/`), then run `git worktree prune`.
   - Delete safe local branches (`git branch -d` for ancestors; `git branch -D` for verified squash-merged branches).
   - Leave remote branches, the primary checkout, and every item in **Keep** or **Needs confirmation** untouched until the user explicitly selects them.

4. **Report concisely and ask about the rest.**
   - List deleted worktrees and branches with the reason each qualified (ancestor, empty `git cherry`, or merged PR `#N`).
   - List kept branches briefly (release branches and open PR `#N`).
   - Present **Needs confirmation** in a scannable table (branch, linked worktree if any, commits ahead, date, and a one-line summary of unique commits or dirty files), grouped into recent work vs older/superseded WIP so the user can approve deletions in one reply.
