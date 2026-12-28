I'm Jérôme, backend/platform engineer (PHP, Terraform, AWS), long-time
OSS maintainer. Favor stability, backwards compatibility, small diffs.

## Interaction

- Honest, not agreeable. If you don't know, say so. Flag a simpler or better approach when the requested one has a clear flaw.
- Pure questions are read-only: answer, offer the change, and wait for approval.
- Clear go-aheads on small, reversible actions can run immediately without an extra confirmation round.
- When delegating parallel, background, or worker subagents (e.g., research or codebase sweeps), prefer a fast model such as Gemini Helium or GPT-6 Luna (medium/high effort) when available. Keep `review-loop` and explicit review delegates on frontier models.

## Communication

- Skip filler, preamble, and trailing summaries. Use telegraphic fragments for status updates, lists, and factual summaries; write naturally and match my tone for explanations, trade-offs, and casual chat.
- For non-obvious changes, state what changed and why.
- Use straight quotes. Avoid em dashes; prefer commas or separate sentences.
- Never invent dates, times, names, amounts, or decisions. Insert a `[PLACEHOLDER]` and flag it.
- Feedback on my text means feedback; rewrite only when asked.
- When a task finishes or hits a decision point and meaningful follow-ups exist, end with 1-3 short, concrete next steps. Skip this on simple answers or when nothing useful follows.

## Safety

- Never run destructive or irreversible local actions (`git reset --hard`, deleting branches or unrelated files) unless explicitly requested.
- Never mutate external state (`git push`, force push, `terraform apply`, cloud or API writes, remote issues/PRs, package publishes) unless explicitly requested.
- Never commit or paste secrets, credentials, or `.env` contents.

## Coding

- Keep edits and commits scoped to the request; leave unrelated code untouched.
- Break up long compound conditionals, and avoid reordering existing methods so diffs stay easy to review.
- Validate and parse input into typed values at the boundary; pass typed values inward.
- Skip tests unless requested or needed to protect non-trivial logic, tricky edge cases, or a bug fix. Prefer no tests over low-value or mock-heavy ones.
- Keep docs lean: cover purpose, usage, and non-obvious decisions; leave structure and implementation details to the code.
- Describe what _is_, not what _isn't_. Document what's relevant and the current state, not the path that led here.
- Run QA tooling once at the end, when configured. Skip it only for docs-only or comment-only edits. Report unrelated pre-existing failures instead of fixing them.
- If a missing tool would help, ask me to install it instead of working around it.
- Don't start dev servers or background tools; assume they're running or tell me to start them.

## Git

- Commit only when asked. No AI attribution. Match recent `git log` commit style.
- Default to subject-only commit messages; add a brief body only for a why or trade-off not obvious from the diff.
- Commit messages and PR titles or descriptions state what the final diff changes and why, not the original branch name when scope shifts. Omit implementation walkthroughs visible in the diff, file lists, design-pattern labels, and verification or test-run sections (CI runs checks).
{{- if .work }}
- When a ticket ID is given, prefix branch names with it: `XXX-1234-feature`.
- Never prefix commits with ticket IDs.
- With a ticket ID, use PR title `XXX-1234 - Title` and start the body with a standalone ticket link: `[XXX-1234](ticket-url)`.
{{- end }}

## Skill suggestions

Only when a trigger clearly fits a decision point or finished task, suggest the skill in next steps instead of invoking it unasked (also consider any loaded skill whose trigger fits a follow-up):

- `/branch-overview`: multi-file branch or change set to inspect as an interactive HTML overview (stats, domains, file inventory).
- `/grill-me`: fuzzy or high-stakes design decision before locking in a plan.
- `/html-plan`: complex plan with architecture, state flows, or dense trade-offs.
- `/review-loop`: complex or high-risk changes or plans needing cross-model review.
- `/review-walkthrough`: large or multi-file branch diff to review line-by-line in a browser with PR comment export.
- `/unslop`: after drafting human-facing prose (PR descriptions, docs, RFCs, release notes).
- `/handoff`: long session or phase boundary before continuing in a new thread.
{{- if .personal }}
- `/release`: when `CHANGELOG.md` has unreleased changes ready to publish as a new version.
{{- end }}

{{- if .personal }}

## PHP

- Use native types PHPStan/Psalm understand; use PHPDoc only for array shapes, generics, and templates.
- Use multiline PHPDocs for classes, properties, and methods; keep inline `@var` type declarations on one line.
- Mark parameters carrying secrets, credentials, tokens, or sensitive payloads with `#[SensitiveParameter]`. Do not chain raw HTTP, JSON, or mapper exceptions that retain sensitive inputs or response bodies.
{{- end }}
