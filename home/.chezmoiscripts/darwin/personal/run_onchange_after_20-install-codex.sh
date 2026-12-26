#!/usr/bin/env bash

set -euo pipefail

codex_bin="$HOME/.local/bin/codex"
installer=""

cleanup() {
    if [[ -n "$installer" && -f "$installer" ]]; then
        rm -f -- "$installer"
    fi
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ ! -x "$codex_bin" ]]; then
    export PATH="$HOME/.local/bin:$PATH"
    installer="$(mktemp "${TMPDIR:-/tmp}/codex-installer.XXXXXX")"
    curl -fsSL https://chatgpt.com/codex/install.sh -o "$installer"
    CODEX_NON_INTERACTIVE=1 sh "$installer"
fi

"$codex_bin" --version

echo "✓ Installed Codex CLI"
