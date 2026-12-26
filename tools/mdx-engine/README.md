# MDX engine build

`editor/vendor/mdx-engine.js` is built from this folder. To change it, edit
`entry.js`, a version in `package.json` or a patch, then run:

```sh
tools/mdx-engine/build.sh
```

The versions are pinned by `bun.lock`. Bun 1.4.4 gives the committed file byte for byte.

## Patches

The tokenizers for MDX expressions and ESM ask acorn at every `}`, or at every blank
line, whether the JavaScript ends there, and every time acorn parses from the start.
The patches skip the places where acorn is certain to fail:

- `micromark-util-events-to-acorn`: `lib/lookahead.js` parses ahead once and tells which
  places can be skipped. It also finds positions with a binary search.
- `micromark-factory-mdx-expression` and `micromark-extension-mdxjs-esm`: ask it before
  they ask acorn.

The result has to stay the same as without the patches, positions and errors included.
To change a patch, run `bun install` in a copy of this folder outside the plugin (Orca
refuses plugin folders that contain `node_modules`), then `bun patch <package>`, edit, and
`bun patch --commit node_modules/<package>`. Copy `patches`, `package.json` and `bun.lock` back.

After a change to a patch or a version, run `tools/mdx-engine/verify.sh [seed] [seconds]`. It compares
the engine with and without the patches, and prints the smallest input that gives a different result.

These inputs still take the slow path, where acorn is asked at every place:

- An expression that starts with a line comment that contains `/*`, such as `{// see src/*.ts`.
- An expression or ESM block with U+2028 or U+2029 in it, or with a NUL character.
- An expression in nested block quotes and lists where the start of the next lines is not what
  `lib/lookahead.js` predicts, such as a block quote in a footnote definition.
- JavaScript that is nested so deep that acorn runs out of stack.
