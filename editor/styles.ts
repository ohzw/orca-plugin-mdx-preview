export const MDX_PREVIEW_STYLES = `
:root {
  color-scheme: light;
  --mdx-font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", Roboto, sans-serif;
  --mdx-font-mono: var(--orca-font-mono, "SF Mono", SFMono-Regular, "Cascadia Mono", "Cascadia Code", Menlo, Consolas, "Liberation Mono", ui-monospace, monospace);
  --mdx-font-size: 14px;
  --mdx-code-size: 1em;
  --mdx-line-height: 1.7;
  --mdx-code-line-height: 1.55;
  --mdx-reading-measure: 60em;
  --mdx-page-gutter: 32px;
  --mdx-ligatures: normal;
  --mdx-radius: var(--orca-radius, 8px);

  /* Orca native editor-surface & quiet translucent overlays (Light) */
  --mdx-surface: var(--orca-background, #ffffff);
  --mdx-surface-subtle: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 2%, var(--mdx-surface));
  --mdx-surface-elevated: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 3.5%, var(--mdx-surface));
  --mdx-surface-hover: var(--orca-accent, #f5f5f5);
  --mdx-border: var(--orca-border, #e5e5e5);
  --mdx-border-subtle: color-mix(in srgb, var(--orca-border, #e5e5e5) 75%, transparent);

  /* Orca native Markdown preview surfaces (Light) */
  --mdx-inline-code-bg: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 7%, transparent);
  --mdx-code-bg: color-mix(in srgb, var(--orca-muted, #f5f5f5) 85%, var(--mdx-surface));
  --mdx-code-border: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 8%, transparent);
  --mdx-quote-fg: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 60%, transparent);
  --mdx-quote-bg: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 2%, transparent);
  --mdx-table-border: var(--orca-border, #e5e5e5);
  --mdx-table-head-bg: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 4%, transparent);
  --mdx-table-stripe-bg: color-mix(in srgb, var(--orca-foreground, #0a0a0a) 1.6%, transparent);

  /* Orca native semantic & link accents (Light) */
  --mdx-link: #0969da;
  --mdx-blue: #0969da;
  --mdx-green: #147638;
  --mdx-amber: #ca8a04;
  --mdx-red: var(--orca-destructive, #e40014);
  --mdx-purple: #8250df;

  /* Orca native syntax highlighting (Light Plus) */
  --hljs-keyword: #0000ff;
  --hljs-string: #a31515;
  --hljs-title: #795e26;
  --hljs-number: #098658;
  --hljs-type: #267f99;
  --hljs-attr: #001080;
  --hljs-comment: #008000;
  --hljs-addition: #098658;
  --hljs-deletion: #a31515;
}

html.dark,
html[data-theme="dark"] {
  color-scheme: dark;

  /*
   * Orca's native Markdown preview paints on --editor-surface (#1e1e1e on default Dark),
   * whereas --orca-background in plugin frames is --background (#0a0a0a).
   * Mixing --orca-card (#171717) 53% with --orca-muted (#262626) yields #1e1e1e on default Dark
   * and smoothly tracks custom dark themes.
   */
  --mdx-surface: color-mix(in srgb, var(--orca-card, #171717) 53%, var(--orca-muted, #262626));
  --mdx-surface-subtle: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 2.5%, var(--mdx-surface));
  --mdx-surface-elevated: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 4.5%, var(--mdx-surface));
  --mdx-surface-hover: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 8%, var(--mdx-surface));
  --mdx-border: var(--orca-border, rgba(255, 255, 255, 0.07));
  --mdx-border-subtle: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 8%, var(--orca-border, rgba(255, 255, 255, 0.07)));

  /* Orca native Markdown preview surfaces (Dark) */
  --mdx-inline-code-bg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 10%, transparent);
  --mdx-code-bg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 6%, transparent);
  --mdx-code-border: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 6%, transparent);
  --mdx-quote-fg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 72%, transparent);
  --mdx-quote-bg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 2.5%, transparent);
  --mdx-table-border: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 8%, var(--orca-border, rgba(255, 255, 255, 0.07)));
  --mdx-table-head-bg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 6%, transparent);
  --mdx-table-stripe-bg: color-mix(in srgb, var(--orca-foreground, #f0f0f0) 2%, transparent);

  /* Orca native semantic & link accents (Dark) */
  --mdx-link: #58a6ff;
  --mdx-blue: #4493f8;
  --mdx-green: #86efac;
  --mdx-amber: #eab308;
  --mdx-red: var(--orca-destructive, #ff6568);
  --mdx-purple: #ab7df8;

  /* Orca native syntax highlighting (Dark Plus) */
  --hljs-keyword: #569cd6;
  --hljs-string: #ce9178;
  --hljs-title: #dcdcaa;
  --hljs-number: #b5cea8;
  --hljs-type: #4ec9b0;
  --hljs-attr: #9cdcfe;
  --hljs-comment: #6a9955;
  --hljs-addition: #b5cea8;
  --hljs-deletion: #ce9178;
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
  background: var(--mdx-surface);
  color: var(--orca-foreground, #0a0a0a);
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
  background: var(--mdx-surface);
  color: var(--orca-foreground);
}

/* Sticky minimal top toolbar aligned with Orca .editor-header (32px) */
.mdx-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 32px;
  padding: 3px 14px;
  background: color-mix(in srgb, var(--mdx-surface) 92%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--mdx-border-subtle);
  font-size: 12px;
  line-height: 1.3;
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
  padding: 1px 7px;
  border-radius: 5px;
  font-family: var(--mdx-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  background: var(--mdx-surface-elevated);
  color: var(--orca-muted-foreground);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-mode-pill.is-fallback {
  background: color-mix(in srgb, var(--mdx-amber) 12%, transparent);
  color: var(--mdx-amber);
  border-color: color-mix(in srgb, var(--mdx-amber) 35%, transparent);
}

.mdx-topbar-meta {
  color: var(--orca-muted-foreground);
  font-size: 11.5px;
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
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.mdx-toc-toggle:hover,
.mdx-toc-toggle[aria-expanded="true"] {
  border-color: var(--mdx-border-subtle);
  background: var(--mdx-surface-hover);
  color: var(--orca-foreground);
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

/* Topbar View Settings toggle & popover */
.mdx-view-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.mdx-view-toggle:hover,
.mdx-view-toggle[aria-expanded="true"] {
  border-color: var(--mdx-border-subtle);
  background: var(--mdx-surface-hover);
  color: var(--orca-foreground);
}

.mdx-view-toggle:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: 1px;
}

.mdx-view-toggle .mdx-icon {
  width: 13px;
  height: 13px;
}

.mdx-view-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--mdx-blue);
  display: inline-block;
  flex-shrink: 0;
}

.mdx-view-dot[hidden] {
  display: none;
}

.mdx-view-popover {
  position: fixed;
  top: 38px;
  right: 14px;
  z-index: 30;
  width: 280px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 52px);
  overflow-y: auto;
  padding: 10px 12px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--orca-background, var(--mdx-surface)) 92%, var(--mdx-surface));
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
  box-shadow: 0 10px 28px color-mix(in srgb, #000000 12%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  font-size: 12px;
  line-height: 1.35;
}

html.dark .mdx-view-popover,
html[data-theme="dark"] .mdx-view-popover {
  box-shadow: 0 12px 32px color-mix(in srgb, #000000 38%, transparent);
}

.mdx-view-popover[hidden] {
  display: none;
}

.mdx-view-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  padding-bottom: 7px;
  border-bottom: 1px solid var(--mdx-border-subtle);
}

.mdx-view-popover-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--orca-muted-foreground);
}

.mdx-view-reset {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--mdx-link);
  font-family: var(--mdx-font-sans);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, opacity 120ms ease;
}

.mdx-view-reset:hover:not(:disabled) {
  background: var(--mdx-surface-hover);
}

.mdx-view-reset:disabled {
  color: var(--orca-muted-foreground);
  opacity: 0.45;
  cursor: default;
}

.mdx-view-reset:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: 1px;
}

.mdx-view-groups {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.mdx-view-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mdx-view-row-inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.mdx-view-label {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--orca-muted-foreground);
}

.mdx-view-segmented {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--mdx-surface-elevated);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-view-seg-btn {
  height: 23px;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 100ms ease, color 100ms ease, box-shadow 100ms ease;
}

.mdx-view-seg-btn:hover:not(.is-active) {
  color: var(--orca-foreground);
  background: var(--mdx-surface-hover);
}

.mdx-view-seg-btn.is-active {
  background: var(--mdx-surface);
  color: var(--orca-foreground);
  font-weight: 600;
  box-shadow: 0 1px 2px color-mix(in srgb, #000000 12%, transparent);
}

.mdx-view-seg-btn:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: -1px;
}

.mdx-view-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--mdx-surface-elevated);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-view-step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 22px;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--orca-foreground);
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 100ms ease, color 100ms ease, opacity 100ms ease;
}

.mdx-view-step-btn:hover:not(:disabled) {
  background: var(--mdx-surface-hover);
}

.mdx-view-step-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.mdx-view-step-btn:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: -1px;
}

.mdx-view-step-value {
  min-width: 52px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--orca-muted-foreground);
}

.mdx-view-step-value.is-custom {
  background: var(--mdx-surface);
  color: var(--mdx-link);
  font-weight: 600;
}

/* Main scroll container matching Orca .scrollbar-editor */
.mdx-layout {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-behavior: smooth;
  scrollbar-width: thin;
  scrollbar-color: #79797966 transparent;
}

.mdx-layout::-webkit-scrollbar {
  width: 14px;
  height: 14px;
}

.mdx-layout::-webkit-scrollbar-track {
  background: transparent;
}

.mdx-layout::-webkit-scrollbar-thumb {
  background: #79797966;
  background-clip: padding-box;
  border: 3px solid transparent;
  border-radius: 7px;
}

.mdx-layout::-webkit-scrollbar-thumb:hover {
  background: #797979b3;
  background-clip: padding-box;
  border: 3px solid transparent;
}

/* Inner non-scrolling stage so 100cqi equals the exact scrollport width (excluding scrollbars) */
.mdx-stage {
  position: relative;
  width: 100%;
  min-height: 100%;
  container-type: inline-size;
  container-name: mdx-stage;
}

/* Floating Outline panel aligned with Orca .markdown-toc-panel */
.mdx-toc-panel {
  position: sticky;
  top: 12px;
  float: right;
  width: 232px;
  max-height: calc(100vh - 64px);
  overflow-y: auto;
  margin: 16px 18px 16px 0;
  padding: 10px 8px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--orca-background, var(--mdx-surface)) 86%, var(--mdx-surface));
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
  box-shadow: 0 8px 24px color-mix(in srgb, #000000 16%, transparent);
  z-index: 15;
}

.mdx-toc-panel[hidden] {
  display: none;
}

.mdx-toc-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--orca-muted-foreground);
  margin: 0 0 6px;
  padding: 0 6px;
}

.mdx-toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.mdx-toc-link {
  display: block;
  padding: 4px 8px;
  border-radius: 6px;
  color: var(--orca-muted-foreground);
  text-decoration: none;
  font-size: 12px;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 100ms ease, color 100ms ease;
}

.mdx-toc-link:hover {
  background: var(--mdx-surface-hover);
  color: var(--orca-foreground);
}

.mdx-toc-depth-1 { padding-left: 8px; font-weight: 600; color: var(--orca-foreground); }
.mdx-toc-depth-2 { padding-left: 14px; }
.mdx-toc-depth-3 { padding-left: 24px; }
.mdx-toc-depth-4,
.mdx-toc-depth-5,
.mdx-toc-depth-6 { padding-left: 34px; font-size: 11.5px; }

/* Content column matching Orca .markdown-preview padding (24px 32px) & 60em measure */
.mdx-container {
  max-width: calc(var(--mdx-reading-measure) + var(--mdx-page-gutter) * 2);
  margin: 0 auto;
  padding: 24px var(--mdx-page-gutter) 64px;
}

@media (max-width: 640px) {
  :root {
    --mdx-page-gutter: 16px;
  }
  .mdx-container {
    padding: 18px var(--mdx-page-gutter) 48px;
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
  margin-bottom: 16px;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  border: 1px solid color-mix(in srgb, var(--mdx-amber) 30%, var(--mdx-border));
  border-left: 3px solid var(--mdx-amber);
  background: color-mix(in srgb, var(--mdx-amber) 8%, transparent);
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
  border-radius: 5px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 500;
  background: color-mix(in srgb, var(--mdx-amber) 14%, transparent);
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

/* YAML Frontmatter Card aligned with Orca native Front Matter box tone */
.mdx-frontmatter {
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: 6px;
  background: var(--mdx-surface-subtle);
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-frontmatter-error {
  border-left: 3px solid var(--mdx-red);
}

.mdx-fm-bar {
  display: none;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 12px;
  border: 0;
  background: transparent;
  color: var(--orca-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background 120ms ease;
}

.mdx-fm-bar:hover {
  background: var(--mdx-surface-hover);
}

.mdx-fm-bar:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: -2px;
}

.mdx-fm-bar-left {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.mdx-fm-bar-label {
  font-weight: 500;
  color: var(--orca-foreground);
}

.mdx-fm-bar-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 600;
  background: var(--mdx-surface-elevated);
  color: var(--orca-muted-foreground);
}

.mdx-fm-bar-badge-error {
  background: color-mix(in srgb, var(--mdx-red) 14%, transparent);
  color: var(--mdx-red);
}

.mdx-fm-bar-preview {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--orca-muted-foreground);
}

.mdx-frontmatter.is-expanded .mdx-fm-bar .mdx-chevron {
  transform: rotate(90deg);
}

.mdx-fm-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}

.mdx-fm-eyebrow {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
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
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 11.5px;
  background: var(--mdx-surface-elevated);
  border: 1px solid var(--mdx-border-subtle);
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
  font-size: 1.18em;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.015em;
  color: var(--orca-foreground);
}

.mdx-fm-desc {
  margin: 4px 0 0;
  font-size: 0.92em;
  color: var(--orca-muted-foreground);
  line-height: 1.55;
}

.mdx-fm-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.mdx-fm-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 500;
  background: color-mix(in srgb, var(--mdx-blue) 11%, transparent);
  color: var(--mdx-blue);
}

.mdx-fm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 5px 16px;
  margin: 10px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--mdx-border-subtle);
  font-size: 12px;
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
  background: var(--mdx-inline-code-bg);
}

.mdx-fm-chip {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--mdx-surface-elevated);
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
  background: var(--mdx-code-bg);
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  overflow-x: auto;
}

/* Collapsible Imports / Exports bar */
.mdx-esm-bar {
  margin-bottom: 16px;
  border-radius: 6px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
  overflow: hidden;
}

.mdx-esm-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 12px;
  font-size: 12px;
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
  background: var(--mdx-surface-hover);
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
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  font-family: var(--mdx-font-mono);
  font-size: 11px;
  font-weight: 600;
  background: var(--mdx-surface-elevated);
  color: var(--orca-muted-foreground);
}

.mdx-esm-hint {
  font-size: 11px;
  color: var(--orca-muted-foreground);
}

.mdx-esm-body {
  border-top: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-code-bg);
}

/* Prose typography matching Orca .markdown-body verbatim */
.mdx-prose > :first-child {
  margin-top: 0;
}

.mdx-prose > :last-child {
  margin-bottom: 0;
}

.mdx-heading {
  position: relative;
  margin-top: 1.5em;
  margin-bottom: 0.5em;
  font-weight: 600;
  line-height: 1.3;
  color: var(--orca-foreground);
  scroll-margin-top: 44px;
}

.mdx-heading.is-highlighted {
  animation: mdx-heading-flash 1.2s ease;
}

@keyframes mdx-heading-flash {
  0% { background: color-mix(in srgb, var(--mdx-blue) 22%, transparent); border-radius: 4px; }
  100% { background: transparent; }
}

.mdx-h1 {
  font-size: 1.85em;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.mdx-h2 { font-size: 1.4em; }
.mdx-h3 { font-size: 1.15em; }
.mdx-h4 { font-size: 1em; }
.mdx-h5 { font-size: 0.92em; color: var(--orca-muted-foreground); }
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
  color: var(--mdx-link);
  opacity: 1;
}

.mdx-prose p {
  margin: 0.75em 0;
}

.mdx-prose dl {
  margin: 0.85em 0;
}

.mdx-prose dt {
  margin-top: 0.65em;
  font-weight: 600;
  color: var(--orca-foreground);
}

.mdx-prose dt:first-child {
  margin-top: 0;
}

.mdx-prose dd {
  margin: 0.2em 0 0.5em 1.25em;
  color: var(--orca-foreground);
}

.mdx-prose footer {
  margin-top: 1.5em;
  padding-top: 0.75em;
  border-top: 1px solid var(--mdx-border-subtle);
  font-size: 0.86em;
  color: var(--orca-muted-foreground);
}

.mdx-prose pre:not(.mdx-code-pre) {
  margin: 1em 0;
  padding: 12px 16px;
  border-radius: 8px;
  border: 1px solid var(--mdx-code-border);
  background: var(--mdx-code-bg);
  overflow-x: auto;
  font-family: var(--mdx-font-mono);
  font-size: var(--mdx-code-size);
  line-height: var(--mdx-code-line-height);
}

.mdx-prose ul,
.mdx-prose ol {
  margin: 0.75em 0;
  padding-left: 1.5em;
}

.mdx-prose ul {
  list-style: disc outside;
}

.mdx-prose ol {
  list-style: decimal;
}

.mdx-prose ul ul {
  list-style: circle;
}

.mdx-prose ul ul ul {
  list-style: square;
}

.mdx-prose li {
  margin: 0.25em 0;
}

.mdx-prose li > p {
  margin: 0.25em 0;
}

.mdx-task-list {
  list-style: none !important;
  padding-left: 0 !important;
}

.mdx-task-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  list-style: none;
}

.mdx-task-item.is-checked .mdx-task-content {
  color: var(--orca-muted-foreground);
}

/* Task checkbox matching Orca .markdown-body li>input[type=checkbox] */
.mdx-checkbox {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-top: 3px;
  border-radius: 4px;
  border: 1.5px solid color-mix(in srgb, var(--orca-foreground) 55%, transparent);
  background: transparent;
  color: var(--orca-primary-foreground);
  flex-shrink: 0;
}

.mdx-checkbox.is-checked {
  background: var(--orca-primary);
  border-color: var(--orca-primary);
  color: var(--orca-primary-foreground);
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

/* Blockquote matching Orca .markdown-body blockquote */
.mdx-blockquote {
  margin: 0.75em 0;
  padding: 0.5em 1em;
  border-left: 3px solid var(--mdx-border);
  background: var(--mdx-quote-bg);
  border-radius: 0 6px 6px 0;
  color: var(--mdx-quote-fg);
}

.mdx-blockquote > :first-child { margin-top: 0; }
.mdx-blockquote > :last-child { margin-bottom: 0; }

/* Horizontal rule matching Orca .markdown-body hr */
.mdx-hr {
  border: none;
  border-top: 1px solid var(--mdx-border);
  margin: 2em 0;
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

/* Inline code matching Orca .markdown-body code */
.mdx-inline-code {
  font-family: var(--mdx-font-mono);
  font-size: 0.88em;
  font-variant-ligatures: var(--mdx-ligatures);
  padding: 0.2em 0.4em;
  border-radius: 5px;
  background: var(--mdx-inline-code-bg);
  color: inherit;
  word-break: break-word;
}

.mdx-kbd {
  display: inline-block;
  font-family: var(--mdx-font-mono);
  font-size: 0.82em;
  line-height: 1.3;
  padding: 0.14em 0.44em;
  border-radius: 5px;
  background: var(--mdx-surface-elevated);
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
  box-shadow: 0 1px 0 var(--mdx-border-subtle);
  vertical-align: 0.04em;
}

/* Links matching Orca .markdown-body a */
.mdx-link {
  color: var(--mdx-link);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
  text-underline-offset: 0.25em;
  transition: text-decoration-color 150ms ease;
}

.mdx-link:hover {
  text-decoration-color: currentColor;
}

.mdx-ext-svg {
  width: 11px;
  height: 11px;
  margin-left: 3px;
  opacity: 0.65;
  vertical-align: -1px;
}

.mdx-link-relative {
  color: var(--orca-muted-foreground);
  text-decoration: underline;
  text-decoration-style: dotted;
  text-decoration-color: color-mix(in srgb, currentColor 50%, transparent);
  text-underline-offset: 0.25em;
  cursor: default;
}

.mdx-link-sanitized {
  color: var(--orca-muted-foreground);
  text-decoration: line-through;
  cursor: not-allowed;
}

/* Code Blocks matching Orca .markdown-body pre */
.mdx-code-block {
  margin: 1em 0;
  border-radius: 8px;
  border: 1px solid var(--mdx-code-border);
  background: var(--mdx-code-bg);
  overflow: hidden;
}

.mdx-code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 10px 5px 14px;
  border-bottom: 1px solid var(--mdx-code-border);
  background: transparent;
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
  font-weight: 500;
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
  gap: 4px;
  height: 22px;
  padding: 0 7px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.mdx-copy-btn:hover {
  background: var(--mdx-surface-hover);
  color: var(--orca-foreground);
}

.mdx-copy-btn.is-copied {
  color: var(--mdx-green);
}

.mdx-copy-btn .mdx-icon {
  width: 12px;
  height: 12px;
}

.mdx-code-pre {
  margin: 0;
  padding: 14px 18px;
  overflow-x: auto;
  font-family: var(--mdx-font-mono);
  font-size: var(--mdx-code-size);
  line-height: var(--mdx-code-line-height);
  font-variant-ligatures: var(--mdx-ligatures);
  tab-size: 2;
}

.mdx-code-pre code {
  font-family: inherit;
  font-size: inherit;
  background: none;
  padding: 0;
  border: 0;
  border-radius: 0;
}

/* Syntax highlighting tokens (Orca Dark Plus / Light Plus) */
.hljs-keyword,
.hljs-selector-tag,
.hljs-doctag,
.hljs-meta .hljs-keyword { color: var(--hljs-keyword); }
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
.hljs-symbol { color: var(--hljs-number); }
.hljs-variable { color: var(--hljs-attr); }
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

/* Tables matching Orca .markdown-body table */
.mdx-table-wrap {
  margin: 1em 0;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: #79797966 transparent;
}

.mdx-table-wrap:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: 2px;
  border-radius: 4px;
}

.mdx-table-wrap::-webkit-scrollbar {
  height: 10px;
}

.mdx-table-wrap::-webkit-scrollbar-track {
  background: transparent;
}

.mdx-table-wrap::-webkit-scrollbar-thumb {
  background: #79797966;
  background-clip: padding-box;
  border: 2px solid transparent;
  border-radius: 5px;
}

.mdx-table-wrap::-webkit-scrollbar-thumb:hover {
  background: #797979b3;
  background-clip: padding-box;
  border: 2px solid transparent;
}

.mdx-table,
.mdx-table-wrap table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.95em;
  background: transparent;
}

.mdx-table caption,
.mdx-table-wrap caption {
  caption-side: top;
  text-align: left;
  font-size: 0.85em;
  font-weight: 500;
  color: var(--orca-muted-foreground);
  padding: 0 0 6px;
}

.mdx-table th,
.mdx-table td,
.mdx-table-wrap th,
.mdx-table-wrap td {
  padding: 8px 14px;
  text-align: left;
  border: 1px solid var(--mdx-table-border);
  vertical-align: top;
}

.mdx-table th,
.mdx-table-wrap th {
  font-size: 0.85em;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: var(--mdx-table-head-bg);
  color: var(--orca-foreground);
}

.mdx-table tbody tr:nth-child(2n) td,
.mdx-table-wrap tbody tr:nth-child(2n) td {
  background: var(--mdx-table-stripe-bg);
}

[data-align="center"] { text-align: center !important; }
[data-align="right"] { text-align: right !important; }
[data-align="left"] { text-align: left !important; }

/* Callouts / Admonitions matching Orca .markdown-body [data-callout] */
.mdx-callout {
  --callout-accent: var(--mdx-blue);
  margin: 0.75em 0;
  padding: 0.45em 1em;
  border-left: 3px solid var(--callout-accent);
  border-radius: 0 6px 6px 0;
  background: color-mix(in srgb, var(--callout-accent) 5%, transparent);
}

html.dark .mdx-callout,
html[data-theme="dark"] .mdx-callout {
  background: color-mix(in srgb, var(--callout-accent) 7%, transparent);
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
  gap: 6px;
  font-size: 0.95em;
  font-weight: 600;
  color: var(--callout-accent);
  margin-bottom: 4px;
}

.mdx-callout-body {
  font-size: 0.96em;
  color: var(--orca-foreground);
}

.mdx-callout-body > :first-child { margin-top: 0; }
.mdx-callout-body > :last-child { margin-bottom: 0; }

/* Interactive Tabs */
.mdx-tabs {
  margin: 1em 0;
  border-radius: 8px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
  overflow: hidden;
}

.mdx-tabs-list {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 5px 8px 0;
  background: var(--mdx-surface-elevated);
  border-bottom: 1px solid var(--mdx-border-subtle);
}

.mdx-tab-btn {
  position: relative;
  padding: 5px 12px 6px;
  border: 0;
  background: transparent;
  color: var(--orca-muted-foreground);
  font-family: var(--mdx-font-sans);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  border-radius: 6px 6px 0 0;
  transition: color 120ms ease, background 120ms ease;
}

.mdx-tab-btn:hover {
  color: var(--orca-foreground);
  background: var(--mdx-surface-hover);
}

.mdx-tab-btn.is-active {
  color: var(--orca-foreground);
  font-weight: 600;
  background: var(--mdx-surface);
  box-shadow: inset 1px 1px 0 var(--mdx-border-subtle), inset -1px 0 0 var(--mdx-border-subtle);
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
  padding: 12px 16px;
  background: var(--mdx-surface);
}

.mdx-tab-panel > :first-child { margin-top: 0; }
.mdx-tab-panel > :last-child { margin-bottom: 0; }

/* Steps */
.mdx-steps {
  list-style: none;
  margin: 1em 0;
  padding: 0 !important;
}

.mdx-step {
  position: relative;
  display: flex;
  gap: 14px;
  padding-bottom: 16px;
}

.mdx-step:last-child {
  padding-bottom: 0;
}

.mdx-step:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 11.5px;
  top: 26px;
  bottom: 2px;
  width: 1px;
  background: var(--mdx-border-subtle);
}

.mdx-step-marker {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-family: var(--mdx-font-mono);
  font-size: 11.5px;
  font-weight: 600;
  background: var(--mdx-surface-elevated);
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
  margin-top: 1px;
}

.mdx-step-content {
  flex: 1;
  min-width: 0;
}

.mdx-step-title {
  font-weight: 600;
  font-size: 1em;
  color: var(--orca-foreground);
  margin-bottom: 3px;
}

.mdx-step-body > :first-child { margin-top: 0; }
.mdx-step-body > :last-child { margin-bottom: 0; }

/* Cards Grid */
.mdx-cards {
  display: grid;
  grid-template-columns: repeat(var(--mdx-card-cols, 2), minmax(0, 1fr));
  gap: 12px;
  margin: 1em 0;
}

@media (max-width: 560px) {
  .mdx-cards {
    grid-template-columns: 1fr;
  }
}

.mdx-card {
  padding: 13px 15px;
  border-radius: 8px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
  color: var(--orca-foreground);
  transition: border-color 140ms ease, background 140ms ease;
}

.mdx-card:hover {
  border-color: color-mix(in srgb, var(--mdx-link) 40%, var(--mdx-border));
}

.mdx-card-header {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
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
  color: var(--mdx-link);
}

.mdx-card-icon {
  font-size: 1em;
}

.mdx-card-desc {
  margin: 4px 0 0 !important;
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
  margin: 1em 0;
}

.mdx-accordion-group .mdx-accordion {
  margin: 0;
}

.mdx-accordion {
  margin: 0.85em 0;
  border-radius: 6px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
  overflow: hidden;
}

.mdx-accordion-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 13px;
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
  background: var(--mdx-surface-hover);
}

.mdx-accordion-body {
  padding: 10px 14px 12px;
  border-top: 1px solid var(--mdx-border-subtle);
}

.mdx-accordion-body > :first-child { margin-top: 0; }
.mdx-accordion-body > :last-child { margin-bottom: 0; }

/* Badges */
.mdx-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 0.78em;
  font-weight: 600;
  line-height: 1.5;
  vertical-align: 0.05em;
  background: var(--mdx-surface-elevated);
  color: var(--orca-foreground);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-badge-info,
.mdx-badge-accent {
  background: color-mix(in srgb, var(--mdx-blue) 12%, transparent);
  color: var(--mdx-blue);
  border-color: color-mix(in srgb, var(--mdx-blue) 30%, transparent);
}

.mdx-badge-success {
  background: color-mix(in srgb, var(--mdx-green) 12%, transparent);
  color: var(--mdx-green);
  border-color: color-mix(in srgb, var(--mdx-green) 30%, transparent);
}

.mdx-badge-warning {
  background: color-mix(in srgb, var(--mdx-amber) 12%, transparent);
  color: var(--mdx-amber);
  border-color: color-mix(in srgb, var(--mdx-amber) 32%, transparent);
}

.mdx-badge-danger {
  background: color-mix(in srgb, var(--mdx-red) 12%, transparent);
  color: var(--mdx-red);
  border-color: color-mix(in srgb, var(--mdx-red) 32%, transparent);
}

/* Unknown Custom JSX Component Frame (blends cleanly with --mdx-surface) */
.mdx-custom-component {
  margin: 1em 0;
  border-radius: 8px;
  border: 1px dashed color-mix(in srgb, var(--orca-muted-foreground) 32%, var(--mdx-border));
  background: transparent;
  overflow: hidden;
}

.mdx-custom-component-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px;
  background: var(--mdx-surface-subtle);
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
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--mdx-surface-elevated);
  border: 1px solid var(--mdx-border-subtle);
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
  background: var(--mdx-surface);
  border: 1px solid var(--mdx-border-subtle);
  color: var(--orca-muted-foreground);
  max-width: 100%;
  word-break: break-word;
}

.mdx-prop-resolved {
  border-color: color-mix(in srgb, var(--mdx-blue) 35%, var(--mdx-border));
  background: color-mix(in srgb, var(--mdx-blue) 6%, var(--mdx-surface));
}

.mdx-prop-key {
  color: var(--hljs-attr);
  flex-shrink: 0;
  white-space: nowrap;
}
.mdx-prop-str { color: var(--hljs-string); }
.mdx-prop-val { color: var(--hljs-number); }

.mdx-fm-resolved {
  border-bottom: 1px dotted color-mix(in srgb, var(--mdx-blue) 55%, var(--mdx-border));
  padding: 0 1px;
  border-radius: 2px;
  transition: background 120ms ease;
}

.mdx-fm-resolved:hover {
  background: color-mix(in srgb, var(--mdx-blue) 12%, transparent);
}

/* Inline SVG wrapper */
.mdx-svg-wrap {
  margin: 1em 0;
  padding: 14px;
  border-radius: 8px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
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
  padding: 12px 16px;
  border-top: 1px dashed color-mix(in srgb, var(--orca-muted-foreground) 25%, var(--mdx-border));
  background: transparent;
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
  border: 1px dashed color-mix(in srgb, var(--mdx-purple) 40%, var(--mdx-border));
  background: color-mix(in srgb, var(--mdx-purple) 7%, transparent);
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
  padding: 0.1em 0.42em;
  border-radius: 5px;
  background: color-mix(in srgb, var(--mdx-purple) 10%, transparent);
  color: var(--mdx-purple);
  border: 1px solid color-mix(in srgb, var(--mdx-purple) 26%, transparent);
}

.mdx-expr-block {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 0.85em 0;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--mdx-purple) 26%, var(--mdx-border));
  background: color-mix(in srgb, var(--mdx-purple) 6%, transparent);
  overflow-x: auto;
}

.mdx-expr-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--mdx-purple);
  flex-shrink: 0;
  padding-top: 2px;
}

.mdx-expr-code {
  font-family: var(--mdx-font-mono);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--orca-foreground);
  white-space: pre-wrap;
  word-break: break-word;
}

.mdx-raw-tag {
  display: inline-block;
  max-width: 100%;
  font-family: var(--mdx-font-mono);
  font-size: 0.84em;
  line-height: 1.55;
  padding: 0.25em 0.55em;
  border-radius: 6px;
  border: 1px dashed var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
  color: var(--orca-muted-foreground);
  white-space: pre-wrap;
  word-break: break-word;
}

/* Images & Placeholders */
.mdx-figure {
  margin: 1em 0;
  text-align: center;
}

.mdx-image {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-figcaption {
  margin-top: 6px;
  font-size: 12px;
  color: var(--orca-muted-foreground);
}

.mdx-image-placeholder {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 1em 0;
  padding: 10px 14px;
  border-radius: 6px;
  border: 1px dashed var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
}

.mdx-image-placeholder-icon {
  width: 34px;
  height: 34px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mdx-surface-elevated);
  border: 1px solid var(--mdx-border-subtle);
  color: var(--orca-muted-foreground);
  flex-shrink: 0;
}

.mdx-image-placeholder-icon .mdx-icon {
  width: 17px;
  height: 17px;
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
  font-size: 13px;
  color: var(--orca-foreground);
}

.mdx-image-placeholder-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mdx-surface-elevated);
  color: var(--orca-muted-foreground);
  border: 1px solid var(--mdx-border-subtle);
}

.mdx-image-placeholder-src {
  display: block;
  margin-top: 2px;
  font-family: var(--mdx-font-mono);
  font-size: 12px;
  color: var(--orca-muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mdx-image-placeholder-hint {
  margin-top: 4px;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--orca-muted-foreground);
}

.mdx-image-placeholder-hint[hidden] {
  display: none;
}

.mdx-image-placeholder.is-loading {
  border-style: solid;
  border-color: var(--mdx-border-subtle);
  animation: mdx-image-pulse 1.5s ease-in-out infinite;
}

.mdx-figure-loaded .mdx-image {
  opacity: 1;
}

@keyframes mdx-image-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.62; }
}

@media (prefers-reduced-motion: reduce) {
  .mdx-image-placeholder.is-loading {
    animation: none;
  }
}

/* Footnotes */
.mdx-fn-ref a {
  display: inline-block;
  padding: 0 3px;
  font-size: 0.78em;
  font-weight: 600;
  color: var(--mdx-link);
  text-decoration: none;
}

.mdx-fn-ref a:hover {
  text-decoration: underline;
}

.mdx-footnotes {
  margin-top: 2.25em;
  padding-top: 1em;
  border-top: 1px solid var(--mdx-border);
  font-size: 0.88em;
  color: var(--orca-muted-foreground);
}

.mdx-footnotes-title {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--orca-muted-foreground);
}

.mdx-footnotes-list {
  margin: 0;
  padding-left: 1.4em;
}

.mdx-footnote-item {
  margin: 5px 0;
  scroll-margin-top: 44px;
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
  color: var(--mdx-link);
  text-decoration: none;
  font-size: 0.9em;
}

/* Empty State */
.mdx-empty-state {
  margin: 48px auto;
  padding: 24px 20px;
  max-width: 420px;
  text-align: center;
  border-radius: 8px;
  border: 1px dashed var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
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

/* ==========================================================================
   View Settings Modes (defaults keep exact d47442c Orca-native appearance)
   ========================================================================== */

/* 1. Content Width */
html[data-mdx-width="wide"] {
  --mdx-reading-measure: 80em;
}

html[data-mdx-width="full"] .mdx-container {
  max-width: none;
}

/* 2. Table Layout */
html[data-mdx-table="scroll"] .mdx-table th,
html[data-mdx-table="scroll"] .mdx-table td,
html[data-mdx-table="scroll"] .mdx-table-wrap th,
html[data-mdx-table="scroll"] .mdx-table-wrap td {
  min-width: 6.5em;
}

html[data-mdx-table="wrap"] .mdx-table-wrap {
  overflow-x: auto;
}

html[data-mdx-table="wrap"] .mdx-table,
html[data-mdx-table="wrap"] .mdx-table-wrap table {
  table-layout: auto;
  width: 100%;
}

html[data-mdx-table="wrap"] .mdx-table th,
html[data-mdx-table="wrap"] .mdx-table td,
html[data-mdx-table="wrap"] .mdx-table-wrap th,
html[data-mdx-table="wrap"] .mdx-table-wrap td {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: normal;
}

/*
 * Wide tables expand symmetrically against .mdx-stage's scrollport width (100cqi,
 * excluding vertical scrollbars) using symmetric negative margin-inline with zero
 * horizontal layout overflow and no transform. Breakout only runs where no visible
 * enclosing border exists (top-level prose, or Minimal/Hidden external JSX wrappers).
 */
html[data-mdx-table="wide"] :where(
  .mdx-prose > .mdx-table-wrap
),
html[data-mdx-table="wide"]:is([data-mdx-external-jsx="minimal"], [data-mdx-external-jsx="hidden"]) :where(
  .mdx-custom-component.has-children > .mdx-custom-component-body > .mdx-table-wrap
) {
  width: auto;
  max-width: none;
  margin-inline: min(0px, calc(50% - 50cqi + var(--mdx-page-gutter)));
}

/* Never pierce visually bordered, tinted, or indented containers */
html[data-mdx-table="wide"] :is(
  .mdx-callout,
  .mdx-tabs,
  .mdx-accordion,
  .mdx-blockquote,
  .mdx-card,
  .mdx-cards,
  .mdx-steps,
  .mdx-step,
  .mdx-step-standalone,
  .mdx-standalone-tab,
  .mdx-footnotes,
  ul,
  ol,
  li
) .mdx-table-wrap {
  width: auto;
  max-width: 100%;
  margin-inline: 0;
}

html[data-mdx-table="wide"] .mdx-table th,
html[data-mdx-table="wide"] .mdx-table td,
html[data-mdx-table="wide"] .mdx-table-wrap th,
html[data-mdx-table="wide"] .mdx-table-wrap td {
  min-width: 6.5em;
}

/* 3. Code Wrap */
html[data-mdx-code-wrap="wrap"] .mdx-code-pre,
html[data-mdx-code-wrap="wrap"] .mdx-fm-raw {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  overflow-x: hidden;
}

html[data-mdx-code-wrap="wrap"] .mdx-code-pre code,
html[data-mdx-code-wrap="wrap"] .mdx-fm-raw code {
  white-space: inherit;
}

/* 5. Frontmatter Display */
html[data-mdx-frontmatter="collapsed"] .mdx-frontmatter {
  padding: 0;
  overflow: hidden;
}

html[data-mdx-frontmatter="collapsed"] .mdx-fm-bar {
  display: flex;
}

html[data-mdx-frontmatter="collapsed"] .mdx-fm-card-body {
  display: none;
}

html[data-mdx-frontmatter="collapsed"] .mdx-frontmatter.is-expanded .mdx-fm-card-body {
  display: block;
  padding: 12px 14px;
  border-top: 1px solid var(--mdx-border-subtle);
}

html[data-mdx-frontmatter="hidden"] .mdx-frontmatter {
  display: none;
}

/* 6. External JSX Display */
html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children {
  margin: 0.65em 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  overflow: visible;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-header {
  padding: 0 0 6px;
  background: transparent;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-header .mdx-custom-component-hint,
html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-header .mdx-custom-component-props {
  display: none;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-header .mdx-custom-component-badge {
  font-size: 11px;
  font-weight: 500;
  color: var(--orca-muted-foreground);
  opacity: 0.72;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-header .mdx-custom-component-badge .mdx-icon {
  width: 12px;
  height: 12px;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.has-children > .mdx-custom-component-body {
  padding: 0;
  border-top: 0;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing {
  display: flex;
  width: fit-content;
  max-width: 100%;
  margin: 0.55em 0;
  border-radius: 6px;
  border: 1px solid var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing > .mdx-custom-component-header {
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  background: transparent;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing > .mdx-custom-component-header .mdx-custom-component-hint,
html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing > .mdx-custom-component-header .mdx-custom-component-props {
  display: none;
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing > .mdx-custom-component-header .mdx-custom-component-badge {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--orca-muted-foreground);
}

html[data-mdx-external-jsx="minimal"] .mdx-custom-component.is-self-closing > .mdx-custom-component-header .mdx-custom-component-badge .mdx-icon {
  width: 12px;
  height: 12px;
  color: var(--mdx-purple);
  opacity: 0.8;
}

html[data-mdx-external-jsx="minimal"] .mdx-inline-component {
  border-style: solid;
  border-color: var(--mdx-border-subtle);
  background: var(--mdx-surface-subtle);
}

html[data-mdx-external-jsx="minimal"] .mdx-inline-component .mdx-inline-component-props {
  display: none;
}

html[data-mdx-external-jsx="hidden"] .mdx-custom-component.is-self-closing {
  display: none;
}

html[data-mdx-external-jsx="hidden"] .mdx-custom-component.has-children {
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  overflow: visible;
}

html[data-mdx-external-jsx="hidden"] .mdx-custom-component.has-children > .mdx-custom-component-header {
  display: none;
}

html[data-mdx-external-jsx="hidden"] .mdx-custom-component.has-children > .mdx-custom-component-body {
  padding: 0;
  border: 0;
  background: transparent;
}

html[data-mdx-external-jsx="hidden"] .mdx-inline-component.is-self-closing {
  display: none;
}

html[data-mdx-external-jsx="hidden"] .mdx-inline-component.has-children {
  display: inline;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: inherit;
}

html[data-mdx-external-jsx="hidden"] .mdx-inline-component.has-children > .mdx-inline-component-tag,
html[data-mdx-external-jsx="hidden"] .mdx-inline-component.has-children > .mdx-inline-component-props {
  display: none;
}
`
