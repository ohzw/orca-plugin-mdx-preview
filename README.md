<div align="center">

# MDX Preview for Orca

**An AST-based, zero-`eval`, read-only `.mdx` previewer built for [Orca](https://github.com/stablyai/orca)'s sandboxed custom editor.**

<p>
  <img src="https://img.shields.io/badge/Orca-%3E%3D1.4.257-111827?style=flat-square" alt="Orca >= 1.4.257" />
  <img src="https://img.shields.io/badge/Execution-sandboxed--ui-2563eb?style=flat-square" alt="Execution: sandboxed-ui" />
  <img src="https://img.shields.io/badge/Zero_eval-AST_Only-16a34a?style=flat-square" alt="Zero eval: AST Only" />
  <img src="https://img.shields.io/badge/Capabilities-none_(%5B%5D)-0f766e?style=flat-square" alt="Capabilities: none" />
  <img src="https://img.shields.io/badge/Mode-Read--Only-64748b?style=flat-square" alt="Mode: Read-Only" />
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-light.png" />
  <img src="./docs/assets/hero-dark.png" alt="MDX Preview inside Orca showing YAML frontmatter card, ESM bar, callouts, GFM table, and syntax-highlighted code" width="100%" />
</picture>

</div>

---

## Highlights

- **Orca-Native Look & Typography**: Matches Orca's native Markdown preview surfaces, spacing, and Light/Dark themes via `--orca-*` CSS variables, and tracks Orca's editor font settings (`editor.readTypography` / `editor.typography.changed`) while keeping prose in proportional sans-serif and code in monospace.
- **Zero `eval`, Zero Network, Zero Extra Capabilities**: Parses MDX, GFM, YAML frontmatter, and syntax highlighting 100% locally via a bundled ESM engine (`unified`, `remark-parse`, `remark-mdx`, `remark-gfm`, `remark-frontmatter`, `yaml`, `lowlight`). Runs in an isolated `sandboxed-ui` frame with `capabilities: []` and never executes untrusted JavaScript or fetches remote resources.
- **Read-Only Live Sync**: Registers as the default previewer for `.mdx` files (keeping Orca's **Source** view one click away in the tab header) and streams external edits via `orca.document.session()` without ever writing back to disk or resetting scroll position.
- **Documentation-Ready Components & Safe Fallback**: Renders YAML frontmatter cards, collapsible `import`/`export` bars, built-in docs components (`<Callout>`, `<Tabs>`, `<Steps>`, `<Cards>`, `<Details>`, `<Badge>`, `<Kbd>`), sanitized inline `<svg>` diagrams, static `frontmatter.*` expressions, and structured cards for unknown JSX — plus graceful Markdown fallback with line/column diagnostics when a file has syntax errors mid-edit.

---

## Visual Showcase

### Adaptive Dark & Light Themes

Automatically follows Orca's active color scheme (`orca.on('theme')`) and `--orca-*` design tokens with calibrated Light Plus / Dark Plus syntax highlighting.

<table>
  <tr>
    <th width="50%">Dark Theme</th>
    <th width="50%">Light Theme</th>
  </tr>
  <tr>
    <td><img src="./docs/assets/hero-dark.png" alt="MDX Preview Dark Theme" width="100%" /></td>
    <td><img src="./docs/assets/hero-light.png" alt="MDX Preview Light Theme" width="100%" /></td>
  </tr>
</table>

### View Settings Popover

Adjust reading layout directly from the topbar **View** button without re-parsing the document or losing your reading position. Preferences persist inside Orca's isolated frame partition via guarded `localStorage` (with silent in-memory fallback) and stay synchronized across open `.mdx` tabs.

<p align="center">
  <img src="./docs/assets/view-settings-dark.png" alt="Topbar View Settings popover showing all 6 layout controls and Reset button" width="92%" />
</p>

| Setting | Options | Default | Effect |
| :--- | :--- | :--- | :--- |
| **Width** | `Readable` · `Wide` · `Full` | `Readable` | Switches reading measure (`60em` / `80em` / full width) |
| **Tables** | `Scroll` · `Wrap` · `Wide` | `Scroll` | Controls horizontal scrolling, cell wrapping, or wide breakout for tables |
| **Code** | `Scroll` · `Wrap` | `Scroll` | Toggles horizontal scrolling vs. soft wrapping inside fenced code blocks |
| **Text size** | `85%` · `90%` · `100%` · `110%` · `120%` · `130%` | `100%` (Auto) | Scales prose relative to Orca's editor font size; click percentage to reset to `100%` |
| **Frontmatter** | `Card` · `Collapsed` · `Hidden` | `Card` | Displays YAML metadata as a full card, a compact toggle bar, or hidden |
| **External JSX** | `Detailed` · `Minimal` · `Hidden` | `Detailed` | Controls how unknown custom JSX wrappers render around their Markdown children |
| **Reset** | One-click action | Disabled at defaults | Restores all 6 preferences to defaults while preserving viewport scroll |

### Built-in Documentation Components, Inline SVG & Custom JSX

Interactive documentation primitives, sanitized inline `<svg>` diagrams, offline-safe image placeholders, and structured preview cards for custom JSX components all render seamlessly alongside GFM Markdown.

<p align="center">
  <img src="./docs/assets/components-svg-dark.png" alt="Component Showcase featuring interactive Tabs, Steps, Cards, expanded Details, inline SVG diagram, image placeholders, and CustomChart card" width="92%" />
</p>

| Category | Supported Tags & Syntax | Behavior |
| :--- | :--- | :--- |
| **Callouts & Alerts** | `<Callout>`, `<Admonition>`, `<Note>`, `<Tip>`, `<Warning>`, `<Caution>`, `<Info>`, `<Danger>`, `<Important>`, and GFM `> [!NOTE]` alerts | Semantic color accents, icons, and optional `title` / `type` props |
| **Interactive Tabs** | `<Tabs>`, `<Tab>`, `<TabItem>` | Click switching plus `ArrowLeft` / `ArrowRight` keyboard navigation |
| **Guided Steps** | `<Steps>`, `<Step>` | Numbered vertical step timeline with recursive Markdown bodies |
| **Cards Grid** | `<Cards>`, `<CardGroup>`, `<Card>` | Responsive grid (`cols` 1–4) with icon, description, and safe links |
| **Disclosures** | `<Details>`, `<Accordion>`, `<AccordionGroup>` | Native collapsible disclosures with recursive Markdown rendering |
| **Inline UI** | `<Badge>`, `<Tag>`, `<Pill>`, `<Kbd>` | Status pills (`neutral`, `accent`, `info`, `success`, `warning`, `danger`) and keycaps |
| **Inline SVG** | Allowlisted `<svg>` shapes, `<defs>`, `<marker>`, gradients, `<text>`, and safe `<a>` | Strict attribute & URL sanitization; blocks `<foreignObject>`, SMIL animation tags, scripts, and external refs |
| **Unknown JSX & Expressions** | Any custom `<Component prop={...}>`, `{frontmatter.*}`, `{expr}` | Custom tags render as AST preview cards with formatted props and rendered children; safe `frontmatter.*` paths resolve statically without `eval`, while other expressions appear as inert chips |

### Graceful Parse Error Fallback

Mid-edit syntax errors or unclosed JSX tags never leave a blank preview. The parser switches to **Markdown Fallback** mode, surfaces an amber diagnostic banner with exact line and column coordinates, and continues rendering sanitized GFM Markdown.

<p align="center">
  <img src="./docs/assets/error-fallback-dark.png" alt="Graceful Markdown fallback view displaying an amber parse error banner with Line 13, Col 1 diagnostics and recovered Markdown content" width="92%" />
</p>

---

## Quick Start & Installation

**Requirement:** Orca `>= 1.4.257` (`engines.orca` in [`orca-plugin.json`](./orca-plugin.json)).

### Install directly from GitHub

```sh
orca plugin install https://github.com/ohzw/orca-plugin-mdx-preview --json
```

Re-run the command with the `--approve <fingerprint>` flag printed by Orca to approve `sandboxed-ui` execution. This plugin requests no extra capabilities (`capabilities: []`).

### Load locally from a cloned repository

```sh
git clone https://github.com/ohzw/orca-plugin-mdx-preview.git
cd orca-plugin-mdx-preview
orca plugin dev load . --json
```

Once loaded, opening any `.mdx` file in Orca opens **MDX Preview** automatically. Use the tab header to switch to **Source** whenever you want to edit the file directly.

---

## Architecture & Security

```mermaid
flowchart LR
  A["Orca Host (.mdx file)"] -->|"orca.document.session() (read-only)"| B["Sync Layer (editor/sync.ts)"]
  B --> C["AST Parser (editor/parser.ts)"]
  C -->|"unified + remark-mdx + remark-gfm + remark-frontmatter"| D["MDX AST"]
  C -.->|"Syntax error fallback"| E["GFM AST + Line/Col Diagnostic"]
  D --> F["Sanitizer & Renderer (editor/renderer.ts)"]
  E --> F
  F -->|"Allowlisted HTML, SVG & lowlight highlighting"| G["Isolated Frame (sandboxed-ui)"]
  H["View Settings & Typography"] -->|"CSS vars & data-mdx-* attributes"| G
```

### Security Guarantees

| Layer | Guarantee |
| :--- | :--- |
| **Execution Boundary** | `execution: "sandboxed-ui"`, `frame: "isolated"`, `capabilities: []` — no filesystem write APIs, no terminal access, no privileged host calls. |
| **No Code Execution** | Zero `eval()`, zero `new Function()`, zero dynamic JSX runtime. ESM `import` / `export` statements and arbitrary `{...}` expressions are displayed statically without execution. |
| **Static `frontmatter.*` Guard** | Resolves plain property paths from parsed YAML frontmatter only; blocks prototype chain keys (`__proto__`, `constructor`, `prototype`, etc.). |
| **HTML & SVG Sanitization** | Drops `<script>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, `<form>`, `<foreignObject>`, SMIL animation elements, and all `on*` event attributes. |
| **Safe Links & Offline Assets** | Blocks `javascript:`, `vbscript:`, `file:`, and unsafe `data:` URLs. Opens `http(s)` / `mailto:` links via `orca.shell.openExternal` on click, scrolls `#anchor` links in-page, and renders non-`data:image/*` images as clean placeholders with zero outbound fetches. |
| **Strict Read-Only Sync** | `startPreview()` subscribes to `session.onReplace()` and never invokes `change()` or `applyEdit()`. |

---

## Development & Verification

Public test fixtures live in [`fixtures/sample.mdx`](./fixtures/sample.mdx) (full feature showcase) and [`fixtures/malformed.mdx`](./fixtures/malformed.mdx) (unclosed JSX & `<script>` sanitization fallback).

```sh
# Validate manifest, grants, and plugin structure
orca plugin validate . --json

# Run static checks against the custom editor bundle
orca plugin check . --json

# Run unit tests (renderer, sync, typography, view-settings)
orca plugin test . --json

# Load or reload the plugin in a running Orca instance
orca plugin dev load . --json
orca plugin dev reload . --json
```

| Command | Purpose |
| :--- | :--- |
| `orca plugin validate . --json` | Validates `orca-plugin.json`, execution mode, and declared contributions |
| `orca plugin check . --json` | Statically checks `editor/main.ts` and all imported modules for issues or warnings |
| `orca plugin test . --json` | Executes unit tests (`renderer.test.ts`, `sync.test.ts`, `typography.test.ts`, `view-settings.test.ts`) |
| `orca plugin dev load . --json` | Registers the local folder as a development plugin in Orca |
| `orca plugin dev reload . --json` | Reloads development plugin changes immediately |
