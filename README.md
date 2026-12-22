# MDX Preview for Orca

An AST-based, sandboxed, read-only `.mdx` previewer plugin for Orca.

## Features

- **Zero `eval` & Zero External Network**: Parses MDX, GFM, YAML frontmatter, and syntax highlighting locally via a bundled ESM engine (`unified`, `remark-parse`, `remark-mdx`, `remark-gfm`, `remark-frontmatter`, `yaml`, `lowlight`).
- **Read-Only Live Sync**: Opens `.mdx` files in preview mode by default (with instant switching to **Source** in the tab header) and tracks external edits via `orca.document.session()` without ever writing back to disk.
- **YAML Frontmatter Card**: Displays title, description, dates, author, tags, and custom fields in a compact metadata header.
- **Collapsible Imports / Exports Bar**: Keeps static ESM statements out of the reading flow with an expandable count badge.
- **Built-in Documentation Components**: `<Callout>` / `<Admonition>` / `<Note>` / `<Tip>` / `<Warning>` / `<Caution>` / `<Info>` / `<Danger>`, interactive `<Tabs>` / `<Tab>` / `<TabItem>`, `<Steps>` / `<Step>`, `<Cards>` / `<Card>`, `<Details>` / `<Accordion>`, `<Badge>`, `<Tag>`, and `<Kbd>`.
- **Unknown JSX, `frontmatter.*` & Inline SVG**: Renders arbitrary custom JSX components as tidy cards with explicit AST-preview hints, formatted props, and recursively rendered Markdown children; statically resolves safe `frontmatter.*` paths without `eval` while showing other `{...}` expressions as non-evaluated chips; supports sanitized standard inline `<svg>` diagrams.
- **Safe Links & Image Placeholders**: Opens `http(s)` links through `orca.shell.openExternal` on click, scrolls `#anchor` links in-page, strips dangerous schemes/tags/event attributes, and renders clean placeholders for offline/relative images.
- **Graceful Parse Fallback**: Unclosed JSX tags or mid-edit syntax errors display a diagnostic banner with line/column info while falling back to GFM Markdown rendering.
- **Orca-Native Styling**: Adapts automatically to Orca's light/dark themes (`--orca-*` variables) and editor typography settings (`editor.readTypography` / `editor.typography.changed`).

## Development & Verification

```sh
orca plugin validate . --json
orca plugin check . --json
orca plugin test . --json
orca plugin dev load . --json
```
