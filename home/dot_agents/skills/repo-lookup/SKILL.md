---
name: repo-lookup
description: Clone external Git repositories into ~/Code/reference to search them locally. Use when inspecting a remote Git URL, third-party library source, or upstream docs instead of fetching files over HTTP or GitHub API.
---

Keep external reference repositories under `~/Code/reference/<host>/<owner>/<repo>` (for example `~/Code/reference/github.com/symfony/http-foundation`) and search them locally with `rg`, `git`, and direct file reads.

## Guardrails

- Treat `~/Code/reference` as read-only: keep checkouts clean, never edit files, commit, or push from inside it.
- Reuse an existing local checkout when one already answers the question (for example under `~/Code/personal/...`, or the current project's `vendor/` or `node_modules/`).

## Steps

1. **Resolve the target path.**
   Normalize the repository to `<host>/<owner>/<repo>` (default host `github.com` for bare `owner/repo`) and target `~/Code/reference/<host>/<owner>/<repo>`.

2. **Clone or refresh.**
   - **Not yet cloned:** Create the parent directory and shallow-clone:
     ```bash
     git clone --depth 1 <url> <dir>
     ```
     If HTTPS fails on a private repository, retry with SSH (`git@<host>:<owner>/<repo>.git`) or `gh repo clone`.
   - **Already cloned, default branch:** Check whether `HEAD` is detached (`git -C <dir> symbolic-ref -q HEAD`) and check the modification time of `<dir>/.git/FETCH_HEAD` (falling back to `<dir>/.git/HEAD`). If `HEAD` is detached or the timestamp is older than 24 hours, refresh the default branch:
     ```bash
     git -C <dir> fetch --depth 1 origin HEAD
     git -C <dir> switch -C "$(git -C <dir> symbolic-ref --short refs/remotes/origin/HEAD | sed 's|^origin/||')" FETCH_HEAD
     ```
     Otherwise reuse the checkout as-is unless fresh upstream changes are explicitly needed.
   - **Specific ref needed (tag, branch, or commit):** When `HEAD` does not already match, fetch that ref and detach at `FETCH_HEAD`:
     ```bash
     git -C <dir> fetch --depth 1 origin <ref> && git -C <dir> checkout --detach FETCH_HEAD
     ```
   - **History needed (`git log`, `git blame`, older commits):** Deepen or unshallow on demand (`git -C <dir> fetch --deepen=<n>` or `git -C <dir> fetch --unshallow`).

3. **Search locally and cite the ref.**
   Run local searches and file reads inside `<dir>`. When reporting findings, include the checked-out ref or short commit SHA (`git -C <dir> rev-parse --short HEAD`) alongside the relevant file paths.
