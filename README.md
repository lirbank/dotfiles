# Personal dotfiles

Personal skills, global instructions, settings and helper scripts for Codex and Claude Code.

## Install

Run directly with Node.js 24 or newer.

```sh
./install.ts
```

Or run with Bun.

```sh
bun install.ts
```

The installer copies the files listed in `install.ts` into your home directory. It leaves unrelated files alone. Source paths resolve relative to the installer, so you can run it from any directory. When an installed file differs from the repository copy, it shows the diff and asks whether to overwrite or keep the installed file. It never writes to the repository, so commit a change you want to keep here. Ctrl+C aborts.

After the files, the installer checks the Mac's computer name against the name in `computer-name.ts`. It changes nothing. On a mismatch it prints the `sudo scutil` commands that set the name.

To try an installation in a temporary directory, pass a destination.

```sh
./install.ts "$(mktemp -d)"
```

Keep shared skill instructions consistent between `codex/skills/` and `claude/skills/`, which use different invocation metadata.

## Scripts

The installer places `bin/up` in `~/.local/bin`. Run `up` from any folder to install the dotfiles from the main branch on GitHub, then upgrade the tools listed in `upgrade.sh`. It does not use your local checkout, so push a change before running `up`.
