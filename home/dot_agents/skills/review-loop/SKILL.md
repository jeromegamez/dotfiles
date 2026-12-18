---
name: review-loop
description: Run a multi-round cross-model review loop with a unified quality, leanness, and risk-triggered security rubric until both sides converge or hit the round cap.
disable-model-invocation: true
---

Coordinate a structured review loop with a second agent or session until both sides agree on every material point, or the round cap is reached.

## Parameters

Infer from the user's prompt; ask only if the target or scope is unclear.

- **Scope**: uncommitted changes, branch diff against base, specific commits, or a plan/document. For branch diffs, resolve the base to its upstream ref (e.g. `origin/<base>`) when that ref exists and is ahead of the local base, and diff from `git merge-base HEAD <base-ref>` (using `git diff <merge-base>` to include uncommitted fixes across rounds, or `<merge-base>..HEAD` for committed changes only).
- **Reviewer**: a named existing session/thread if given; otherwise one fresh review delegate from a different model family than the current session with `high` reasoning effort, preferring the latest frontier versions in order: Gemini Neon, GPT/Astra, Claude Opus (use direct models, not Orchestrator planner/executor pairs). If the user explicitly requests multiple reviewers, run them in parallel in round 1 and verify fixes with one reviewer in round 2+.
  - **T3 Code**: check `orchestrator_capabilities`, pick the highest-priority enabled model, and run each round as a new `delegate_task` (`role: "review"`) with `high` reasoning in `target.options` (e.g. `thought_level: "high"`, `reasoningEffort: "high"`, or `effort: "high"`).
  - **GitHub Copilot**: run each round as a fresh review subagent via the subagent tool's `model` parameter (Copilot CLI) or a custom review agent pinned to that model (VS Code).
  - If no enabled cross-family frontier model is available, tell the user instead of silently switching.
- **Focus**: use the unified rubric below for code changes (and correctness, edge cases, and maintainability for plans/documents) unless the user narrows or overrides it. If the user asks for a `deep` or `security` review, always enable the high-risk security checks below.
- **Max rounds**: 3 by default.

## Code review rubric (round 1)

Instruct the reviewer to read callers, tests, and connected code rather than judging diff hunks in isolation, and to check:

1. **Bugs and regressions**: wrong behavior, missed boundary/edge cases, broken callers, or regressions introduced by the change.
2. **Risk and security**: injection, auth or access-control gaps, secret exposure, missing input validation, and data loss (swallowed errors, wrong write order, missing transactions). Run `git blame` on deleted checks or security-relevant code to confirm a prior bug or security fix is not being re-introduced.
3. **Scale and tests**: concurrency/load problems (races, N+1 queries, unbounded growth, unshared per-process state) judged against expected load; missing tests for risky new logic or bug fixes (one concrete test that fails on breakage, not coverage).
4. **Lean**: dead code, unused options, speculative abstractions (YAGNI), re-implementing existing repo helpers or stdlib/native features, near-duplicate logic that must change together, or functions mixing unrelated jobs. Prefer fixes that delete or simplify code. Respect explicit `shortcut:`/`ponytail:` comments unless expected load crosses the named limit.

**Signal bar**: report only discrete, actionable issues introduced by (or directly broken by) the change that the author should fix. Every finding needs `file:line`, severity (`P0`-`P3`), and a concrete failure case or simplification. Skip style nits, speculative worries, and pre-existing issues outside the diff.

### High-risk security escalation

Before round 1 (or if round 1 surfaces them), check whether the diff touches auth/access control, crypto, external or untrusted calls/inputs, value transfer, or removed validation/security checks, or whether the user asked for `deep`/`security`. When triggered, add to round 1 (in the same reviewer prompt or a parallel security reviewer):

- blast-radius check by counting callers of changed high-risk symbols,
- concrete attacker/exploit scenarios for high-risk paths,
- elevated severity for missing tests on those paths.

Skip generating a standalone report file unless the user explicitly asks for one.

## Loop

For each round (1 to max rounds):

1. **Send the exact review input.** Share the current scope, user requirements, the applicable rubric (plus high-risk escalation instructions if triggered), and (after round 1) what changed since the last round plus open disputes with reasoning. On round 2+, confine the review to verifying fixes, checking for regressions, and resolving open disputes.
2. **Evaluate every finding independently.** For each finding from the reviewer:
   - **Agree**: apply the fix locally (or update the plan).
   - **Disagree**: state the concrete reason with file/line or design evidence. Judge each point on merit; neither fold for agreement nor dismiss valid points defensively.
3. **Verify fixes before looping.** When code changed in step 2, run the relevant tests or QA checks locally before starting the next round.
4. **Check stopping condition.**
   - **Converged**: reviewer has no remaining material findings and both sides agree on any resolved points. Stop and summarize the outcome.
   - **Findings fixed or points still disputed**: start the next round with the updated state and open disagreements only.

## Round cap and escalation

If disagreements remain after the max round, stop immediately and escalate rather than looping again or picking a winner. Present each unresolved point to the user with:

- the reviewer's position,
- your position and evidence,
- the concrete decision needed.
