# memory

Manages cross-session memory notes stored in `~/Code/home-repo/memory/` across conversations.

## How it works

- `MEMORY.md` is a short index that points to small topic Markdown files.
- Recall reads the index first and opens only the relevant topic file or files.
- Remember and update add concise, dated, factual entries without secrets and replace outdated facts.
- Forget and prune remove stale entries and delete empty topic files along with their index lines.

See [SKILL.md](SKILL.md) for full details.
