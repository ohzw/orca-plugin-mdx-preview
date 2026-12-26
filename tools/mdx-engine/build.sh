#!/bin/sh
# Rebuilds editor/vendor/mdx-engine.js. See README.md.
# Installs in a temporary folder: Orca refuses plugin folders that contain the
# symlinks of a node_modules folder.
set -eu
cd "$(dirname "$0")"
out="$(cd ../../editor/vendor && pwd)/mdx-engine.js"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cp -R entry.js package.json bun.lock patches "$work"
cd "$work"
bun install --frozen-lockfile
bun build entry.js --production --target=browser --conditions=worker \
  --banner='// Built by tools/mdx-engine/build.sh, do not edit.' --outfile="$out"
