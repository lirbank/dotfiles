#!/bin/sh
# Upgrade the tools installed outside of package.json.
# This script only upgrades. It does not install a missing tool, so on a new Mac
# every tool it calls has to be installed by hand first. Something we should fix.
set -eu

bun upgrade
claude update
codex update
pnpm self-update
npm install --global --allow-scripts=workerd cf@latest
brew update
brew upgrade --yes
# gh itself is installed with Homebrew, so brew upgrade above keeps it current.
# gh exits 0 with a warning when the extension is already installed.
gh extension install github/gh-stack
gh extension upgrade gh-stack
