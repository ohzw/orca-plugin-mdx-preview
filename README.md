# orca-plugin-mdx-preview

An AST-based, sandboxed, read-only `.mdx` previewer plugin (**MDX Preview**) for [Orca](https://github.com/stablyai/orca).

Repository: <https://github.com/ohzw/orca-plugin-mdx-preview>

## Features

- **Zero `eval` & Zero External Network**: Parses MDX, GFM, YAML frontmatter, and syntax highlighting locally via a bundled ESM engine (`unified`, `remark-parse`, `remark-mdx`, `remark-gfm`, `remark-frontmatter`, `yaml`, `lowlight`).
- **Read-Only Live Sync**: Opens `.mdx` files in preview mode by default (with instant switching to **Source** in the tab header) and tracks external edits via `orca.document.session()` without ever writing back to disk.
- **YAML Frontmatter Card**: Displays title, description, dates, author, tags, and custom fields in a compact metadata header.
- **Collapsible Imports / Exports Bar**: Keeps static ESM statements out of the reading flow with an expandable count badge.
- **Built-in Documentation Components**: `<Callout>` / `<Admonition>` / `<Note>` / `<Tip>` / `<Warning>` / `<Caution>` / `<Info>` / `<Danger>`, interactive `<Tabs>` / `<Tab>` / `<TabItem>`, `<Steps>` / `<Step>`, `<Cards>` / `<Card>`, `<Details>` / `<Accordion>`, `<Badge>`, `<Tag>`, and `<Kbd>`.
- **Unknown JSX, `frontmatter.*` & Inline SVG**: Renders arbitrary custom JSX components as tidy cards with explicit AST-preview hints, formatted props, and recursively rendered Markdown children; statically resolves safe `frontmatter.*` paths without `eval` while showing other `{...}` expressions as non-evaluated chips; supports sanitized standard inline `<svg>` diagrams.
- **Safe Links & Image Placeholders**: Opens `http(s)` links through `orca.shell.openExternal` on click, scrolls `#anchor` links in-page, strips dangerous schemes/tags/event attributes, and renders clean placeholders for offline/relative images.
- **Graceful Parse Fallback**: Unclosed JSX tags or mid-edit syntax errors display a diagnostic banner with line/column info while falling back to GFM Markdown rendering.
- **View Settings Popover**: Toggle layout preferences directly from the topbar **View** button without re-parsing or losing scroll position — Content width (`Readable` / `Wide` / `Full`), Tables (`Scroll` / `Wrap` / `Wide`), Code wrapping (`Scroll` / `Wrap`), Text size (`85%`–`130%` relative to Orca's editor typography with one-click `100%` Auto reset), Frontmatter (`Card` / `Collapsed` / `Hidden`), External JSX (`Detailed` / `Minimal` / `Hidden`), plus **Reset**. Settings persist per-plugin via guarded `localStorage` inside Orca's isolated frame partition (with silent in-memory fallback) so no extra plugin capabilities are required.
- **Orca-Native Styling**: Adapts automatically to Orca's light/dark themes (`--orca-*` variables) and editor typography settings (`editor.readTypography` / `editor.typography.changed`).

## Installation

Install directly from GitHub via the Orca CLI:

```sh
orca plugin install https://github.com/ohzw/orca-plugin-mdx-preview --json
```

(Re-run with the `--approve <fingerprint>` flag printed by Orca to grant `sandboxed-ui` execution; this plugin requests no extra capabilities.)

## Development & Verification

```sh
git clone https://github.com/ohzw/orca-plugin-mdx-preview.git
cd orca-plugin-mdx-preview

orca plugin validate . --json
orca plugin check . --json
orca plugin test . --json
orca plugin dev load . --json
```
