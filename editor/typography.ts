export const DEFAULT_SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", Roboto, sans-serif'

const MONOSPACE_FAMILY_RE =
  /\b(mono|monospace|ui-monospace|code|consolas|menlo|monaco|courier|iosevka|inconsolata|hack|meslo|fantasque|pragmata|input|jetbrains|fira\s*code|cascadia|maple\s*mono|sf\s*mono|geist\s*mono|berkeley\s*mono)\b/i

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
