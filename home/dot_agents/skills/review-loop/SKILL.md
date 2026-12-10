---
name: review-loop
description: Run a multi-round review loop with a second agent or session until both converge or hit the round cap.
disable-model-invocation: true
---

Coordinate a structured review loop with a second agent or session until both sides agree on every material point, or the round cap is reached.

## Parameters

Infer from the user's prompt; ask only if the target or scope is unclear.

- **Scope**: uncommitted changes, branch diff against base, specific commits, or a plan/document.
- **Reviewer**: a named existing session/thread if given; otherwise one fresh review delegate from a different model family than the current session with `high` reasoning effort, preferring frontier models in order: Claude Opus, Gemini Neon/Carbon, GPT/Sol. If the user explicitly requests multiple reviewers, run them in parallel in round 1 and verify fixes with one reviewer in round 2+.
  - **T3 Code**: check `orchestrator_capabilities`, pick the highest-priority enabled model, and run each round as a new `delegate_task` (`role: "review"`) with `high` reasoning in `target.options` (e.g. `thought_level: "high"` or `effort: "high"`).
  - **GitHub Copilot**: run each round as a fresh review subagent via the subagent tool's `model` parameter (Copilot CLI) or a custom review agent pinned to that model (VS Code).
  - If no enabled cross-family frontier model is available, tell the user instead of silently switching.
- **Focus**: correctness, regressions, and maintainability unless the user specifies another focus.
- **Max rounds**: 3 by default.

## Loop

For each round (1 to max rounds):

1. **Send the exact review input.** Share the current scope, user requirements, and (after round 1) what changed since the last round plus open disputes with reasoning. Instruct the reviewer to check callers and connected code for code changes, report only material issues with file/line and a concrete failure case, and on round 2+ confine the review to verifying fixes, checking for regressions, and resolving open disputes.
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
