export const DEFAULT_SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", Roboto, sans-serif'

/** Matches Orca's native Markdown preview base font size (14px + editor zoom, clamped to 8-32px). */
export const DEFAULT_MARKDOWN_FONT_SIZE = 14
export const MIN_MARKDOWN_FONT_SIZE = 8
export const MAX_MARKDOWN_FONT_SIZE = 32
export const MAX_SCALED_MARKDOWN_FONT_SIZE = 42
export const DEFAULT_MARKDOWN_LINE_HEIGHT = 1.7
export const DEFAULT_CODE_LINE_HEIGHT = 1.55

const MONOSPACE_FAMILY_RE =
  /\b(mono|monospace|ui-monospace|code|consolas|menlo|monaco|courier|iosevka|inconsolata|hack|meslo|fantasque|pragmata|input|jetbrains|fira\s*code|cascadia|maple\s*mono|sf\s*mono|geist\s*mono|berkeley\s*mono)\b/i

/**
 * Resolves the document font size in pixels to match Orca's native Markdown preview
 * (`clamp(8, 32, 14 + editorFontZoomLevel)`). Orca's `editor.readTypography().fontSize`
 * already defaults to 14px (via `terminalFontSize`) with editor zoom applied, so we map
 * it 1:1 at 100% scale and apply optional View Settings scaling relative to that base.
 */
export function resolveMarkdownFontSize(
  editorFontSize: number | null | undefined,
  scalePercent = 100
): number {
  const base =
    typeof editorFontSize !== 'number' || !Number.isFinite(editorFontSize) || editorFontSize <= 0
      ? DEFAULT_MARKDOWN_FONT_SIZE
      : Math.min(MAX_MARKDOWN_FONT_SIZE, Math.max(MIN_MARKDOWN_FONT_SIZE, Math.round(editorFontSize)))

  if (typeof scalePercent !== 'number' || !Number.isFinite(scalePercent) || scalePercent === 100) {
    return base
  }
  return Math.min(
    MAX_SCALED_MARKDOWN_FONT_SIZE,
    Math.max(MIN_MARKDOWN_FONT_SIZE, Math.round((base * scalePercent) / 100))
  )
}

/**
 * Derives a clean proportional sans-serif font stack from Orca's `--orca-font-sans`.
 * If the user's Orca UI theme places a monospace font (e.g. "Maple Mono NF CN") in
 * `--orca-font-sans`, monospace families are filtered out so MDX document prose stays
 * readable in proportional sans-serif while code blocks keep `--mdx-font-mono`.
 */
export function resolveProseSansFont(orcaFontSans: string | null | undefined): string {
  const raw = (orcaFontSans ?? '').trim()
  if (!raw) {
    return DEFAULT_SANS_STACK
  }

  const families = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

  const proportional = families.filter((family) => {
    const unquoted = family.replace(/^["']|["']$/g, '').trim()
    if (!unquoted) return false
    return !MONOSPACE_FAMILY_RE.test(unquoted)
  })

  if (proportional.length === 0) {
    return DEFAULT_SANS_STACK
  }

  // Ensure a reliable system & CJK sans fallback is always present at the end
  const joined = proportional.join(', ')
  if (!/\bsans-serif\b/i.test(joined)) {
    return `${joined}, ${DEFAULT_SANS_STACK}`
  }
  return joined
}
