export const MDX_PREVIEW_STYLES = `
:root {
  --mdx-font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", Roboto, sans-serif;
  --mdx-font-mono: var(--orca-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  --mdx-font-size: 15px;
  --mdx-code-size: 13px;
  --mdx-line-height: 1.68;
  --mdx-code-line-height: 1.55;
  --mdx-ligatures: normal;
  --mdx-radius: var(--orca-radius, 8px);

  --mdx-blue: #2563eb;
  --mdx-green: #059669;
  --mdx-amber: #d97706;
  --mdx-red: #dc2626;
  --mdx-purple: #7c3aed;

  --hljs-keyword: #9d174d;
  --hljs-string: #047857;
  --hljs-title: #1d4ed8;
  --hljs-number: #b45309;
  --hljs-type: #0f766e;
  --hljs-attr: #0369a1;
  --hljs-comment: var(--orca-muted-foreground, #64748b);
  --hljs-addition: #15803d;
  --hljs-deletion: #b91c1c;
}

html.dark,
html[data-theme="dark"] {
  --mdx-blue: #60a5fa;
  --mdx-green: #34d399;
  --mdx-amber: #fbbf24;
  --mdx-red: #f87171;
  --mdx-purple: #a78bfa;

  --hljs-keyword: #c084fc;
  --hljs-string: #6ee7b7;
  --hljs-title: #93c5fd;
  --hljs-number: #fcd34d;
  --hljs-type: #5eead4;
  --hljs-attr: #7dd3fc;
  --hljs-comment: var(--orca-muted-foreground, #94a3b8);
  --hljs-addition: #4ade80;
  --hljs-deletion: #f87171;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--orca-background, #ffffff);
  color: var(--orca-foreground, #111827);
  font-family: var(--mdx-font-sans);
  font-size: var(--mdx-font-size);
  line-height: var(--mdx-line-height);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

#mdx-app {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 100vh;
  background: var(--orca-background);
  color: var(--orca-foreground);
}

/* Sticky minimal top toolbar */
.mdx-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 40px;
  padding: 0 18px;
  background: color-mix(in srgb, var(--orca-background) 88%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--orca-border);
  font-size: 12px;
  flex-shrink: 0;
}

.mdx-topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mdx-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  background: var(--orca-secondary);
  color: var(--orca-secondary-foreground);
  border: 1px solid var(--orca-border);
}

.mdx-mode-pill.is-fallback {
  background: color-mix(in srgb, var(--mdx-amber) 14%, var(--orca-card));
  color: var(--mdx-amber);
  border-color: color-mix(in srgb, var(--mdx-amber) 35%, var(--orca-border));
}

.mdx-topbar-meta {
  color: var(--orca-muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mdx-topbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.mdx-toc-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border-radius: calc(var(--mdx-radius) - 2px);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease;
}

.mdx-toc-toggle:hover,
.mdx-toc-toggle[aria-expanded="true"] {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.mdx-toc-toggle:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: 1px;
}

.mdx-toc-count {
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  color: var(--orca-muted-foreground);
}

/* Main scroll container + optional TOC panel */
.mdx-layout {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-behavior: smooth;
}

.mdx-toc-panel {
  position: sticky;
  top: 12px;
  float: right;
  width: 240px;
  max-height: calc(100vh - 76px);
  overflow-y: auto;
  margin: 16px 18px 16px 0;
  padding: 12px 12px 14px;
  border-radius: var(--mdx-radius);
  background: var(--orca-popover, var(--orca-card));
  color: var(--orca-popover-foreground, var(--orca-card-foreground));
  border: 1px solid var(--orca-border);
  box-shadow: 0 8px 24px color-mix(in srgb, #000000 12%, transparent);
  z-index: 15;
}

.mdx-toc-panel[hidden] {
  display: none;
}

.mdx-toc-title {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--orca-muted-foreground);
  margin: 0 0 8px;
  padding: 0 6px;
}

.mdx-toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mdx-toc-link {
  display: block;
  padding: 4px 8px;
  border-radius: calc(var(--mdx-radius) - 3px);
  color: var(--orca-muted-foreground);
  text-decoration: none;
  font-size: 12.5px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 100ms ease, color 100ms ease;
}

.mdx-toc-link:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.mdx-toc-depth-1 { padding-left: 8px; font-weight: 600; color: var(--orca-foreground); }
.mdx-toc-depth-2 { padding-left: 14px; }
.mdx-toc-depth-3 { padding-left: 24px; font-size: 12px; }
.mdx-toc-depth-4,
.mdx-toc-depth-5,
.mdx-toc-depth-6 { padding-left: 34px; font-size: 11.5px; }

.mdx-container {
  max-width: 800px;
  margin: 0 auto;
  padding: 28px 32px 72px;
}

@media (max-width: 640px) {
  .mdx-container {
    padding: 20px 16px 56px;
  }
  .mdx-toc-panel {
    float: none;
    position: relative;
    top: 0;
    width: auto;
    margin: 12px 16px 0;
  }
}

/* Icons */
.mdx-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  display: inline-block;
  vertical-align: -2px;
}

.mdx-chevron {
  transition: transform 150ms ease;
}

details[open] > summary .mdx-chevron {
  transform: rotate(90deg);
}

/* Parse Error Banner */
.mdx-error-banner {
  margin-bottom: 18px;
  padding: 12px 14px;
  border-radius: var(--mdx-radius);
  border: 1px solid color-mix(in srgb, var(--mdx-amber) 45%, var(--orca-border));
  border-left: 3px solid var(--mdx-amber);
  background: color-mix(in srgb, var(--mdx-amber) 9%, var(--orca-card));
  color: var(--orca-foreground);
}

.mdx-error-banner-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--mdx-amber);
}

.mdx-error-banner-loc {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 999px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 500;
  background: color-mix(in srgb, var(--mdx-amber) 16%, transparent);
  color: var(--orca-foreground);
}

.mdx-error-banner-msg {
  margin-top: 6px;
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  line-height: 1.5;
  color: var(--orca-foreground);
  word-break: break-word;
}

/* YAML Frontmatter Card */
.mdx-frontmatter {
  margin-bottom: 18px;
  padding: 16px 18px;
  border-radius: var(--mdx-radius);
  background: var(--orca-card);
  color: var(--orca-card-foreground);
  border: 1px solid var(--orca-border);
}

.mdx-frontmatter-error {
  border-left: 3px solid var(--mdx-red);
}

.mdx-fm-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.mdx-fm-eyebrow {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--orca-muted-foreground);
}

.mdx-fm-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mdx-fm-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  background: var(--orca-muted);
  border: 1px solid var(--orca-border);
}

.mdx-fm-pill-key {
  color: var(--orca-muted-foreground);
  font-weight: 500;
}

.mdx-fm-pill-val {
  color: var(--orca-foreground);
  font-weight: 500;
}

.mdx-fm-title {
  font-size: 1.35em;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--orca-foreground);
}

.mdx-fm-desc {
  margin: 6px 0 0;
  font-size: 0.94em;
  color: var(--orca-muted-foreground);
  line-height: 1.55;
}

.mdx-fm-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.mdx-fm-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  background: color-mix(in srgb, var(--mdx-blue) 11%, var(--orca-muted));
  color: var(--mdx-blue);
}

.mdx-fm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px 16px;
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1px solid var(--orca-border);
  font-size: 12.5px;
}

.mdx-fm-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.mdx-fm-row dt {
  font-family: var(--mdx-font-mono);
  font-size: 11.5px;
  color: var(--orca-muted-foreground);
  flex-shrink: 0;
}

.mdx-fm-row dd {
  margin: 0;
  color: var(--orca-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
}

.mdx-fm-code {
  font-family: var(--mdx-font-mono);
  font-size: 11.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--orca-muted);
}

.mdx-fm-chip {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--orca-muted);
  font-size: 11.5px;
}

.mdx-fm-muted {
  color: var(--orca-muted-foreground);
  font-style: italic;
}

.mdx-fm-error-msg {
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  color: var(--mdx-red);
  margin: 6px 0 8px;
}

.mdx-fm-raw {
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--orca-muted);
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  overflow-x: auto;
}

/* Collapsible Imports / Exports bar */
.mdx-esm-bar {
  margin-bottom: 20px;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  overflow: hidden;
}

.mdx-esm-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--orca-foreground);
  cursor: pointer;
  user-select: none;
  list-style: none;
  transition: background 120ms ease;
}

.mdx-esm-summary::-webkit-details-marker {
  display: none;
}

.mdx-esm-summary:hover {
  background: var(--orca-accent);
}

.mdx-esm-summary-left {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.mdx-esm-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 19px;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 600;
  background: var(--orca-secondary);
  color: var(--orca-secondary-foreground);
}

.mdx-esm-hint {
  font-size: 11px;
  color: var(--orca-muted-foreground);
}

.mdx-esm-body {
  border-top: 1px solid var(--orca-border);
  background: var(--orca-muted);
}

/* Prose typography */
.mdx-prose > :first-child {
  margin-top: 0;
}

.mdx-prose > :last-child {
  margin-bottom: 0;
}

.mdx-heading {
  position: relative;
  margin: 1.55em 0 0.6em;
  font-weight: 650;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--orca-foreground);
  scroll-margin-top: 56px;
}

.mdx-heading.is-highlighted {
  animation: mdx-heading-flash 1.2s ease;
}

@keyframes mdx-heading-flash {
  0% { background: color-mix(in srgb, var(--mdx-blue) 22%, transparent); border-radius: 4px; }
  100% { background: transparent; }
}

.mdx-h1 {
  font-size: 1.9em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--orca-border);
}

.mdx-h2 {
  font-size: 1.42em;
  padding-bottom: 0.25em;
  border-bottom: 1px solid color-mix(in srgb, var(--orca-border) 70%, transparent);
}

.mdx-h3 { font-size: 1.18em; }
.mdx-h4 { font-size: 1.03em; }
.mdx-h5 { font-size: 0.94em; color: var(--orca-muted-foreground); }
.mdx-h6 { font-size: 0.88em; color: var(--orca-muted-foreground); }

.mdx-anchor {
  position: absolute;
  left: -1.1em;
  padding-right: 0.3em;
  color: var(--orca-muted-foreground);
  text-decoration: none;
  opacity: 0;
  font-weight: 400;
  transition: opacity 120ms ease, color 120ms ease;
}

.mdx-heading:hover .mdx-anchor,
.mdx-anchor:focus-visible {
  opacity: 0.85;
}

.mdx-anchor:hover {
  color: var(--mdx-blue);
  opacity: 1;
}

.mdx-prose p {
  margin: 0.85em 0;
}

.mdx-prose ul,
.mdx-prose ol {
  margin: 0.85em 0;
  padding-left: 1.6em;
}

.mdx-prose li {
  margin: 0.3em 0;
}

.mdx-prose li > p {
  margin: 0.35em 0;
}

.mdx-task-list {
  list-style: none;
  padding-left: 0.2em !important;
}

.mdx-task-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}

.mdx-task-item.is-checked .mdx-task-content {
  color: var(--orca-muted-foreground);
}

.mdx-checkbox {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-top: 4px;
  border-radius: 4px;
  border: 1.5px solid color-mix(in srgb, var(--orca-muted-foreground) 55%, var(--orca-border));
  background: var(--orca-card);
  color: #ffffff;
  flex-shrink: 0;
}

.mdx-checkbox.is-checked {
  background: var(--mdx-green);
  border-color: var(--mdx-green);
}

.mdx-checkbox .mdx-icon {
  width: 11px;
  height: 11px;
}

.mdx-task-content {
  flex: 1;
  min-width: 0;
}

.mdx-task-content > p:first-child {
  margin-top: 0;
}

.mdx-task-content > p:last-child {
  margin-bottom: 0;
}

.mdx-blockquote {
  margin: 1em 0;
  padding: 0.65em 1em;
  border-left: 3px solid var(--orca-border);
  background: color-mix(in srgb, var(--orca-muted) 45%, transparent);
  border-radius: 0 calc(var(--mdx-radius) - 2px) calc(var(--mdx-radius) - 2px) 0;
  color: var(--orca-muted-foreground);
}

.mdx-blockquote > :first-child { margin-top: 0; }
.mdx-blockquote > :last-child { margin-bottom: 0; }

.mdx-hr {
  border: 0;
  border-top: 1px solid var(--orca-border);
  margin: 1.75em 0;
}

.mdx-prose mark {
  background: color-mix(in srgb, var(--mdx-amber) 24%, transparent);
  color: inherit;
  padding: 0.05em 0.28em;
  border-radius: 3px;
}

.mdx-prose del {
  color: var(--orca-muted-foreground);
}

/* Inline code & Kbd */
.mdx-inline-code {
  font-family: var(--mdx-font-mono);
  font-size: 0.87em;
  font-variant-ligatures: var(--mdx-ligatures);
  padding: 0.14em 0.42em;
  border-radius: 5px;
  background: var(--orca-muted);
  border: 1px solid color-mix(in srgb, var(--orca-border) 75%, transparent);
  color: var(--orca-foreground);
  word-break: break-word;
}

.mdx-kbd {
  display: inline-block;
  font-family: var(--mdx-font-mono);
  font-size: 0.8em;
  line-height: 1.3;
  padding: 0.14em 0.48em;
  border-radius: 5px;
  background: var(--orca-card);
  color: var(--orca-foreground);
  border: 1px solid var(--orca-border);
  box-shadow: 0 1px 0 var(--orca-border);
  vertical-align: 0.04em;
}

/* Links */
.mdx-link {
  color: var(--mdx-blue);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--mdx-blue) 40%, transparent);
  text-underline-offset: 3px;
  transition: text-decoration-color 120ms ease, opacity 120ms ease;
}

.mdx-link:hover {
  text-decoration-color: var(--mdx-blue);
}

.mdx-ext-svg {
  width: 12px;
  height: 12px;
  margin-left: 4px;
  opacity: 0.72;
  vertical-align: -1px;
}

.mdx-link-relative {
  color: var(--orca-foreground);
  text-decoration-style: dashed;
  text-decoration-color: var(--orca-muted-foreground);
  cursor: default;
}

.mdx-link-sanitized {
  color: var(--orca-muted-foreground);
  text-decoration: line-through;
  cursor: not-allowed;
}

/* Code Blocks */
.mdx-code-block {
  margin: 1.15em 0;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  overflow: hidden;
}

.mdx-code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 10px 6px 12px;
  border-bottom: 1px solid var(--orca-border);
  background: color-mix(in srgb, var(--orca-muted) 65%, var(--orca-card));
  font-size: 12px;
}

.mdx-code-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mdx-code-lang {
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--orca-muted-foreground);
}

.mdx-code-title {
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  color: var(--orca-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mdx-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.mdx-copy-btn:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.mdx-copy-btn.is-copied {
  color: var(--mdx-green);
  border-color: color-mix(in srgb, var(--mdx-green) 45%, var(--orca-border));
}

.mdx-copy-btn .mdx-icon {
  width: 13px;
  height: 13px;
}

.mdx-code-pre {
  margin: 0;
  padding: 13px 15px;
  overflow-x: auto;
  font-family: var(--mdx-font-mono);
  font-size: var(--mdx-code-size);
  line-height: var(--mdx-code-line-height);
  font-variant-ligatures: var(--mdx-ligatures);
  tab-size: 2;
}

.mdx-code-pre code {
  font-family: inherit;
  background: none;
  padding: 0;
  border: 0;
}

/* Syntax highlighting tokens */
.hljs-keyword,
.hljs-selector-tag,
.hljs-doctag,
.hljs-meta .hljs-keyword { color: var(--hljs-keyword); font-weight: 500; }
.hljs-string,
.hljs-regexp,
.hljs-template-tag,
.hljs-template-variable { color: var(--hljs-string); }
.hljs-title,
.hljs-title\\.function_,
.hljs-section,
.hljs-selector-id { color: var(--hljs-title); }
.hljs-number,
.hljs-literal,
.hljs-variable,
.hljs-symbol { color: var(--hljs-number); }
.hljs-type,
.hljs-built_in,
.hljs-title\\.class_ { color: var(--hljs-type); }
.hljs-attr,
.hljs-attribute,
.hljs-property,
.hljs-name,
.hljs-tag { color: var(--hljs-attr); }
.hljs-comment,
.hljs-quote { color: var(--hljs-comment); font-style: italic; }
.hljs-addition { color: var(--hljs-addition); }
.hljs-deletion { color: var(--hljs-deletion); }

/* Tables */
.mdx-table-wrap {
  margin: 1.15em 0;
  overflow-x: auto;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
}

.mdx-table,
.mdx-table-wrap table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92em;
  background: var(--orca-card);
}

.mdx-table th,
.mdx-table td,
.mdx-table-wrap th,
.mdx-table-wrap td {
  padding: 8px 12px;
  text-align: left;
  border-bottom: 1px solid var(--orca-border);
}

.mdx-table th,
.mdx-table-wrap th {
  font-weight: 600;
  background: color-mix(in srgb, var(--orca-muted) 65%, var(--orca-card));
  color: var(--orca-foreground);
}

.mdx-table tbody tr:last-child td,
.mdx-table-wrap tbody tr:last-child td {
  border-bottom: 0;
}

.mdx-table tbody tr:nth-child(even) td {
  background: color-mix(in srgb, var(--orca-muted) 26%, transparent);
}

[data-align="center"] { text-align: center !important; }
[data-align="right"] { text-align: right !important; }
[data-align="left"] { text-align: left !important; }

/* Callouts / Admonitions */
.mdx-callout {
  --callout-accent: var(--mdx-blue);
  margin: 1.15em 0;
  padding: 12px 15px;
  border-radius: var(--mdx-radius);
  border: 1px solid color-mix(in srgb, var(--callout-accent) 28%, var(--orca-border));
  border-left: 3.5px solid var(--callout-accent);
  background: color-mix(in srgb, var(--callout-accent) 7%, var(--orca-card));
}

html.dark .mdx-callout,
html[data-theme="dark"] .mdx-callout {
  background: color-mix(in srgb, var(--callout-accent) 11%, var(--orca-card));
}

.mdx-callout-note,
.mdx-callout-info { --callout-accent: var(--mdx-blue); }
.mdx-callout-tip { --callout-accent: var(--mdx-green); }
.mdx-callout-warning,
.mdx-callout-caution { --callout-accent: var(--mdx-amber); }
.mdx-callout-danger { --callout-accent: var(--mdx-red); }
.mdx-callout-important { --callout-accent: var(--mdx-purple); }

.mdx-callout-header {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.92em;
  font-weight: 650;
  color: var(--callout-accent);
  margin-bottom: 5px;
}

.mdx-callout-body {
  font-size: 0.95em;
  color: var(--orca-foreground);
}

.mdx-callout-body > :first-child { margin-top: 0; }
.mdx-callout-body > :last-child { margin-bottom: 0; }

/* Interactive Tabs */
.mdx-tabs {
  margin: 1.15em 0;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  overflow: hidden;
}

.mdx-tabs-list {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 6px 8px 0;
  background: color-mix(in srgb, var(--orca-muted) 65%, var(--orca-card));
  border-bottom: 1px solid var(--orca-border);
}

.mdx-tab-btn {
  position: relative;
  padding: 6px 12px 7px;
  border: 0;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border-radius: 6px 6px 0 0;
  transition: color 120ms ease, background 120ms ease;
}

.mdx-tab-btn:hover {
  color: var(--orca-foreground);
  background: color-mix(in srgb, var(--orca-accent) 60%, transparent);
}

.mdx-tab-btn.is-active {
  color: var(--orca-foreground);
  font-weight: 600;
  background: var(--orca-card);
  box-shadow: inset 1px 1px 0 var(--orca-border), inset -1px 0 0 var(--orca-border);
}

.mdx-tab-btn.is-active::after {
  content: "";
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: -1px;
  height: 2px;
  background: var(--mdx-blue);
  border-radius: 2px 2px 0 0;
}

.mdx-tab-btn:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: -2px;
}

.mdx-tab-panel {
  padding: 14px 16px;
}

.mdx-tab-panel > :first-child { margin-top: 0; }
.mdx-tab-panel > :last-child { margin-bottom: 0; }

/* Steps */
.mdx-steps {
  list-style: none;
  margin: 1.25em 0;
  padding: 0 !important;
}

.mdx-step {
  position: relative;
  display: flex;
  gap: 14px;
  padding-bottom: 18px;
}

.mdx-step:last-child {
  padding-bottom: 0;
}

.mdx-step:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 12px;
  top: 28px;
  bottom: 2px;
  width: 1.5px;
  background: var(--orca-border);
}

.mdx-step-marker {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  font-weight: 700;
  background: var(--orca-secondary);
  color: var(--orca-secondary-foreground);
  border: 1px solid var(--orca-border);
  margin-top: 1px;
}

.mdx-step-content {
  flex: 1;
  min-width: 0;
}

.mdx-step-title {
  font-weight: 650;
  font-size: 1.02em;
  color: var(--orca-foreground);
  margin-bottom: 4px;
}

.mdx-step-body > :first-child { margin-top: 0; }
.mdx-step-body > :last-child { margin-bottom: 0; }

/* Cards Grid */
.mdx-cards {
  display: grid;
  grid-template-columns: repeat(var(--mdx-card-cols, 2), minmax(0, 1fr));
  gap: 12px;
  margin: 1.15em 0;
}

@media (max-width: 560px) {
  .mdx-cards {
    grid-template-columns: 1fr;
  }
}

.mdx-card {
  padding: 14px 16px;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-card-foreground);
  transition: border-color 140ms ease, background 140ms ease;
}

.mdx-card:hover {
  border-color: color-mix(in srgb, var(--mdx-blue) 40%, var(--orca-border));
}

.mdx-card-header {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 650;
  font-size: 0.98em;
  color: var(--orca-foreground);
}

.mdx-card-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  color: var(--orca-foreground);
}

.mdx-card-link:hover {
  color: var(--mdx-blue);
}

.mdx-card-icon {
  font-size: 1em;
}

.mdx-card-desc {
  margin: 5px 0 0 !important;
  font-size: 0.9em;
  color: var(--orca-muted-foreground);
}

.mdx-card-body {
  margin-top: 8px;
  font-size: 0.92em;
}

.mdx-card-body > :first-child { margin-top: 0; }
.mdx-card-body > :last-child { margin-bottom: 0; }

/* Details / Accordion */
.mdx-accordion-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 1.15em 0;
}

.mdx-accordion-group .mdx-accordion {
  margin: 0;
}

.mdx-accordion {
  margin: 1em 0;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  overflow: hidden;
}

.mdx-accordion-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  font-weight: 600;
  font-size: 0.95em;
  cursor: pointer;
  user-select: none;
  list-style: none;
  transition: background 120ms ease;
}

.mdx-accordion-summary::-webkit-details-marker {
  display: none;
}

.mdx-accordion-summary:hover {
  background: var(--orca-accent);
}

.mdx-accordion-body {
  padding: 12px 14px 14px;
  border-top: 1px solid var(--orca-border);
}

.mdx-accordion-body > :first-child { margin-top: 0; }
.mdx-accordion-body > :last-child { margin-bottom: 0; }

/* Badges */
.mdx-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 0.78em;
  font-weight: 600;
  line-height: 1.5;
  vertical-align: 0.05em;
  background: var(--orca-secondary);
  color: var(--orca-secondary-foreground);
  border: 1px solid var(--orca-border);
}

.mdx-badge-info,
.mdx-badge-accent {
  background: color-mix(in srgb, var(--mdx-blue) 14%, var(--orca-card));
  color: var(--mdx-blue);
  border-color: color-mix(in srgb, var(--mdx-blue) 30%, transparent);
}

.mdx-badge-success {
  background: color-mix(in srgb, var(--mdx-green) 14%, var(--orca-card));
  color: var(--mdx-green);
  border-color: color-mix(in srgb, var(--mdx-green) 30%, transparent);
}

.mdx-badge-warning {
  background: color-mix(in srgb, var(--mdx-amber) 14%, var(--orca-card));
  color: var(--mdx-amber);
  border-color: color-mix(in srgb, var(--mdx-amber) 32%, transparent);
}

.mdx-badge-danger {
  background: color-mix(in srgb, var(--mdx-red) 14%, var(--orca-card));
  color: var(--mdx-red);
  border-color: color-mix(in srgb, var(--mdx-red) 32%, transparent);
}

/* Unknown Custom JSX Component Card */
.mdx-custom-component {
  margin: 1.15em 0;
  border-radius: var(--mdx-radius);
  border: 1px dashed color-mix(in srgb, var(--orca-muted-foreground) 45%, var(--orca-border));
  background: color-mix(in srgb, var(--orca-muted) 38%, var(--orca-card));
  overflow: hidden;
}

.mdx-custom-component-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 12px;
  background: color-mix(in srgb, var(--orca-muted) 65%, var(--orca-card));
}

.mdx-custom-component-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.mdx-custom-component-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--mdx-purple);
}

.mdx-custom-component-badge code {
  font-family: inherit;
}

.mdx-custom-component-hint {
  font-size: 11px;
  font-weight: 500;
  color: var(--orca-muted-foreground);
  padding: 1px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--orca-card) 85%, transparent);
  border: 1px solid var(--orca-border);
}

.mdx-custom-component-props {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.mdx-prop-chip {
  display: inline-flex;
  align-items: baseline;
  padding: 2px 7px;
  border-radius: 5px;
  font-family: var(--mdx-font-mono);
  font-size: 11.5px;
  line-height: 1.45;
  background: var(--orca-card);
  border: 1px solid var(--orca-border);
  color: var(--orca-muted-foreground);
  max-width: 100%;
  word-break: break-word;
}

.mdx-prop-resolved {
  border-color: color-mix(in srgb, var(--mdx-blue) 35%, var(--orca-border));
  background: color-mix(in srgb, var(--mdx-blue) 6%, var(--orca-card));
}

.mdx-prop-key {
  color: var(--hljs-attr);
  flex-shrink: 0;
  white-space: nowrap;
}
.mdx-prop-str { color: var(--hljs-string); }
.mdx-prop-val { color: var(--hljs-number); }

.mdx-fm-resolved {
  border-bottom: 1px dotted color-mix(in srgb, var(--mdx-blue) 55%, var(--orca-border));
  padding: 0 1px;
  border-radius: 2px;
  transition: background 120ms ease;
}

.mdx-fm-resolved:hover {
  background: color-mix(in srgb, var(--mdx-blue) 12%, transparent);
}

/* Inline SVG wrapper */
.mdx-svg-wrap {
  margin: 1.15em 0;
  padding: 14px;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
  background: var(--orca-card);
  overflow-x: auto;
  text-align: center;
}

.mdx-svg-wrap svg {
  display: inline-block;
  max-width: 100%;
  height: auto;
  vertical-align: middle;
}

.mdx-custom-component-body {
  padding: 12px 14px;
  border-top: 1px dashed color-mix(in srgb, var(--orca-muted-foreground) 35%, var(--orca-border));
  background: var(--orca-card);
}

.mdx-custom-component-body > :first-child { margin-top: 0; }
.mdx-custom-component-body > :last-child { margin-bottom: 0; }

.mdx-inline-component {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px dashed color-mix(in srgb, var(--mdx-purple) 45%, var(--orca-border));
  background: color-mix(in srgb, var(--mdx-purple) 8%, var(--orca-card));
  font-size: 0.88em;
}

.mdx-inline-component-tag {
  font-family: var(--mdx-font-mono);
  font-size: 0.9em;
  color: var(--mdx-purple);
  font-weight: 600;
}

/* JSX Expressions */
.mdx-expr-chip {
  display: inline-block;
  font-family: var(--mdx-font-mono);
  font-size: 0.84em;
  padding: 0.1em 0.45em;
  border-radius: 5px;
  background: color-mix(in srgb, var(--mdx-purple) 10%, var(--orca-muted));
  color: var(--mdx-purple);
  border: 1px solid color-mix(in srgb, var(--mdx-purple) 26%, var(--orca-border));
}

.mdx-expr-block {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 1em 0;
  padding: 8px 12px;
  border-radius: var(--mdx-radius);
  border: 1px solid color-mix(in srgb, var(--mdx-purple) 28%, var(--orca-border));
  background: color-mix(in srgb, var(--mdx-purple) 7%, var(--orca-card));
  overflow-x: auto;
}

.mdx-expr-label {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--mdx-purple);
  flex-shrink: 0;
}

.mdx-expr-code {
  font-family: var(--mdx-font-mono);
  font-size: 12.5px;
  color: var(--orca-foreground);
}

.mdx-raw-tag {
  display: inline-block;
  max-width: 100%;
  font-family: var(--mdx-font-mono);
  font-size: 0.84em;
  line-height: 1.55;
  padding: 0.25em 0.55em;
  border-radius: 6px;
  border: 1px dashed var(--orca-border);
  background: var(--orca-muted);
  color: var(--orca-muted-foreground);
  white-space: pre-wrap;
  word-break: break-word;
}

/* Images & Placeholders */
.mdx-figure {
  margin: 1.15em 0;
  text-align: center;
}

.mdx-image {
  max-width: 100%;
  height: auto;
  border-radius: var(--mdx-radius);
  border: 1px solid var(--orca-border);
}

.mdx-figcaption {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--orca-muted-foreground);
}

.mdx-image-placeholder {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 1.15em 0;
  padding: 12px 14px;
  border-radius: var(--mdx-radius);
  border: 1px dashed var(--orca-border);
  background: color-mix(in srgb, var(--orca-muted) 55%, var(--orca-card));
}

.mdx-image-placeholder-icon {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--orca-card);
  border: 1px solid var(--orca-border);
  color: var(--orca-muted-foreground);
  flex-shrink: 0;
}

.mdx-image-placeholder-icon .mdx-icon {
  width: 18px;
  height: 18px;
}

.mdx-image-placeholder-body {
  flex: 1;
  min-width: 0;
}

.mdx-image-placeholder-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.mdx-image-placeholder-alt {
  font-weight: 600;
  font-size: 13.5px;
  color: var(--orca-foreground);
}

.mdx-image-placeholder-badge {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--orca-secondary);
  color: var(--orca-muted-foreground);
  border: 1px solid var(--orca-border);
}

.mdx-image-placeholder-src {
  display: block;
  margin-top: 3px;
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  color: var(--orca-muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Footnotes */
.mdx-fn-ref a {
  display: inline-block;
  padding: 0 3px;
  font-size: 0.78em;
  font-weight: 600;
  color: var(--mdx-blue);
  text-decoration: none;
}

.mdx-fn-ref a:hover {
  text-decoration: underline;
}

.mdx-footnotes {
  margin-top: 2.5em;
  padding-top: 1.25em;
  border-top: 1px solid var(--orca-border);
  font-size: 0.88em;
  color: var(--orca-muted-foreground);
}

.mdx-footnotes-title {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--orca-muted-foreground);
}

.mdx-footnotes-list {
  margin: 0;
  padding-left: 1.4em;
}

.mdx-footnote-item {
  margin: 6px 0;
  scroll-margin-top: 56px;
}

.mdx-footnote-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.mdx-footnote-body {
  flex: 1;
}

.mdx-footnote-body > p {
  margin: 0;
}

.mdx-footnote-back {
  color: var(--mdx-blue);
  text-decoration: none;
  font-size: 0.9em;
}

/* Empty State */
.mdx-empty-state {
  margin: 48px auto;
  padding: 28px 24px;
  max-width: 420px;
  text-align: center;
  border-radius: var(--mdx-radius);
  border: 1px dashed var(--orca-border);
  background: var(--orca-card);
}

.mdx-empty-state p {
  margin: 0 0 6px;
  font-weight: 600;
  color: var(--orca-foreground);
}

.mdx-empty-state span {
  font-size: 13px;
  color: var(--orca-muted-foreground);
}
`
