# modernize

Evaluates a stale PR against the current base branch and rebases it locally if it still belongs. It is opt-in (`disable-model-invocation: true`). It never pushes, merges, or modifies remote state.

## How it works

1. Captures the PR's minimal intent and checks what changed on the base branch since divergence, including conceptual conflicts and already-solved problems.
2. Chooses `MODERNIZE`, `REWORK`, or `CLOSE` before touching Git.
3. Only for `MODERNIZE`, rebases onto the freshly fetched base branch in a local branch or disposable worktree. Compares with `git range-diff`, runs focused checks, and leaves the branch local for review.

See [SKILL.md](SKILL.md) for full details.
