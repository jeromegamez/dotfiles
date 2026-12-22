# security-audit

Fetches and triages open GitHub security findings across `beste` and `jeromegamez` repositories. It covers security advisories, secret scanning, Dependabot alerts, and code scanning findings. It is opt-in (`disable-model-invocation: true`).

## How it works

1. `scripts/fetch-alerts.mjs` collects open alerts across all `beste` and non-archived `jeromegamez` repositories, or only the `owner/repo` arguments passed to it.
2. Summarizes advisories and secret scanning first, then groups Dependabot and code scanning findings for bulk fixes.
3. Waits for user approval before changing repositories or dismissing alerts, and lists common remediation patterns.

See [SKILL.md](SKILL.md) for full details.
