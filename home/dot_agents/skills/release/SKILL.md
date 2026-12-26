---
name: release
description: "Cut a new release for a personal or beste repository: update CHANGELOG.md, commit, push, wait for CI if triggered, create and push an annotated tag, and publish a GitHub release from the changelog section."
disable-model-invocation: true
---

# Release

Cut a new release for a personal or `beste` repository.

## Pre-flight

1. Verify the target repo is on its target release branch (e.g. the default branch such as `main` or a version branch like `5.x`), has a clean working tree, and is up to date with `origin/<branch>`.
2. Read `CHANGELOG.md` and compare `## Unreleased` against `git log <latest-tag>..HEAD` (or all commits if no tag exists). Draft any missing user-facing runtime changes or missing PR/issue links matching the repo's changelog format; omit docs, tests, CI, and internal refactors that do not affect users directly. Stop if there are no unreleased entries and no user-facing commits since the latest tag.
3. Prepare the GitHub release notes from the resulting release section body: unwrap soft-wrapped continuation lines inside paragraphs and list items into single lines (joining with a single space while preserving blank lines, headings, nested list items, and fenced code blocks), because GitHub Releases renders single newlines as hard `<br>` breaks. Leave `CHANGELOG.md` wrapped as is. Confirm the target version `x.y.z`, any proposed `CHANGELOG.md` additions/edits, and the exact release notes with the user before making any commits, tags, or releases. The `beste` GitHub organization enforces immutable releases, so mistakes cannot be edited or deleted after publishing.

## Steps

1. **Update `CHANGELOG.md`**: apply any confirmed changelog additions/edits and insert `## x.y.z - YYYY-MM-DD` (today's UTC/local date) below `## Unreleased`, keeping `## Unreleased` at the top with a blank line between them.
2. **Commit**:
   ```bash
   git add CHANGELOG.md
   git commit -m "Release x.y.z"
   ```
3. **Push**:
   ```bash
   git push origin HEAD
   ```
4. **Wait for CI (if triggered)**: check `gh run list --commit "$(git rev-parse HEAD)" --limit 5`. If a workflow run started for the release commit, wait for it to succeed (`gh run watch`) before tagging. If no workflow was triggered (e.g. `paths:` filters exclude `CHANGELOG.md`), continue.
5. **Create and push annotated tag**:
   ```bash
   git tag -a x.y.z -m "Release x.y.z"
   git push origin x.y.z
   ```
6. **Publish GitHub release**: pass the exact confirmed release notes without shell interpolation (never `--generate-notes`, and never `--notes "..."` because backticks, `$`, and quotes in Markdown expand in the shell). Use `--notes-file -` with a single-quoted heredoc (choosing a delimiter that does not appear in the notes) or write the confirmed text to a private temporary file (`mktemp`) and pass `--notes-file`:
   ```bash
   gh release create x.y.z --title "x.y.z" --notes-file - <<'RELEASE_NOTES'
   <confirmed release notes>
   RELEASE_NOTES
   ```
7. Report the published release URL.
