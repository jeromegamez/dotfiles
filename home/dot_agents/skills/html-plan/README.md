# html-plan

Turns a plan, rollout, or architecture into an interactive HTML page with diagrams and collapsible sections where they help. It is opt-in (`disable-model-invocation: true`).

## How it works

1. Preserves the source plan's scope, ordering, and terms. Separates accepted decisions from assumptions and open questions.
2. Adds tables, HTML/CSS or SVG diagrams, and keyboard-operable controls only where they clarify structure.
3. Renders a self-contained HTML document. Displays it inline in T3 Code via `html_preview` and `html_render`, or writes it to `$TMPDIR` in other tools.

See [SKILL.md](SKILL.md) for full details.
