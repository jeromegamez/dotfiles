# repo-lookup

Clones external Git repositories into `~/Code/reference` so third-party source and upstream docs can be searched locally instead of fetched over HTTP or the GitHub API.

## How it works

1. Normalizes the target path to `~/Code/reference/<host>/<owner>/<repo>` and reuses existing local checkouts when available.
2. Creates a shallow clone if missing, refreshes the default branch when detached or older than 24 hours, or fetches a specific ref or history on demand.
3. Treats `~/Code/reference` as read-only and cites the checked-out ref or short SHA with search findings.

See [SKILL.md](SKILL.md) for full details.
