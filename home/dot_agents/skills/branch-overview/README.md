# branch-overview

Turns a branch, commit range, PR, or set of local edits into a self-contained interactive HTML overview for review. It is read-only and opt-in (`disable-model-invocation: true`).

## How it works

1. Resolves the diff target without changing branches or files. That target is an explicit ref, a feature branch against its merge base, or local edits on the default branch.
2. Collects file statuses, line counts, and any check results already observed in the session. Groups changes by domain.
3. Renders a standalone HTML page with a KPI strip, tabbed domain walkthroughs, a collapsible file inventory, and a verification strip. Displays it inline in T3 Code, or writes it to `$TMPDIR` elsewhere.

See [SKILL.md](SKILL.md) for full details.
