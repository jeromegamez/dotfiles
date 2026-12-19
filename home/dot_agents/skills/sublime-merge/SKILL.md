---
name: sublime-merge
description: Open Sublime Merge for the repository or directory the current thread is working in. Use when the user asks to open Sublime Merge, smerge, or inspect git state in Sublime Merge.
---

Open Sublime Merge for the active repository or working directory:

1. Determine the target directory:
   - If this thread has been working in a specific repo (e.g. a repo under `~/Code/...` or a git worktree), use that repo's root (`git -C <dir> rev-parse --show-toplevel`).
   - Otherwise, use the current working directory's git root (`git rev-parse --show-toplevel`, falling back to `pwd`).
2. Run `smerge "<target>"` (using `/opt/homebrew/bin/smerge` if `smerge` is not in `PATH`).
3. Confirm the path that was opened in one line.
