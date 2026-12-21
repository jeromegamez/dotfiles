# review-loop

Runs a multi-round, cross-model review loop on a diff, commit range, or plan until both sides agree or hit the round cap of 3. It is opt-in (`disable-model-invocation: true`).

## How it works

1. Picks a fresh reviewer from a different model family at `high` reasoning effort, or uses a named existing session.
2. Reviews against one rubric covering bugs and regressions, security and risk, scale and tests, and leanness. Adds deeper security checks for high-risk diffs.
3. Evaluates each finding on merit, fixes agreed points, verifies changes locally, and repeats until converged or capped. Escalates unresolved disagreements to the user.

See [SKILL.md](SKILL.md) for full details.
