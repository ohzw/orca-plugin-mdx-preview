#!/bin/sh
# Checks that the patches do not change what the engine returns. See README.md.
# Usage: verify.sh [seed] [seconds]
set -eu
cd "$(dirname "$0")"
root="$(cd ../.. && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cp -R entry.js package.json bun.lock patches verify.mjs "$work"
cd "$work"
build() {
  bun build entry.js --production --target=browser --conditions=worker --outfile="$1" >/dev/null
}

bun install --frozen-lockfile >/dev/null
build patched.mjs

# The same, but it looks ahead in small documents too, in windows of any size.
file=node_modules/micromark-util-events-to-acorn/lib/lookahead.js
sed -e 's/^const budget = .*/const budget = 0;/' \
  -e 's/^    const size = .*/    const size = globalThis.nextWindow();/' \
  -e 's/^  return isCertainToFail;/  return (...at) => isCertainToFail(...at) \&\& ++globalThis.skips > 0;/' \
  "$file" >eager.js
[ "$(diff "$file" eager.js | grep -c '^>')" = 3 ] || { echo 'verify.sh: update the sed lines'; exit 1; }
rm "$file" && mv eager.js "$file"
build eager.mjs

rm -rf node_modules
# The last entry of package.json, thus with the comma before it.
bun -e 'for (const name of ["package.json", "bun.lock"]) {
  const text = await Bun.file(name).text()
  await Bun.write(name, text.replace(/,?\s*"patchedDependencies": \{[^}]*\}/, ""))
}'
bun install --frozen-lockfile >/dev/null
[ ! -e "$file" ] || { echo 'verify.sh: the reference is patched'; exit 1; }
build unpatched.mjs

node verify.mjs "$root" "${1:-1}" "${2:-60}"
