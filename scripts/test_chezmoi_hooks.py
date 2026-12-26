#!/usr/bin/env python3

from __future__ import annotations

import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
HOME_SOURCE = REPO_ROOT / "home"


def render_template(
    rel_path: str, data: dict[str, object], *, init: bool = False
) -> subprocess.CompletedProcess[str]:
    template_path = REPO_ROOT / rel_path
    cmd = [
        "chezmoi",
        "execute-template",
        "--config",
        "/dev/null",
        "--config-format",
        "toml",
        "--source",
        str(HOME_SOURCE),
        "--override-data",
        json.dumps(data),
    ]
    if init:
        cmd.append("--init")
    return subprocess.run(
        cmd,
        input=template_path.read_text(encoding="utf-8"),
        text=True,
        capture_output=True,
        check=False,
    )


def write_executable(path: Path, content: str) -> None:
    path.write_text(content, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


class ChezmoiHooksTests(unittest.TestCase):
    def test_chezmoi_toml_work_profile_does_not_require_github_rate_limit_token(self) -> None:
        work_data = {
            "profile": "work",
            "email": "me@work.example",
            "workGitSigningPublicKey": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKeyForTemplateRenderingOnly",
            "onepasswordAccount": "work.1password.com",
        }
        result = render_template("home/.chezmoi.toml.tmpl", work_data, init=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('profile = "work"', result.stdout)
        self.assertNotIn("githubRateLimitTokenReference", result.stdout)

    def test_chezmoi_toml_rejects_shell_metacharacters_in_onepassword_account(self) -> None:
        work_data = {
            "profile": "work",
            "email": "me@work.example",
            "workGitSigningPublicKey": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKeyForTemplateRenderingOnly",
            "onepasswordAccount": "team$REGION",
        }
        result = render_template("home/.chezmoi.toml.tmpl", work_data, init=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("shell metacharacters", result.stderr)

    def test_ssh_agent_hook_quotes_account_and_runs_without_jq(self) -> None:
        rendered = render_template(
            "home/.chezmoiscripts/run_before_10-configure-ssh-agent.sh.tmpl",
            {
                "profile": "work",
                "work": True,
                "personal": False,
                "onepasswordAccount": "team$REGION",
                "homebrewPrefix": "/nonexistent-homebrew",
            },
        )
        self.assertEqual(rendered.returncode, 0, rendered.stderr)
        self.assertIn("printf -v account '%s' 'team$REGION'", rendered.stdout)

        # Run end-to-end with two accounts and no jq on PATH.
        rendered_run = render_template(
            "home/.chezmoiscripts/run_before_10-configure-ssh-agent.sh.tmpl",
            {
                "profile": "work",
                "work": True,
                "personal": False,
                "onepasswordAccount": "work.1password.com",
                "homebrewPrefix": "/nonexistent-homebrew",
            },
        )
        self.assertEqual(rendered_run.returncode, 0, rendered_run.stderr)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            fake_home = tmp_path / "home"
            fake_bin = tmp_path / "bin"
            fake_home.mkdir()
            fake_bin.mkdir()

            accounts = [
                {
                    "account_uuid": "AAAAAAAAAAAAAAAAAAAAAAAAAA",
                    "url": "personal.1password.com",
                },
                {
                    "account_uuid": "BBBBBBBBBBBBBBBBBBBBBBBBBB",
                    "url": "https://work.1password.com",
                },
            ]
            write_executable(
                fake_bin / "op",
                "#!/bin/sh\n"
                f"printf '%s\\n' '{json.dumps(accounts)}'\n",
            )
            # Symlink only python3 and minimal POSIX utilities (no jq).
            (fake_bin / "python3").symlink_to(sys.executable)
            for tool in ("install", "mktemp", "chmod", "cmp", "rm", "mv"):
                tool_path = Path("/usr/bin") / tool
                if not tool_path.exists():
                    tool_path = Path("/bin") / tool
                (fake_bin / tool).symlink_to(tool_path)

            script_path = tmp_path / "run_before.sh"
            write_executable(script_path, rendered_run.stdout)

            env = {
                "HOME": str(fake_home),
                "PATH": str(fake_bin),
                "TMPDIR": str(tmp_path),
            }
            res = subprocess.run(
                ["/bin/bash", str(script_path)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            agent_toml = (fake_home / ".config/1Password/ssh/agent.toml").read_text(
                encoding="utf-8"
            )
            self.assertIn('account = "BBBBBBBBBBBBBBBBBBBBBBBBBB"', agent_toml)
            self.assertIn('vault = "Employee"', agent_toml)

            # Removing op must fail explicitly instead of silently succeeding.
            (fake_bin / "op").unlink()
            res_missing = subprocess.run(
                ["/bin/bash", str(script_path)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(res_missing.returncode, 0)
            self.assertIn("missing required command(s): op", res_missing.stderr)

            # Directory (or symlink to directory) at agent.toml must fail explicitly.
            (fake_bin / "op").write_text(
                "#!/bin/sh\n" f"printf '%s\\n' '{json.dumps(accounts)}'\n",
                encoding="utf-8",
            )
            (fake_bin / "op").chmod(0o755)
            agent_path = fake_home / ".config/1Password/ssh/agent.toml"
            agent_path.unlink()
            agent_path.mkdir()
            res_dir = subprocess.run(
                ["/bin/bash", str(script_path)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(res_dir.returncode, 0)
            self.assertIn("is a directory", res_dir.stderr)

            # Symlink to directory at agent.toml must also fail explicitly.
            agent_path.rmdir()
            other_dir = tmp_path / "other-dir"
            other_dir.mkdir()
            agent_path.symlink_to(other_dir)
            res_dir_link = subprocess.run(
                ["/bin/bash", str(script_path)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(res_dir_link.returncode, 0)
            self.assertIn("is a directory", res_dir_link.stderr)

    def test_pi_modify_settings_defaults_to_ask_and_preserves_never(self) -> None:
        base_data = {
            "profile": "personal",
            "personal": True,
            "work": False,
        }

        for stdin_obj, expected in [
            ({}, "ask"),
            ({"defaultProjectTrust": "always", "packages": []}, "ask"),
            ({"defaultProjectTrust": "never", "packages": []}, "never"),
        ]:
            with self.subTest(stdin=stdin_obj):
                result = render_template(
                    "home/private_dot_pi/agent/modify_private_settings.json",
                    {**base_data, "chezmoi": {"stdin": json.dumps(stdin_obj)}},
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                parsed = json.loads(result.stdout)
                self.assertEqual(parsed["defaultProjectTrust"], expected)

    def test_sudo_hook_refuses_to_overwrite_custom_pam_config(self) -> None:
        src = (
            HOME_SOURCE
            / ".chezmoiscripts/darwin/personal/run_onchange_before_20-configure-sudo.sh"
        ).read_text(encoding="utf-8")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            target = tmp_path / "sudo_local"
            custom_content = "auth       required       pam_custom.so\n"
            target.write_text(custom_content, encoding="utf-8")

            fake_bin = tmp_path / "bin"
            fake_bin.mkdir()
            sudo_log = tmp_path / "sudo.log"
            write_executable(
                fake_bin / "sudo",
                f"#!/bin/sh\nprintf '%s\\n' \"$*\" >> '{sudo_log}'\nexit 0\n",
            )

            test_script = tmp_path / "configure-sudo.sh"
            patched = src.replace('pam_target="/etc/pam.d/sudo_local"', f'pam_target="{target}"')
            write_executable(test_script, patched)

            env = dict(os.environ)
            env["PATH"] = f"{fake_bin}:{env.get('PATH', '')}"
            res = subprocess.run(
                ["bash", str(test_script)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(res.returncode, 0)
            self.assertIn("Refusing to overwrite existing unmanaged", res.stderr)
            self.assertEqual(target.read_text(encoding="utf-8"), custom_content)
            self.assertFalse(sudo_log.exists())

    def test_agent_addons_installs_pinned_pi_sources_from_settings(self) -> None:
        rendered = render_template(
            "home/.chezmoiscripts/darwin/personal/run_onchange_after_50-install-agent-addons.sh.tmpl",
            {
                "profile": "personal",
                "personal": True,
                "work": False,
                "homebrewPrefix": "/opt/homebrew",
                "agentAddons": {
                    "pi": {
                        "packages": [
                            "npm:pi-web-access",
                            "npm:@dietrichgebert/ponytail",
                        ]
                    },
                    "codex": {"marketplaces": []},
                    "copilot": {"marketplaces": []},
                },
            },
        )
        self.assertEqual(rendered.returncode, 0, rendered.stderr)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            fake_home = tmp_path / "home"
            bin_dir = fake_home / ".local/bin"
            pi_dir = fake_home / ".pi/agent"
            (pi_dir / "bin").mkdir(parents=True)
            bin_dir.mkdir(parents=True)

            install_log = tmp_path / "pi-install.log"
            write_executable(
                bin_dir / "pi",
                f"#!/bin/sh\nprintf '%s\\n' \"$*\" >> '{install_log}'\n",
            )
            write_executable(pi_dir / "bin/pi", "#!/bin/sh\nexit 0\n")
            (pi_dir / "settings.json").write_text(
                json.dumps(
                    {
                        "packages": [
                            "npm:pi-web-access@1.2.3",
                            {
                                "source": "npm:@dietrichgebert/ponytail@2.0.0",
                                "skills": ["ponytail"],
                            },
                        ]
                    }
                ),
                encoding="utf-8",
            )

            script_path = tmp_path / "install-addons.sh"
            write_executable(script_path, rendered.stdout)

            env = dict(os.environ)
            env["HOME"] = str(fake_home)
            env["XDG_BIN_DIR"] = str(bin_dir)
            res = subprocess.run(
                ["bash", str(script_path)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            lines = install_log.read_text(encoding="utf-8").splitlines()
            self.assertEqual(
                lines,
                [
                    "install npm:pi-web-access@1.2.3",
                    "install npm:@dietrichgebert/ponytail@2.0.0",
                ],
            )

    def test_antigravity_sync_preserves_unrelated_live_and_dangling_symlinks(self) -> None:
        script = (
            HOME_SOURCE
            / ".chezmoiscripts/darwin/personal/run_after_60-sync-antigravity-skills.sh"
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            fake_home = tmp_path / "home"
            target_dir = fake_home / ".gemini/config/skills"
            shared_skill = fake_home / ".agents/skills/my-skill"
            custom_skill = tmp_path / "external-skill"
            target_dir.mkdir(parents=True)
            shared_skill.mkdir(parents=True)
            custom_skill.mkdir(parents=True)
            (shared_skill / "SKILL.md").write_text("# managed\n", encoding="utf-8")

            # Unrelated live symlink with colliding name must not be overwritten.
            (target_dir / "my-skill").symlink_to(custom_skill)
            # Unrelated dangling symlink must not be deleted.
            (target_dir / "dangling-external").symlink_to(tmp_path / "unmounted-volume/skill")
            # Stale managed dangling symlink must be deleted.
            (target_dir / "stale-managed").symlink_to(fake_home / ".agents/skills/removed-skill")

            env = dict(os.environ)
            env["HOME"] = str(fake_home)
            res = subprocess.run(
                ["bash", str(script)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            self.assertEqual(os.readlink(target_dir / "my-skill"), str(custom_skill))
            self.assertTrue((target_dir / "dangling-external").is_symlink())
            self.assertFalse((target_dir / "stale-managed").is_symlink())

    def test_antigravity_sync_refuses_unfamiliar_target_dir_symlink(self) -> None:
        script = (
            HOME_SOURCE
            / ".chezmoiscripts/darwin/personal/run_after_60-sync-antigravity-skills.sh"
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            fake_home = tmp_path / "home"
            config_dir = fake_home / ".gemini/config"
            custom_skills = tmp_path / "custom-skills"
            config_dir.mkdir(parents=True)
            custom_skills.mkdir()
            target_dir = config_dir / "skills"
            target_dir.symlink_to(custom_skills)

            env = dict(os.environ)
            env["HOME"] = str(fake_home)
            res = subprocess.run(
                ["bash", str(script)],
                env=env,
                text=True,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(res.returncode, 0)
            self.assertIn("Refusing to replace unfamiliar symlink", res.stderr)
            self.assertEqual(os.readlink(target_dir), str(custom_skills))


if __name__ == "__main__":
    unittest.main()
