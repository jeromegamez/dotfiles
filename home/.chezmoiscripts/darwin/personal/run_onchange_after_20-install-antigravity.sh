#!/usr/bin/env bash

set -euo pipefail

agy_bin="$HOME/.local/bin/agy"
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

if [[ ! -x "$agy_bin" ]]; then
    export PATH="$HOME/.local/bin:$PATH"
    installer="$(mktemp "${TMPDIR:-/tmp}/antigravity-installer.XXXXXX")"
    curl -fsSL https://antigravity.google/cli/install.sh -o "$installer"
    bash "$installer" --dir "$HOME/.local/bin"
fi

"$agy_bin" --version

echo "✓ Installed Antigravity CLI"
