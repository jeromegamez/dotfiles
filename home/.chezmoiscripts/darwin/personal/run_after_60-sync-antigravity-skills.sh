#!/usr/bin/env bash

set -euo pipefail
shopt -s nullglob

target_dir="$HOME/.gemini/config/skills"
shared_dir="$HOME/.agents/skills"
pi_ponytail_dir="$HOME/.pi/agent/npm/node_modules/@dietrichgebert/ponytail/skills"
copilot_ponytail_dir="$HOME/.copilot/installed-plugins/ponytail/ponytail/skills"

is_managed_target() {
    case "$1" in
        "$shared_dir"/* | "$pi_ponytail_dir"/* | "$copilot_ponytail_dir"/*)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

if [[ -L "$target_dir" ]]; then
    target_link="$(readlink "$target_dir")"
    case "$target_link" in
        "../../.agents/skills" | "$shared_dir")
            rm -- "$target_dir"
            ;;
        *)
            echo "Refusing to replace unfamiliar symlink at $target_dir -> $target_link" >&2
            exit 1
            ;;
    esac
fi
mkdir -p "$target_dir"

source_dirs=()
if [[ -d "$shared_dir" ]]; then
    source_dirs+=("$shared_dir")
fi
if [[ -d "$pi_ponytail_dir" ]]; then
    source_dirs+=("$pi_ponytail_dir")
elif [[ -d "$copilot_ponytail_dir" ]]; then
    source_dirs+=("$copilot_ponytail_dir")
fi

desired_names="|"

if ((${#source_dirs[@]} > 0)); then
    for source_dir in "${source_dirs[@]}"; do
        for skill_dir in "$source_dir"/*; do
            if [[ ! -d "$skill_dir" || ! -f "$skill_dir/SKILL.md" ]]; then
                continue
            fi

            skill_name="${skill_dir##*/}"
            if [[ "$desired_names" == *"|$skill_name|"* ]]; then
                continue
            fi
            desired_names="${desired_names}${skill_name}|"

            link_path="$target_dir/$skill_name"
            if [[ -L "$link_path" ]]; then
                existing_target="$(readlink "$link_path")"
                if ! is_managed_target "$existing_target"; then
                    continue
                fi
                if [[ "$existing_target" != "$skill_dir" ]]; then
                    ln -sfn "$skill_dir" "$link_path"
                fi
            elif [[ -e "$link_path" ]]; then
                continue
            else
                ln -sfn "$skill_dir" "$link_path"
            fi
        done
    done
fi

for existing in "$target_dir"/*; do
    if [[ ! -L "$existing" ]]; then
        continue
    fi

    existing_name="${existing##*/}"
    existing_target="$(readlink "$existing")"
    if ! is_managed_target "$existing_target"; then
        continue
    fi

    if [[ ! -e "$existing" || "$desired_names" != *"|$existing_name|"* ]]; then
        rm -- "$existing"
    fi
done
