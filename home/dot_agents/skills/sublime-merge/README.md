# sublime-merge

Opens Sublime Merge for the repository or directory the current thread is working in.

## How it works

1. Resolves the active repository root with `git rev-parse --show-toplevel`, falling back to `pwd`.
2. Launches `smerge` on that path, or `/opt/homebrew/bin/smerge` if `smerge` is not on `PATH`.
3. Confirms the opened path in one line.

See [SKILL.md](SKILL.md) for full details.
