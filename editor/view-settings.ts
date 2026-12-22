export type ContentWidthMode = 'readable' | 'wide' | 'full'
export type TableLayoutMode = 'scroll' | 'wrap' | 'wide'
export type CodeWrapMode = 'scroll' | 'wrap'
export type FrontmatterMode = 'card' | 'collapsed' | 'hidden'
export type ExternalJsxMode = 'detailed' | 'minimal' | 'hidden'

export const FONT_SCALE_STEPS = [85, 90, 100, 110, 120, 130] as const
export type FontScale = (typeof FONT_SCALE_STEPS)[number]

export interface ViewSettings {
  contentWidth: ContentWidthMode
  tableLayout: TableLayoutMode
  codeWrap: CodeWrapMode
  fontScale: FontScale
  frontmatter: FrontmatterMode
  externalJsx: ExternalJsxMode
}

export const DEFAULT_VIEW_SETTINGS: Readonly<ViewSettings> = Object.freeze({
  contentWidth: 'readable',
  tableLayout: 'scroll',
  codeWrap: 'scroll',
  fontScale: 100,
  frontmatter: 'card',
  externalJsx: 'detailed'
})

export const VIEW_SETTINGS_STORAGE_KEY = 'orca.mdx-preview.view-settings.v1'

const CONTENT_WIDTH_VALUES = new Set<ContentWidthMode>(['readable', 'wide', 'full'])
const TABLE_LAYOUT_VALUES = new Set<TableLayoutMode>(['scroll', 'wrap', 'wide'])
const CODE_WRAP_VALUES = new Set<CodeWrapMode>(['scroll', 'wrap'])
const FRONTMATTER_VALUES = new Set<FrontmatterMode>(['card', 'collapsed', 'hidden'])
const EXTERNAL_JSX_VALUES = new Set<ExternalJsxMode>(['detailed', 'minimal', 'hidden'])

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

function normalizeFontScale(raw: unknown): FontScale {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_VIEW_SETTINGS.fontScale
  }
  let closest: FontScale = DEFAULT_VIEW_SETTINGS.fontScale
  let bestDiff = Number.POSITIVE_INFINITY
  for (const step of FONT_SCALE_STEPS) {
    const diff = Math.abs(step - raw)
    if (diff < bestDiff) {
      bestDiff = diff
      closest = step
    }
  }
  return closest
}

export function normalizeViewSettings(raw: unknown): ViewSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_VIEW_SETTINGS }
  }
  const input = raw as Record<string, unknown>
  return {
    contentWidth:
      typeof input.contentWidth === 'string' &&
      CONTENT_WIDTH_VALUES.has(input.contentWidth as ContentWidthMode)
        ? (input.contentWidth as ContentWidthMode)
        : DEFAULT_VIEW_SETTINGS.contentWidth,
    tableLayout:
      typeof input.tableLayout === 'string' &&
      TABLE_LAYOUT_VALUES.has(input.tableLayout as TableLayoutMode)
        ? (input.tableLayout as TableLayoutMode)
        : DEFAULT_VIEW_SETTINGS.tableLayout,
    codeWrap:
      typeof input.codeWrap === 'string' && CODE_WRAP_VALUES.has(input.codeWrap as CodeWrapMode)
        ? (input.codeWrap as CodeWrapMode)
        : DEFAULT_VIEW_SETTINGS.codeWrap,
    fontScale: normalizeFontScale(input.fontScale),
    frontmatter:
      typeof input.frontmatter === 'string' &&
      FRONTMATTER_VALUES.has(input.frontmatter as FrontmatterMode)
        ? (input.frontmatter as FrontmatterMode)
        : DEFAULT_VIEW_SETTINGS.frontmatter,
    externalJsx:
      typeof input.externalJsx === 'string' &&
      EXTERNAL_JSX_VALUES.has(input.externalJsx as ExternalJsxMode)
        ? (input.externalJsx as ExternalJsxMode)
        : DEFAULT_VIEW_SETTINGS.externalJsx
  }
}

export function isDefaultViewSettings(settings: ViewSettings): boolean {
  return (
    settings.contentWidth === DEFAULT_VIEW_SETTINGS.contentWidth &&
    settings.tableLayout === DEFAULT_VIEW_SETTINGS.tableLayout &&
    settings.codeWrap === DEFAULT_VIEW_SETTINGS.codeWrap &&
    settings.fontScale === DEFAULT_VIEW_SETTINGS.fontScale &&
    settings.frontmatter === DEFAULT_VIEW_SETTINGS.frontmatter &&
    settings.externalJsx === DEFAULT_VIEW_SETTINGS.externalJsx
  )
}

export function stepFontScale(current: FontScale, delta: -1 | 1): FontScale {
  const idx = FONT_SCALE_STEPS.indexOf(current)
  const baseIdx = idx >= 0 ? idx : FONT_SCALE_STEPS.indexOf(DEFAULT_VIEW_SETTINGS.fontScale)
  const nextIdx = Math.min(FONT_SCALE_STEPS.length - 1, Math.max(0, baseIdx + delta))
  return FONT_SCALE_STEPS[nextIdx]
}

export function parseStoredViewSettings(serialized: string | null | undefined): ViewSettings {
  if (!serialized) {
    return { ...DEFAULT_VIEW_SETTINGS }
  }
  try {
    const parsed: unknown = JSON.parse(serialized)
    return normalizeViewSettings(parsed)
  } catch {
    return { ...DEFAULT_VIEW_SETTINGS }
  }
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null
    }
    const storage = globalThis.localStorage
    if (
      !storage ||
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function'
    ) {
      return null
    }
    return storage
  } catch {
    // Opaque sandboxed iframes throw SecurityError when touching localStorage.
    return null
  }
}

export interface ViewSettingsStore {
  readonly persistence: 'localStorage' | 'memory'
  get(): ViewSettings
  update(patch: Partial<ViewSettings>): ViewSettings
  reset(): ViewSettings
  reloadFromStorage(): ViewSettings
}

export function createViewSettingsStore(options?: {
  storage?: StorageLike | null
  storageKey?: string
}): ViewSettingsStore {
  const key = options?.storageKey ?? VIEW_SETTINGS_STORAGE_KEY
  let backing: StorageLike | null =
    options && 'storage' in options ? (options.storage ?? null) : resolveDefaultStorage()
  let mode: 'localStorage' | 'memory' = backing ? 'localStorage' : 'memory'
  let current: ViewSettings = { ...DEFAULT_VIEW_SETTINGS }

  const safeRead = (): ViewSettings => {
    if (!backing) {
      return { ...current }
    }
    try {
      return parseStoredViewSettings(backing.getItem(key))
    } catch {
      backing = null
      mode = 'memory'
      return { ...current }
    }
  }

  const safeWrite = (next: ViewSettings): void => {
    if (!backing) return
    try {
      if (isDefaultViewSettings(next) && typeof backing.removeItem === 'function') {
        backing.removeItem(key)
      } else {
        backing.setItem(key, JSON.stringify(next))
      }
    } catch {
      backing = null
      mode = 'memory'
    }
  }

  current = safeRead()

  return {
    get persistence(): 'localStorage' | 'memory' {
      return mode
    },
    get(): ViewSettings {
      return { ...current }
    },
    update(patch: Partial<ViewSettings>): ViewSettings {
      current = normalizeViewSettings({ ...current, ...patch })
      safeWrite(current)
      return { ...current }
    },
    reset(): ViewSettings {
      current = { ...DEFAULT_VIEW_SETTINGS }
      safeWrite(current)
      return { ...current }
    },
    reloadFromStorage(): ViewSettings {
      current = safeRead()
      return { ...current }
    }
  }
}

export function applyViewSettingsToRoot(root: HTMLElement, settings: ViewSettings): void {
  root.dataset.mdxWidth = settings.contentWidth
  root.dataset.mdxTable = settings.tableLayout
  root.dataset.mdxCodeWrap = settings.codeWrap
  root.dataset.mdxFrontmatter = settings.frontmatter
  root.dataset.mdxExternalJsx = settings.externalJsx
}
