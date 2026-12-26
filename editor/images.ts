import '../shared/protocol'
import { computeDocumentFingerprint } from '../shared/fingerprint'
import {
  MAX_IMAGE_BYTES,
  type DocumentFingerprint,
  type DocumentLocation,
  type ImageMissingReason,
  type ImageRequestInput,
  type ImageRequestOutput,
  type LocateInput,
  type LocateOutput
} from '../shared/protocol'

const MAX_CONCURRENT_IMAGES = 4
/** Updates closer together than this, with text that is not on disk, share one search at the end. */
const SEARCH_SETTLE_MS = 1_500
/** Upper limit for that wait when updates never pause. */
const SEARCH_MAX_WAIT_MS = 3_000
/** How long a full search without an answer holds back the next one. */
const SEARCH_HOLD_MS = 3_000

export interface CachedBlobEntry {
  blobUrl: string
  etag: string
  mime: string
  size: number
  /** Original bytes of an SVG that was given theme colours, kept to recolour it on a theme switch. */
  svgBytes?: Uint8Array
}

export interface ImageWorkerBridge {
  locate(input: LocateInput): Promise<LocateOutput>
  fetchImage(input: ImageRequestInput): Promise<ImageRequestOutput>
}

export interface ImageLoaderOptions {
  bridge?: ImageWorkerBridge
  createObjectURL?: (blob: Blob) => string
  revokeObjectURL?: (url: string) => void
  concurrency?: number
  searchSettleMs?: number
  searchMaxWaitMs?: number
  searchHoldMs?: number
}

/** Decodes a sequence of base64 chunks into a single Uint8Array. */
export function decodeBase64ChunksToBytes(chunks: readonly string[], expectedSize?: number): Uint8Array {
  const decodedParts: Uint8Array[] = []
  let totalLength = 0

  for (const chunk of chunks) {
    if (!chunk) continue
    const binary = atob(chunk)
    const part = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      part[i] = binary.charCodeAt(i)
    }
    decodedParts.push(part)
    totalLength += part.length
  }

  if (expectedSize !== undefined && totalLength !== expectedSize) {
    throw new Error(`Decoded image size mismatch: expected ${expectedSize}, got ${totalLength}`)
  }

  const out = new Uint8Array(totalLength)
  let offset = 0
  for (const part of decodedParts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export type FetchChunkedOutcome =
  | { status: 'unchanged'; etag: string }
  | { status: 'loaded'; bytes: Uint8Array; mime: string; etag: string; size: number }
  | { status: 'missing'; reason?: ImageMissingReason; message?: string }

/**
 * Fetches an image sequentially in chunks via the worker bridge.
 * Retries once from offset 0 if the file changes mid-transfer. Rejects when that gives no answer
 * about the image, or when `isStale` says that the result is no longer needed.
 */
export async function fetchImageChunked(
  bridge: ImageWorkerBridge,
  baseInput: Omit<ImageRequestInput, 'offset'>,
  cachedEtag?: string,
  isStale: () => boolean = () => false
): Promise<FetchChunkedOutcome> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let offset = 0
    let expectedEtag: string | null = null
    let expectedSize = 0
    let mime = ''
    const base64Chunks: string[] = []
    let restarted = false

    while (true) {
      const payload: ImageRequestInput = {
        ...baseInput,
        offset
      }
      if (offset === 0 && cachedEtag) {
        payload.etag = cachedEtag
      }
      if (isStale()) throw new Error('Superseded by a newer update')
      const response = await bridge.fetchImage(payload)

      if (response.status === 'unchanged') {
        return { status: 'unchanged', etag: response.etag }
      }

      if (response.status === 'missing') {
        if (offset > 0) {
          // The file may only have become smaller than this offset, so ask again from offset 0
          restarted = true
          break
        }
        return { status: 'missing', reason: response.reason, message: response.message }
      }

      if (response.size > MAX_IMAGE_BYTES) {
        return { status: 'missing', reason: 'too-large' }
      }

      if (offset === 0) {
        expectedEtag = response.etag
        expectedSize = response.size
        mime = response.mime
      } else if (response.etag !== expectedEtag || response.size !== expectedSize) {
        // File changed on disk between chunks — restart once from offset 0
        restarted = true
        break
      }

      base64Chunks.push(response.data)
      if (response.done) {
        const bytes = decodeBase64ChunksToBytes(base64Chunks, expectedSize)
        return {
          status: 'loaded',
          bytes,
          mime,
          etag: expectedEtag ?? response.etag,
          size: expectedSize
        }
      }

      const decodedChunkLen =
        response.data.length > 0
          ? Math.floor((response.data.length * 3) / 4) -
            (response.data.endsWith('==') ? 2 : response.data.endsWith('=') ? 1 : 0)
          : 0

      if (decodedChunkLen <= 0) {
        return { status: 'missing', reason: 'fetch-error', message: 'Empty non-final image chunk' }
      }

      offset += decodedChunkLen
      if (offset > expectedSize) {
        return { status: 'missing', reason: 'fetch-error', message: 'Image chunk offset overflow' }
      }
    }

    if (!restarted) break
  }

  throw new Error('Image changed during transfer')
}

/**
 * Orca allows a preview 120 messages per 10 s and refuses the others. This sends a refused request
 * again when Orca says it may, unless a newer update has started. A request that failed because the
 * worker stopped is sent once more, which starts the worker again.
 */
function withRetries(bridge: ImageWorkerBridge, currentUpdate: () => number): ImageWorkerBridge {
  const send = async <T>(request: () => Promise<T>): Promise<T> => {
    const update = currentUpdate()
    let retriedStop = false
    while (true) {
      try {
        return await request()
      } catch (error) {
        const { code, retryAfterMs } = error as { code?: string; retryAfterMs?: number }
        if (code === 'unavailable' && !retriedStop) retriedStop = true
        else if (code !== 'rate_limited') throw error
        const delay = Math.min(Math.max(retryAfterMs || 1_000, 50), 10_000)
        await new Promise((resolve) => setTimeout(resolve, delay))
        if (update !== currentUpdate()) throw error
      }
    }
  }
  return {
    locate: (input) => send(() => bridge.locate(input)),
    fetchImage: (input) => send(() => bridge.fetchImage(input))
  }
}

function createDefaultBridge(): ImageWorkerBridge | null {
  if (typeof orca === 'undefined' || !orca?.plugin?.request) {
    return null
  }
  return {
    locate: (input) => orca.plugin.request('mdx.locate', input),
    fetchImage: (input) => orca.plugin.request('mdx.image', input)
  }
}

function describeMissingState(
  kind: string,
  reason?: ImageMissingReason
): { badge: string; hint: string } {
  if (reason === 'remote-disabled') {
    return {
      badge: 'Remote images disabled',
      hint: 'Enable "Load remote images" in MDX Preview settings to display external URLs.'
    }
  }
  if (reason === 'too-large') {
    return {
      badge: 'Image too large',
      hint: 'Images larger than 24 MiB are skipped in preview.'
    }
  }
  if (reason === 'blocked') {
    return {
      badge: 'Blocked image URL',
      hint: 'Blocked for security (private/local network or disallowed scheme).'
    }
  }
  if (reason === 'fetch-error' || kind === 'external') {
    return {
      badge: 'External image unavailable',
      hint: 'Could not load remote image.'
    }
  }
  return {
    badge: 'Relative asset · Not found',
    hint: 'If this is an unsaved or attached copy from an external folder, you can optionally add that folder in MDX Preview\'s Extra folders setting.'
  }
}

function applyLoadingState(figure: HTMLElement): void {
  figure.dataset.mdxImage = 'loading'
  figure.classList.add('is-loading')
  const badge = figure.querySelector<HTMLElement>('.mdx-image-placeholder-badge')
  if (badge) {
    badge.textContent = 'Loading…'
  }
  const hint = figure.querySelector<HTMLElement>('.mdx-image-placeholder-hint')
  if (hint) {
    hint.hidden = true
    hint.textContent = ''
  }
}

function applyMissingState(figure: HTMLElement, reason?: ImageMissingReason): void {
  figure.dataset.mdxImage = 'missing'
  figure.className = 'mdx-image-placeholder'
  const kind = figure.dataset.imageKind ?? 'relative'
  const { badge: badgeText, hint: hintText } = describeMissingState(kind, reason)

  let badge = figure.querySelector<HTMLElement>('.mdx-image-placeholder-badge')
  let hint = figure.querySelector<HTMLElement>('.mdx-image-placeholder-hint')

  if (!badge || !hint) {
    // Rebuild placeholder structure if the figure had previously rendered an <img>
    const alt = figure.dataset.imageAlt?.trim() || figure.dataset.imageTitle?.trim() || 'Image'
    const src = figure.dataset.imageSrc ?? ''

    const iconWrap = document.createElement('div')
    iconWrap.className = 'mdx-image-placeholder-icon'
    iconWrap.innerHTML =
      '<svg class="mdx-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="2" y="2.75" width="12" height="10.5" rx="1.75"/>' +
      '<circle cx="5.6" cy="6.2" r="1.1"/>' +
      '<path d="m14 10.6-3.2-3.2a1 1 0 0 0-1.4 0L4.4 12.4"/>' +
      '</svg>'

    const body = document.createElement('div')
    body.className = 'mdx-image-placeholder-body'

    const top = document.createElement('div')
    top.className = 'mdx-image-placeholder-top'

    const altEl = document.createElement('span')
    altEl.className = 'mdx-image-placeholder-alt'
    altEl.textContent = alt

    badge = document.createElement('span')
    badge.className = 'mdx-image-placeholder-badge'
    top.append(altEl, badge)

    const srcEl = document.createElement('code')
    srcEl.className = 'mdx-image-placeholder-src'
    srcEl.textContent = src

    hint = document.createElement('div')
    hint.className = 'mdx-image-placeholder-hint'

    body.append(top, srcEl, hint)
    figure.replaceChildren(iconWrap, body)
  }

  badge.textContent = badgeText
  hint.textContent = hintText
  hint.hidden = !hintText
}

function applyLoadedImage(figure: HTMLElement, blobUrl: string): void {
  const alt = figure.dataset.imageAlt ?? ''
  const title = figure.dataset.imageTitle ?? ''

  const img = document.createElement('img')
  img.className = 'mdx-image'
  img.src = blobUrl
  img.alt = alt
  img.decoding = 'async'
  if (title) {
    img.title = title
  }

  figure.className = 'mdx-figure mdx-figure-loaded'
  figure.dataset.mdxImage = 'loaded'
  figure.replaceChildren(img)

  if (title) {
    const caption = document.createElement('figcaption')
    caption.className = 'mdx-figcaption'
    caption.textContent = title
    figure.append(caption)
  }
}

/**
 * Runs `worker` for every image source, with `limit` slots for local files and `limit` for remote
 * images, so a host that does not answer never delays local files. A free remote slot goes to the
 * host with the fewest running requests, so one silent host cannot hold every slot while other hosts
 * have images left. More slots would not be safe: on a slow connection the downloads would share the
 * bandwidth and all time out.
 */
async function runWithConcurrency(
  srcs: readonly string[],
  limit: number,
  worker: (src: string) => Promise<void>
): Promise<void> {
  // Not `new URL`, which throws on malformed sources; local files have no host
  const items = srcs.map((src) => ({
    src,
    host: /^https?:\/\/([^/?#\\]*)/i.exec(src)?.[1].toLowerCase()
  }))
  const running = new Map<string | undefined, number>()
  const runningOn = (host: string | undefined): number => running.get(host) ?? 0

  const runSlot = async (queue: typeof items): Promise<void> => {
    while (queue.length > 0) {
      let next = 0
      for (let i = 1; i < queue.length; i++) {
        if (runningOn(queue[i].host) < runningOn(queue[next].host)) next = i
      }
      const [{ src, host }] = queue.splice(next, 1)
      running.set(host, runningOn(host) + 1)
      await worker(src)
      running.set(host, runningOn(host) - 1)
    }
  }

  const local = items.filter(({ host }) => host === undefined)
  const remote = items.filter(({ host }) => host !== undefined)
  await Promise.all(
    [local, remote].flatMap((queue) =>
      Array.from({ length: Math.min(limit, queue.length) }, () => runSlot(queue))
    )
  )
}

export interface SvgThemeTokens {
  color: string
  background: string
  primary: string
  primaryForeground?: string
  muted?: string
  mutedForeground: string
  secondary?: string
  secondaryForeground?: string
  card: string
  cardForeground?: string
  accent?: string
  accentForeground?: string
  border: string
  ring?: string
  diagramLine?: string
  colorScheme?: 'light' | 'dark'
  fontSans: string
}

function sanitizeCssValue(value: string, fallback: string): string {
  const cleaned = value.replace(/[<>};]/g, '').trim()
  return cleaned || fallback
}

function inferDarkColorScheme(background: string): boolean {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(background.trim())
  if (!hex) return false
  const raw = hex[1]
  const r = parseInt(raw.length === 3 ? raw[0] + raw[0] : raw.slice(0, 2), 16)
  const g = parseInt(raw.length === 3 ? raw[1] + raw[1] : raw.slice(2, 4), 16)
  const b = parseInt(raw.length === 3 ? raw[2] + raw[2] : raw.slice(4, 6), 16)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128
}

function readCurrentSvgThemeTokens(): SvgThemeTokens {
  const docEl = typeof document !== 'undefined' ? document.documentElement : undefined
  const isDark = Boolean(docEl?.classList?.contains('dark') || docEl?.dataset?.theme === 'dark')

  const defaults: SvgThemeTokens = isDark
    ? {
        colorScheme: 'dark',
        color: '#f0f0f0',
        background: '#1e1e1e',
        primary: '#2563eb',
        primaryForeground: '#ffffff',
        muted: '#262626',
        mutedForeground: '#a1a1aa',
        secondary: '#2a2a2e',
        secondaryForeground: '#f0f0f0',
        card: '#171717',
        cardForeground: '#f0f0f0',
        accent: '#4493f8',
        accentForeground: '#ffffff',
        border: 'rgba(255, 255, 255, 0.16)',
        ring: '#4493f8',
        diagramLine: '#a1a1aa',
        fontSans: 'system-ui, -apple-system, sans-serif'
      }
    : {
        colorScheme: 'light',
        color: '#0a0a0a',
        background: '#ffffff',
        primary: '#0969da',
        primaryForeground: '#ffffff',
        muted: '#f4f4f5',
        mutedForeground: '#52525b',
        secondary: '#f4f4f5',
        secondaryForeground: '#18181b',
        card: '#ffffff',
        cardForeground: '#0a0a0a',
        accent: '#0969da',
        accentForeground: '#ffffff',
        border: '#d4d4d8',
        ring: '#0969da',
        diagramLine: '#71717a',
        fontSans: 'system-ui, -apple-system, sans-serif'
      }

  if (!docEl || typeof getComputedStyle !== 'function') {
    return defaults
  }

  const cs = getComputedStyle(docEl)
  const pick = (prop: string, fallback: string): string =>
    sanitizeCssValue(cs.getPropertyValue(prop), fallback)

  const color = pick('--orca-foreground', defaults.color)
  const background = pick('--mdx-surface', defaults.background)
  const primary = isDark ? defaults.primary : pick('--mdx-blue', defaults.primary)
  const muted = pick('--orca-muted', defaults.muted!)
  const mutedForeground = pick('--orca-muted-foreground', defaults.mutedForeground)
  const card = pick('--orca-card', defaults.card)
  const accent = pick('--mdx-blue', defaults.accent!)

  return {
    colorScheme: isDark ? 'dark' : 'light',
    color,
    background,
    primary,
    primaryForeground: defaults.primaryForeground,
    muted,
    mutedForeground,
    secondary: pick('--orca-secondary', defaults.secondary!),
    secondaryForeground: pick('--orca-secondary-foreground', color),
    card,
    cardForeground: pick('--orca-card-foreground', color),
    accent,
    accentForeground: defaults.accentForeground,
    border: pick('--mdx-border', defaults.border),
    ring: pick('--orca-ring', accent),
    diagramLine: mutedForeground,
    fontSans: pick('--mdx-font-sans', defaults.fontSans)
  }
}

/**
 * Enhances standalone SVG bytes rendered inside `<img src="blob:...">` so SVGs using
 * `currentColor` or theme CSS custom properties (`var(--primary)`, `var(--muted)`,
 * `var(--primary-foreground)`, `var(--border)`, `var(--muted-foreground)`, `var(--diagram-line)`,
 * `var(--room-font)`, etc.) inherit Orca's active light/dark theme, and ensures SVGs with only
 * `viewBox` have explicit intrinsic dimensions.
 */
export function prepareSvgBlobBytes(bytes: Uint8Array, tokens: SvgThemeTokens): Uint8Array {
  let svgText: string
  try {
    svgText = new TextDecoder('utf-8').decode(bytes)
  } catch {
    return bytes
  }

  const needsTheme = /currentcolor|var\(\s*--|\bCanvas(?:Text)?\b/i.test(svgText)
  const openTagMatch = /<svg\b[^>]*>/i.exec(svgText)
  if (!openTagMatch) return bytes

  const openTag = openTagMatch[0]
  const isSelfClosing = /\/\s*>$/.test(openTag)
  const hasWidth = /\bwidth\s*=/i.test(openTag)
  const hasHeight = /\bheight\s*=/i.test(openTag)
  const viewBoxMatch = /\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(
    openTag
  )
  const needsIntrinsicSize = !hasWidth && !hasHeight && Boolean(viewBoxMatch)

  if (!needsTheme && !needsIntrinsicSize) {
    return bytes
  }

  let updatedOpenTag = openTag
  if (needsIntrinsicSize && viewBoxMatch) {
    const vbWidth = viewBoxMatch[1]
    const vbHeight = viewBoxMatch[2]
    updatedOpenTag = isSelfClosing
      ? openTag.replace(/\/\s*>$/, ` width="${vbWidth}" height="${vbHeight}"/>`)
      : openTag.replace(/>$/, ` width="${vbWidth}" height="${vbHeight}">`)
  }

  const colorScheme =
    tokens.colorScheme ?? (inferDarkColorScheme(tokens.background) ? 'dark' : 'light')
  const isDark = colorScheme === 'dark'
  const primaryForeground = tokens.primaryForeground ?? '#ffffff'
  const muted = tokens.muted ?? (isDark ? '#262626' : '#f4f4f5')
  const secondary = tokens.secondary ?? (isDark ? '#2a2a2e' : '#f4f4f5')
  const secondaryForeground = tokens.secondaryForeground ?? tokens.color
  const cardForeground = tokens.cardForeground ?? tokens.color
  const accent = tokens.accent ?? tokens.primary
  const accentForeground = tokens.accentForeground ?? primaryForeground
  const ring = tokens.ring ?? tokens.primary
  const diagramLine = tokens.diagramLine ?? tokens.mutedForeground

  const styleBlock =
    needsTheme && !isSelfClosing
      ? `<style>:root,svg{color-scheme:${colorScheme};color:${tokens.color};--foreground:${tokens.color};--background:${tokens.background};--primary:${tokens.primary};--primary-foreground:${primaryForeground};--muted:${muted};--muted-foreground:${tokens.mutedForeground};--secondary:${secondary};--secondary-foreground:${secondaryForeground};--border:${tokens.border};--card:${tokens.card};--card-foreground:${cardForeground};--accent:${accent};--accent-foreground:${accentForeground};--ring:${ring};--diagram-line:${diagramLine};--room-font:${tokens.fontSans};}</style>`
      : ''

  const start = openTagMatch.index
  const end = start + openTag.length
  let patched = svgText.slice(0, start) + updatedOpenTag + svgText.slice(end)

  if (styleBlock) {
    // Append right before the final </svg> so injected host theme tokens take cascade precedence
    // over any embedded light-only :root fallback block inside the SVG itself.
    const closingIdx = patched.toLowerCase().lastIndexOf('</svg>')
    if (closingIdx >= 0) {
      patched = patched.slice(0, closingIdx) + styleBlock + patched.slice(closingIdx)
    } else {
      const insertAt = start + updatedOpenTag.length
      patched = patched.slice(0, insertAt) + styleBlock + patched.slice(insertAt)
    }
  }

  return new TextEncoder().encode(patched)
}

export interface DocumentImageLoader {
  hydrate(container: HTMLElement, sourceText: string, options?: { forceRelocate?: boolean }): Promise<void>
  /** Stops asking the worker for the current article's images; the next `hydrate` starts over. */
  cancel(): void
  onSettingsChanged(): void
  onThemeChanged(container: HTMLElement): void
  dispose(): void
  /** Exposed for inspection in tests. */
  readonly lastLocation: DocumentLocation | null
}

export function createDocumentImageLoader(options: ImageLoaderOptions = {}): DocumentImageLoader {
  const directBridge = options.bridge ?? createDefaultBridge()
  const bridge = directBridge && withRetries(directBridge, () => generation)
  const createUrl = options.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob))
  const revokeUrl = options.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url))
  const concurrency = Math.max(1, options.concurrency ?? MAX_CONCURRENT_IMAGES)

  const searchSettleMs = options.searchSettleMs ?? SEARCH_SETTLE_MS
  const searchMaxWaitMs = options.searchMaxWaitMs ?? SEARCH_MAX_WAIT_MS
  const searchHoldMs = options.searchHoldMs ?? SEARCH_HOLD_MS

  let generation = 0
  let lastLocation: DocumentLocation | null = null
  /** Null when the next update must search in full: at first, and after a settings change. */
  let lastLocatedHash: string | null = null
  /** When an update last had text that is not on disk; null once a later text was found. */
  let missedAt: number | null = null
  /** Changes whenever a search that is still running has become outdated. */
  let locationVersion = 0
  /** Settles, without rejecting, when the running full search ends or has taken `searchHoldMs`. */
  let runningSearch: Promise<void> | null = null
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  let settleDeadline: number | null = null
  let latest: { container: HTMLElement; sourceText: string } | null = null
  const blobCache = new Map<string, CachedBlobEntry>()
  const failedSrcs = new Set<string>()

  const revokeUnusedBlobs = (activeSrcs: Set<string>): void => {
    for (const [src, entry] of blobCache) {
      if (!activeSrcs.has(src)) {
        revokeUrl(entry.blobUrl)
        blobCache.delete(src)
      }
    }
  }

  const cancelSettledSearch = (): void => {
    clearTimeout(settleTimer)
    settleDeadline = null
  }

  const acceptLocation = (located: LocateOutput | null | undefined): boolean => {
    if (!located || !Array.isArray(located.files) || located.files.length === 0) return false
    lastLocation = { files: located.files, root: located.root ?? null }
    locationVersion++
    missedAt = null
    return true
  }

  const startSearch = (
    activeBridge: ImageWorkerBridge,
    fingerprint: DocumentFingerprint,
    startsBurst: boolean
  ): Promise<void> => {
    const version = locationVersion
    const search = activeBridge.locate({ fingerprint }).then((located) => {
      if (version !== locationVersion) return
      lastLocatedHash = fingerprint.hash
      if (!acceptLocation(located) && startsBurst) missedAt = performance.now()
    })
    const held: Promise<void> = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, searchHoldMs)
      const release = (): void => {
        clearTimeout(timer)
        resolve()
      }
      search.then(release, release)
    }).then(() => {
      if (runningSearch === held) runningSearch = null
    })
    runningSearch = held
    return search
  }

  /**
   * Updates `lastLocation` for this text, checking the last location first. A full search walks the
   * disk, so only one runs at a time, and a caller that became stale while waiting starts none.
   * Returns true when the full search was left for later because the last file still exists.
   *
   * The last file may be the wrong one of two that held the same text, so text that differs from it
   * is searched for at once. Only updates that closely follow such a search without a result wait.
   */
  const locate = async (
    activeBridge: ImageWorkerBridge,
    fingerprint: DocumentFingerprint,
    canDefer: boolean,
    isStale: () => boolean
  ): Promise<boolean> => {
    while (true) {
      if (lastLocation && lastLocatedHash !== null) {
        const checked = await activeBridge.locate({ fingerprint, known: lastLocation })
        if (isStale() || acceptLocation(checked)) return false
        if (
          canDefer &&
          checked?.knownExists &&
          missedAt !== null &&
          performance.now() - missedAt < searchSettleMs
        ) {
          missedAt = performance.now()
          return true
        }
      }
      if (!runningSearch) {
        await startSearch(activeBridge, fingerprint, canDefer)
        return false
      }
      await runningSearch
      if (isStale()) return false
    }
  }

  /**
   * The text is probably an unsaved edit of the last file, so images keep using its location.
   * It can also be a document stored elsewhere, so a full search follows once updates settle.
   */
  const scheduleSettledSearch = (
    activeBridge: ImageWorkerBridge,
    fingerprint: DocumentFingerprint
  ): void => {
    const now = performance.now()
    settleDeadline ??= now + searchMaxWaitMs
    clearTimeout(settleTimer)
    settleTimer = setTimeout(async () => {
      settleDeadline = null
      const version = locationVersion
      const before = JSON.stringify(lastLocation)
      try {
        await locate(activeBridge, fingerprint, false, () => version !== locationVersion)
      } catch {
        return
      }
      if (latest && JSON.stringify(lastLocation) !== before) {
        await hydrate(latest.container, latest.sourceText)
      }
    }, Math.max(0, Math.min(searchSettleMs, settleDeadline - now)))
  }

  const hydrate = async (
    container: HTMLElement,
    sourceText: string,
    opts?: { forceRelocate?: boolean }
  ): Promise<void> => {
    const currentGen = ++generation
    latest = { container, sourceText }
    const figures = Array.from(
      container.querySelectorAll<HTMLElement>('figure[data-mdx-image][data-image-src]')
    )

    const groupedBySrc = new Map<string, HTMLElement[]>()
    for (const fig of figures) {
      const src = fig.dataset.imageSrc?.trim() ?? ''
      if (!src) continue
      const list = groupedBySrc.get(src)
      if (list) list.push(fig)
      else groupedBySrc.set(src, [fig])
    }

    const activeSrcs = new Set(groupedBySrc.keys())
    if (activeSrcs.size === 0) {
      revokeUnusedBlobs(activeSrcs)
      return
    }

    if (!bridge) {
      for (const figs of groupedBySrc.values()) {
        for (const fig of figs) {
          applyMissingState(fig, 'not-found')
        }
      }
      return
    }

    // Immediately reuse cached blobs visually if available while marking uncached ones as loading
    for (const [src, figs] of groupedBySrc) {
      const cached = blobCache.get(src)
      for (const fig of figs) {
        if (!cached) {
          applyLoadingState(fig)
        } else if (fig.dataset.mdxImage !== 'loaded') {
          applyLoadedImage(fig, cached.blobUrl)
        }
      }
    }

    // Stage 1: Locate document via normalized content fingerprint (preserving lastLocation on unsaved edits)
    const fp = computeDocumentFingerprint(sourceText)
    if (opts?.forceRelocate) lastLocatedHash = null
    if (fp.hash !== lastLocatedHash) {
      try {
        const deferred = await locate(bridge, fp, true, () => currentGen !== generation)
        if (currentGen !== generation) return
        lastLocatedHash = fp.hash
        if (deferred) scheduleSettledSearch(bridge, fp)
        else cancelSettledSearch()
      } catch {
        if (currentGen !== generation) return
        // Keep lastLocation as fallback; suffix-match works even without a location
      }
    }

    const docFiles = lastLocation?.files ?? []
    const root = lastLocation?.root ?? null
    const localHintPaths = Array.from(activeSrcs).filter((s) => !/^https?:\/\//i.test(s))

    // Stage 2: Fetch each unique image in chunks with concurrency limit
    // New images go before those already shown, which are only checked for changes. An image that
    // failed before keeps its place, because its host may not answer and would delay the checks.
    const isNew = (src: string): boolean => !blobCache.has(src) && !failedSrcs.has(src)
    const uniqueSrcs = Array.from(activeSrcs).sort((a, b) => Number(isNew(b)) - Number(isNew(a)))
    await runWithConcurrency(uniqueSrcs, concurrency, async (src) => {
      if (currentGen !== generation) return
      const figs = groupedBySrc.get(src) ?? []
      const existing = blobCache.get(src)

      let outcome: FetchChunkedOutcome
      try {
        outcome = await fetchImageChunked(
          bridge,
          {
            src,
            docFiles,
            root,
            hintPaths: localHintPaths
          },
          existing?.etag,
          () => currentGen !== generation
        )
      } catch {
        if (currentGen !== generation) return
        outcome = { status: 'missing', reason: 'fetch-error' }
      }
      // A failed check does not tell whether the image still exists, so a shown image stays
      if (existing && outcome.status === 'missing' && outcome.reason === 'fetch-error') return
      if (outcome.status === 'missing') failedSrcs.add(src)

      if (currentGen !== generation) return

      if (outcome.status === 'unchanged' && existing) {
        for (const fig of figs) {
          if (fig.dataset.mdxImage !== 'loaded') {
            applyLoadedImage(fig, existing.blobUrl)
          }
        }
        return
      }

      if (outcome.status === 'loaded') {
        const blobBytes =
          outcome.mime === 'image/svg+xml'
            ? prepareSvgBlobBytes(outcome.bytes, readCurrentSvgThemeTokens())
            : outcome.bytes
        const blob = new Blob([blobBytes], { type: outcome.mime })
        const nextUrl = createUrl(blob)
        if (existing && existing.blobUrl !== nextUrl) {
          revokeUrl(existing.blobUrl)
        }
        blobCache.set(src, {
          blobUrl: nextUrl,
          etag: outcome.etag,
          mime: outcome.mime,
          size: outcome.size,
          svgBytes: blobBytes === outcome.bytes ? undefined : outcome.bytes
        })
        for (const fig of figs) {
          applyLoadedImage(fig, nextUrl)
        }
        return
      }

      // Missing / disabled / blocked: revoke stale cached blob if any
      if (existing) {
        revokeUrl(existing.blobUrl)
        blobCache.delete(src)
      }
      for (const fig of figs) {
        applyMissingState(fig, outcome.reason)
      }
    })

    if (currentGen === generation) {
      revokeUnusedBlobs(activeSrcs)
    }
  }

  // Blobs stay until the next hydrate gets an answer, so visible images do not flash.
  const onSettingsChanged = (): void => {
    locationVersion++
    cancelSettledSearch()
    lastLocatedHash = null
  }

  // Entries are updated in place because a running hydrate may still hold them.
  const onThemeChanged = (container: HTMLElement): void => {
    const renewed = new Map<string, string>()
    let tokens: SvgThemeTokens | undefined
    for (const entry of blobCache.values()) {
      if (!entry.svgBytes) continue
      tokens ??= readCurrentSvgThemeTokens()
      const blob = new Blob([prepareSvgBlobBytes(entry.svgBytes, tokens)], { type: entry.mime })
      const nextUrl = createUrl(blob)
      renewed.set(entry.blobUrl, nextUrl)
      entry.blobUrl = nextUrl
    }
    if (renewed.size === 0) return
    for (const img of container.querySelectorAll<HTMLImageElement>('img.mdx-image')) {
      const nextUrl = renewed.get(img.src)
      if (nextUrl) img.src = nextUrl
    }
    for (const url of renewed.keys()) {
      revokeUrl(url)
    }
  }

  const dispose = (): void => {
    generation++
    locationVersion++
    cancelSettledSearch()
    latest = null
    for (const entry of blobCache.values()) {
      revokeUrl(entry.blobUrl)
    }
    blobCache.clear()
  }

  return {
    hydrate,
    cancel() {
      generation++
    },
    onSettingsChanged,
    onThemeChanged,
    dispose,
    get lastLocation() {
      return lastLocation
    }
  }
}
