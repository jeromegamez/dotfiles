# release

Cuts a new release for a personal or `beste` repository. It updates `CHANGELOG.md`, commits, pushes, waits for CI if triggered, tags, and publishes a GitHub release. It is opt-in (`disable-model-invocation: true`).

## How it works

1. Checks that the repository is on its target release branch, clean, and up to date with `origin`.
2. Compares the `Unreleased` section of `CHANGELOG.md` with commits since the last tag, drafts missing user-facing entries, and prepares unwrapped GitHub release notes.
3. Waits for confirmation of the version, changelog edits, and exact release notes, because `beste` enforces immutable releases.
4. Updates `CHANGELOG.md`, commits, pushes, waits for any triggered CI run, pushes an annotated tag, and creates the GitHub release.

See [SKILL.md](SKILL.md) for full details.
