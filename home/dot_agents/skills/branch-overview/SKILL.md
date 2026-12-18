---
name: branch-overview
description: Present a branch or change set as an interactive HTML overview with stats, domain summaries, file inventory, and verification status.
disable-model-invocation: true
---

Turn a branch or change set into a concise, interactive HTML overview for human review.

## Scope (read-only)

Resolve the target without changing branches, resetting the checkout, or editing repo files:

- **Explicit target**: if the user names a branch, commit range (e.g. `HEAD~5..HEAD`), or PR, inspect that target.
- **Feature branch**: resolve the default branch from `git symbolic-ref --quiet --short refs/remotes/origin/HEAD` (or the configured remote equivalent), prefer its upstream ref (`origin/<base>`) when it exists and is ahead of local `<base>`, and inspect changes from `git merge-base HEAD <base-ref>` including uncommitted edits and untracked files (note what is committed vs. uncommitted).
- **Default branch with local edits**: inspect `git diff HEAD` and untracked files.
- **Clean checkout with no commits ahead of base and no explicit target**: stop and report that there are no changes to summarize.

## Content and accuracy

Collect exact file statuses (`ADD`, `MOD`, `DEL`, rename) and `+/-` counts from `git diff --numstat` (plus line counts for untracked files). Read changed files and key callers as needed to group changes by domain and surface non-obvious edge cases. Keep the run read-only; skip running tests or installs unless asked.

Include only sections supported by real data from git or checks already observed in the session:

- **KPI strip** (2-4 cards): files changed, net LOC delta, and any measured before/after metrics (runtime, coverage, mutation score).
- **Comparison chart** (only when measured before/after or per-domain numbers exist): horizontal bar rows with before/after tracks and tabular monospace deltas.
- **Tabbed domain walkthrough**: one tab per domain/area, with concise bullets on what changed and why, a "Review focus" callout when edge cases or behavioral subtleties deserve attention, and that domain's file table (`ADD`/`MOD`/`DEL` badge, path, `+/-` counts).
- **Collapsible full file inventory**: `<details>` with status filter buttons and the complete file table.
- **Verification strip**: status pills for checks actually run in this session (pass/warn), plus notable unchecked items when relevant.

Keep controls (tabs, filters, collapsibles) keyboard-operable and compatible with `prefers-reduced-motion`.

## Delivery by harness

- **T3 Code** (when `html_preview` and `html_render` are available):
  1. Write one self-contained HTML document using T3's theme CSS variables (`--background`, `--foreground`, `--muted-foreground`, `--card`, `--secondary`, `--code-background`, `--border`, `--primary`, `--primary-foreground`, `--accent-surface`, `--warning`, `--warning-surface`, `--success`, `--destructive`, `--destructive-surface`, `--info`, `--chart-1`..`--chart-6`, `--radius`, `--font-sans`, `--font-mono`). Leave `html` and `body` transparent with no outer card, outer border, side padding, `vh` units, or `height: 100%`.
  2. Verify with `html_preview` at a narrow chat width (e.g. `728`) and fix any clipping, overflow, contrast, or console issues.
  3. Present inline with `html_render` using the measured `contentHeight`.
- **GitHub Copilot and other harnesses**:
  1. Write one responsive, self-contained `.html` file with inline CSS/JS and `prefers-color-scheme` light/dark support to `$TMPDIR` (outside the repo unless asked).
  2. Verify layout when browser tools are available and return the absolute file path.

## Completion check

Before finishing, verify that every changed file in scope appears in both the full file inventory and a domain tab, every number matches `git diff --numstat` or observed tool output, and all interactive tabs, filters, and collapsibles render cleanly without clipping or console errors.
