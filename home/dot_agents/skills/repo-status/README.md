# repo-status

Generates a status dashboard for all unarchived, non-fork repositories across `beste` and `jeromegamez`. It covers CI status, open PRs, open issues, security alerts, latest releases, and recent activity. It is opt-in (`disable-model-invocation: true`).

## How it works

1. `scripts/fetch-status.mjs` queries GitHub GraphQL and calls `security-audit`'s `fetch-alerts.mjs` for the default owners. It outputs JSON and excludes Renovate `Dependency Dashboard` issues.
2. `scripts/render-html.mjs` turns that JSON into a self-contained HTML report with KPI cards, a Needs Attention list, PRs grouped into Human and Bot / Renovate, open issues grouped by repository, and a filterable repository table.
3. Writes the report to `/tmp/repo-status.html`, never commits it, and renders it inline when HTML preview tools are available.

See [SKILL.md](SKILL.md) for full details.
