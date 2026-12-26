<div align="center">

# MDX Preview for Orca

**An AST-based, zero-`eval`, read-only `.mdx` previewer built for [Orca](https://github.com/stablyai/orca) with automatic local & remote image rendering via a `trusted-worker`.**

<p>
  <img src="https://img.shields.io/badge/Orca-%3E%3D1.4.257-111827?style=flat-square" alt="Orca >= 1.4.257" />
  <img src="https://img.shields.io/badge/Execution-trusted--worker-2563eb?style=flat-square" alt="Execution: trusted-worker" />
  <img src="https://img.shields.io/badge/Zero_eval-AST_Only-16a34a?style=flat-square" alt="Zero eval: AST Only" />
  <img src="https://img.shields.io/badge/Capabilities-workspace%3Aread%20%7C%20settings%3Aown%20%7C%20storage%3Aown-0f766e?style=flat-square" alt="Capabilities: workspace:read, settings:own, storage:own" />
  <img src="https://img.shields.io/badge/Mode-Read--Only-64748b?style=flat-square" alt="Mode: Read-Only" />
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-light.png" />
  <img src="./docs/assets/hero-dark.png" alt="MDX Preview inside Orca showing YAML frontmatter card, ESM bar, callouts, GFM table, and syntax-highlighted code" width="100%" />
</picture>

</div>

---

## Images Are Displayed

Images in your `.mdx` files show up in the preview: local PNG, JPEG, GIF, WebP and SVG files with relative paths, and remote `https://` images. There is nothing to configure.

<p align="center">
  <img src="./docs/assets/images-dark.png" alt="MDX Preview in Orca displaying a local PNG, a remote PNG loaded over https, and a relative SVG diagram" width="92%" />
</p>

---

## Highlights

- **Local & Remote Images**: Displays relative images (PNG, JPEG, GIF, WebP, SVG) and remote `https://` images. SVGs that use `currentColor` or theme variables follow Orca's light or dark theme.
- **Orca-Native Look & Typography**: Matches Orca's native Markdown preview surfaces, spacing, and Light/Dark themes via `--orca-*` CSS variables, and tracks Orca's editor font settings (`editor.readTypography` / `editor.typography.changed`) while keeping prose in proportional sans-serif and code in monospace.
- **Zero `eval` AST Rendering**: Parses MDX, GFM, YAML frontmatter, and syntax highlighting 100% locally inside an isolated custom editor frame.
- **Finds Image Files for You**: A cross-platform `trusted-worker` (`workspace:read`, `settings:own`, `storage:own` — pure Node.js, zero OS-specific commands) automatically locates `.mdx` documents inside or outside registered Orca projects via multi-stage content-fingerprint resolution + persistent MRU directory history, resolves relative/Windows/POSIX/Japanese NFC-NFD/`file://` local images (with suffix-match fallback for unsaved/attachment copies), streams >1 MiB images in 384 KiB chunks into `blob:` URLs, and optionally fetches `http(s)` images with strict SSRF protection.
- **Read-Only Live Sync**: Registers as the default previewer for `.mdx` files (keeping Orca's **Source** view one click away in the tab header) and streams external edits via `orca.document.session()` without ever writing back to disk or resetting scroll position.
- **Documentation-Ready Components & Safe Fallback**: Renders YAML frontmatter cards, collapsible `import`/`export` bars, built-in docs components (`<Callout>`, `<Tabs>`, `<Steps>`, `<Cards>`, `<Details>`, `<Badge>`, `<Kbd>`), sanitized inline `<svg>` diagrams, static JSX and `frontmatter.*` expressions, and structured cards for unknown JSX — plus graceful Markdown fallback with line/column diagnostics when a file has syntax errors mid-edit.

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

Interactive documentation primitives, sanitized inline `<svg>` diagrams, automatic local and remote image rendering (with graceful fallback cards when missing or disabled), and structured preview cards for custom JSX components all render seamlessly alongside GFM Markdown.

<p align="center">
  <img src="./docs/assets/components-svg-dark.png" alt="Component Showcase featuring interactive Tabs, Steps, Cards, expanded Details, inline SVG diagram, a local and a remote image, and CustomChart card" width="92%" />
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
| **HTML as JSX** | `<section>`, `<h1>`–`<h6>`, `<p>`, `<code>`, `<dl>`, `<output>`, and other allowlisted tags | Styled like their Markdown equivalents; headings get anchors and appear in **Outline** |
| **Unknown JSX & Expressions** | Any custom `<Component prop={...}>`, `{(<div>...</div>)}`, `{"text"}`, `{frontmatter.*}`, `{expr}` | Custom tags render as AST preview cards with formatted props and rendered children; static JSX, string and number literals, and safe `frontmatter.*` paths render without `eval`, while other expressions appear as inert chips or code blocks |

### Static JSX Expressions & HTML Headings

JSX wrapped in an expression, such as `{(<section>...</section>)}`, renders as content without running any code. Headings written as `<h2>` or `<h3>` appear in **Outline**, and `<code>` and `<dl>` get the same prose styling as Markdown. Expressions that need to run, such as `{getBuildNumber()}`, stay as chips.

<p align="center">
  <img src="./docs/assets/static-jsx-dark.png" alt="Release Handbook document rendered from a static JSX expression and HTML tags, with inline code, a definition list, and the Outline panel listing its headings" width="92%" />
</p>

### Theme-Aware SVG Diagrams

Local `.svg` files that use `currentColor` or theme variables such as `var(--primary)`, `var(--card)`, and `var(--border)` follow Orca's active theme.

<table>
  <tr>
    <th width="50%">Dark Theme</th>
    <th width="50%">Light Theme</th>
  </tr>
  <tr>
    <td><img src="./docs/assets/svg-diagram-dark.png" alt="Release pipeline SVG diagram in dark theme colors" width="100%" /></td>
    <td><img src="./docs/assets/svg-diagram-light.png" alt="The same release pipeline SVG diagram in light theme colors" width="100%" /></td>
  </tr>
</table>

### Graceful Parse Error Fallback

Mid-edit syntax errors or unclosed JSX tags never leave a blank preview. The parser switches to **Markdown Fallback** mode, surfaces an amber diagnostic banner with exact line and column coordinates, and continues rendering sanitized GFM Markdown.

<p align="center">
  <img src="./docs/assets/error-fallback-dark.png" alt="Graceful Markdown fallback view displaying an amber parse error banner with Line 13, Col 1 diagnostics and recovered Markdown content" width="92%" />
</p>

---

## Why `trusted-worker`?

When installing or loading this plugin, Orca asks you to approve `trusted-worker` execution. Here is why a read-only MDX previewer needs it:

- **Orca platform limitation**: `sandboxed-ui` custom editors only receive the raw text of the open `.mdx` document — file paths, local filesystem reads, and network access are all blocked. Without a worker, relative local images (such as `./diagram.svg` or `../screenshot.png`) and external `https://` images cannot render at all.
- **Strictly scoped role**: The preview surface itself still runs in an isolated frame (`frame: "isolated"`) with zero `eval`. The Node worker exists solely to read allowed image bytes and stream them safely to the preview frame — it never writes to user files, never runs shell or external commands, blocks sensitive directories, and keeps remote image fetching optional (`loadRemoteImages`) and SSRF-protected (see [Security Guarantees](#security-guarantees) below).
- **Standard & auditable**: This follows the same architecture used by other community Orca Markdown and LaTeX plugins that display local assets, and the entire worker source in [`worker/`](./worker/) is open for inspection. If Orca introduces a built-in relative-asset read API for custom editors in the future, this plugin can move to a lower execution profile.

---

## Quick Start & Installation

**Requirement:** Orca `>= 1.4.257` (`engines.orca` in [`orca-plugin.json`](./orca-plugin.json)).

### Install directly from GitHub

```sh
orca plugin install https://github.com/ohzw/orca-plugin-mdx-preview --json
```

Re-run the command with the `--approve <fingerprint>` flag printed by Orca to approve `trusted-worker` execution (`workspace:read`, `settings:own`, and `storage:own`).

### Load locally from a cloned repository

```sh
git clone https://github.com/ohzw/orca-plugin-mdx-preview.git
cd orca-plugin-mdx-preview
orca plugin dev load . --approve --json
```

Once loaded, opening any `.mdx` file in Orca opens **MDX Preview** automatically. Use the tab header to switch to **Source** whenever you want to edit the file directly.

---

### Plugin Settings

Configure these in Orca **Settings → Plugins → MDX Preview**:

| Setting | Key | Default | Description |
| :--- | :--- | :--- | :--- |
| **Extra folders (Optional)** | `extraFolders` | `""` | Usually not needed — open `.mdx` files and their relative images resolve automatically across workspaces and external folders. Only set this if you want specific external folders permanently indexed for unsaved/attachment copies (newline or comma-separated; supports `~/`). |
| **Load remote images** | `loadRemoteImages` | `true` | Toggle fetching `http://` and `https://` images through the SSRF-protected plugin worker. |

### Architecture & Security

```mermaid
flowchart LR
  A["Orca Host (.mdx file)"] -->|"orca.document.session() (read-only)"| B["Sync Layer (editor/sync.ts)"]
  B --> C["AST Parser (editor/parser.ts)"]
  C -->|"unified + remark-mdx + remark-gfm + remark-frontmatter"| D["MDX AST"]
  C -.->|"Syntax error fallback"| E["GFM AST + Line/Col Diagnostic"]
  D --> F["Sanitizer & Renderer (editor/renderer.ts)"]
  E --> F
  F -->|"Allowlisted HTML, SVG & lowlight highlighting"| G["Isolated Frame (editor/main.ts)"]
  G <-->|"mdx.locate & chunked mdx.image (384 KiB)"| W["Trusted Worker (worker/index.ts)"]
  W -->|"workspace:read + settings:own + storage:own"| FS["Allowed Local Roots & SSRF-Guarded HTTP(S)"]
  H["View Settings & Typography"] -->|"CSS vars & data-mdx-* attributes"| G
```

### Security Guarantees

| Layer | Guarantee |
| :--- | :--- |
| **Execution Boundary** | Custom editor UI renders in `frame: "isolated"`; cross-platform Node worker (`execution: "trusted-worker"`) requests only `workspace:read`, `settings:own`, and `storage:own` — zero OS-specific shell commands, no filesystem writes outside plugin storage, and no terminal access. |
| **Strict Path Containment** | Local image reads resolve symlinks with `fs.realpath`, enforce strict containment within registered workspaces/projects, user `extraFolders`, or bounded document-scoped roots (max 3 parent levels, never climbing into home/temp/filesystem root), allow image extensions only, and block sensitive directories (`.git`, `.ssh`, `.aws`, `.gnupg`, `.kube`, `.orca`, etc.). |
| **SSRF-Protected Remote Images** | Remote `http(s)` fetches reject embedded credentials, non-http(s) schemes, localhost/private/link-local/multicast/reserved IPv4 & IPv6 literals and DNS results (pinned socket IP to prevent DNS rebinding) on both initial requests and every redirect (max 5), with 15s timeout and 24 MiB cap. |
| **No Code Execution** | Zero `eval()`, zero `new Function()`, zero dynamic JSX runtime. External SVGs and `data:image/svg+xml` render exclusively inside `<img src="blob:...">` / `<img src="data:...">` so embedded scripts never execute. |
| **Static `frontmatter.*` Guard** | Resolves plain property paths from parsed YAML frontmatter only; blocks prototype chain keys (`__proto__`, `constructor`, `prototype`, etc.). |
| **HTML & SVG Sanitization** | Drops `<script>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, `<form>`, `<foreignObject>`, SMIL animation elements, and all `on*` event attributes. |
| **Safe Links** | Blocks `javascript:`, `vbscript:`, and unsafe `data:` links. Opens `http(s)` / `mailto:` links via `orca.shell.openExternal` on click and scrolls `#anchor` links in-page. |
| **Strict Read-Only Sync** | `startPreview()` subscribes to `session.onReplace()` and never invokes `change()` or `applyEdit()`. |

---

## Development & Verification

Public test fixtures live in [`fixtures/sample.mdx`](./fixtures/sample.mdx) (full feature showcase), [`fixtures/images.mdx`](./fixtures/images.mdx) (local, remote, and SVG images), [`fixtures/static-jsx.mdx`](./fixtures/static-jsx.mdx) (static JSX expressions, HTML as JSX, and a theme-aware SVG), and [`fixtures/malformed.mdx`](./fixtures/malformed.mdx) (unclosed JSX & `<script>` sanitization fallback).

```sh
# Validate manifest, grants, and plugin structure
orca plugin validate . --json

# Run static checks against the custom editor bundle
orca plugin check . --json

# Run unit tests (editor & worker suites)
orca plugin test . --json

# Load or reload the plugin in a running Orca instance
orca plugin dev load . --approve --json
orca plugin dev reload . --json
```

| Command | Purpose |
| :--- | :--- |
| `orca plugin validate . --json` | Validates `orca-plugin.json`, execution mode, and declared contributions |
| `orca plugin check . --json` | Statically checks `editor/main.ts`, `worker/index.ts`, and all imported modules for issues or warnings |
| `orca plugin test . --json` | Executes unit tests (`editor/*.test.ts` and `worker/worker.test.ts`) |
| `orca plugin dev load . --approve --json` | Registers and approves the local folder as a development plugin in Orca |
| `orca plugin dev reload . --json` | Reloads development plugin changes immediately |
| `tools/mdx-engine/build.sh` | Rebuilds the vendored parser `editor/vendor/mdx-engine.js`, see [`tools/mdx-engine`](./tools/mdx-engine/README.md) |
