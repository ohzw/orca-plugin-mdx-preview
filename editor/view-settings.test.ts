import { assert, describe, test } from 'orca/testing'
import { MDX_PREVIEW_STYLES } from './styles'
import {
  DEFAULT_VIEW_SETTINGS,
  FONT_SCALE_STEPS,
  VIEW_SETTINGS_STORAGE_KEY,
  applyViewSettingsToRoot,
  createViewSettingsStore,
  isDefaultViewSettings,
  normalizeViewSettings,
  parseStoredViewSettings,
  stepFontScale,
  type StorageLike
} from './view-settings'

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>
} {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) ?? null) : null
    },
    setItem(key: string, value: string): void {
      data.set(key, value)
    },
    removeItem(key: string): void {
      data.delete(key)
    }
  }
}

describe('view settings normalization and font scale stepping', () => {
  test('returns defaults for null, malformed, or unknown values', () => {
    assert.deepEqual(normalizeViewSettings(null), DEFAULT_VIEW_SETTINGS)
    assert.deepEqual(normalizeViewSettings('bad'), DEFAULT_VIEW_SETTINGS)
    assert.deepEqual(normalizeViewSettings([]), DEFAULT_VIEW_SETTINGS)
    assert.deepEqual(
      normalizeViewSettings({
        contentWidth: 'giant',
        tableLayout: 'stacked',
        codeWrap: 'clip',
        fontScale: 'big',
        frontmatter: 'minimal',
        externalJsx: 'raw'
      }),
      DEFAULT_VIEW_SETTINGS
    )
    assert.equal(isDefaultViewSettings(DEFAULT_VIEW_SETTINGS), true)
  })

  test('preserves valid fields and snaps numeric font scales to nearest step', () => {
    const normalized = normalizeViewSettings({
      contentWidth: 'full',
      tableLayout: 'wide',
      codeWrap: 'wrap',
      fontScale: 118,
      frontmatter: 'collapsed',
      externalJsx: 'minimal'
    })
    assert.deepEqual(normalized, {
      contentWidth: 'full',
      tableLayout: 'wide',
      codeWrap: 'wrap',
      fontScale: 120,
      frontmatter: 'collapsed',
      externalJsx: 'minimal'
    })
    assert.equal(isDefaultViewSettings(normalized), false)
  })

  test('steps font scale within defined bounds', () => {
    assert.equal(stepFontScale(100, 1), 110)
    assert.equal(stepFontScale(100, -1), 90)
    assert.equal(stepFontScale(FONT_SCALE_STEPS[0], -1), FONT_SCALE_STEPS[0])
    assert.equal(
      stepFontScale(FONT_SCALE_STEPS[FONT_SCALE_STEPS.length - 1], 1),
      FONT_SCALE_STEPS[FONT_SCALE_STEPS.length - 1]
    )
  })

  test('parses malformed JSON gracefully without throwing', () => {
    assert.deepEqual(parseStoredViewSettings('{invalid json'), DEFAULT_VIEW_SETTINGS)
    assert.deepEqual(parseStoredViewSettings(null), DEFAULT_VIEW_SETTINGS)
  })
})

describe('view settings store persistence and sandbox fallback', () => {
  test('loads, updates, reloads, and resets via StorageLike', () => {
    const mockStorage = createMemoryStorage({
      [VIEW_SETTINGS_STORAGE_KEY]: JSON.stringify({
        contentWidth: 'wide',
        externalJsx: 'hidden'
      })
    })
    const store = createViewSettingsStore({ storage: mockStorage })
    assert.equal(store.persistence, 'localStorage')
    assert.equal(store.get().contentWidth, 'wide')
    assert.equal(store.get().externalJsx, 'hidden')
    assert.equal(store.get().frontmatter, 'card')

    const updated = store.update({ frontmatter: 'collapsed', fontScale: 110 })
    assert.equal(updated.frontmatter, 'collapsed')
    assert.equal(updated.fontScale, 110)
    assert.ok(mockStorage.data.has(VIEW_SETTINGS_STORAGE_KEY))

    // External update in another tab
    mockStorage.setItem(
      VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({ tableLayout: 'wrap', codeWrap: 'wrap' })
    )
    const reloaded = store.reloadFromStorage()
    assert.equal(reloaded.tableLayout, 'wrap')
    assert.equal(reloaded.codeWrap, 'wrap')
    assert.equal(reloaded.contentWidth, 'readable')

    // Reset clears stored override entry
    const reset = store.reset()
    assert.deepEqual(reset, DEFAULT_VIEW_SETTINGS)
    assert.equal(mockStorage.data.has(VIEW_SETTINGS_STORAGE_KEY), false)
  })

  test('silently falls back to in-memory storage when storage throws SecurityError', () => {
    const throwingStorage: StorageLike = {
      getItem(): string | null {
        throw new Error('SecurityError: localStorage is denied')
      },
      setItem(): void {
        throw new Error('SecurityError: localStorage is denied')
      }
    }
    const store = createViewSettingsStore({ storage: throwingStorage })
    assert.equal(store.persistence, 'memory')
    assert.deepEqual(store.get(), DEFAULT_VIEW_SETTINGS)

    const updated = store.update({ contentWidth: 'full', externalJsx: 'minimal' })
    assert.equal(updated.contentWidth, 'full')
    assert.equal(updated.externalJsx, 'minimal')
    assert.equal(store.get().contentWidth, 'full')

    assert.deepEqual(store.reset(), DEFAULT_VIEW_SETTINGS)
  })

  test('applies all data-mdx-* attributes onto the root element', () => {
    const dataset: Record<string, string> = {}
    const fakeRoot = { dataset } as unknown as HTMLElement
    applyViewSettingsToRoot(fakeRoot, {
      contentWidth: 'full',
      tableLayout: 'wide',
      codeWrap: 'wrap',
      fontScale: 120,
      frontmatter: 'collapsed',
      externalJsx: 'minimal'
    })
    assert.deepEqual(dataset, {
      mdxWidth: 'full',
      mdxTable: 'wide',
      mdxCodeWrap: 'wrap',
      mdxFrontmatter: 'collapsed',
      mdxExternalJsx: 'minimal'
    })
  })
})

describe('table layout CSS invariants', () => {
  test('uses non-scrolling .mdx-stage container and zero-transform symmetric breakout', () => {
    assert.match(MDX_PREVIEW_STYLES, /\.mdx-stage\s*\{[^}]*container-type:\s*inline-size;/)
    assert.match(
      MDX_PREVIEW_STYLES,
      /margin-inline:\s*min\(0px,\s*calc\(50%\s*-\s*50cqi\s*\+\s*var\(--mdx-page-gutter\)\)\);/
    )
    assert.doesNotMatch(MDX_PREVIEW_STYLES, /translateX\(-50%\)/)
    assert.doesNotMatch(MDX_PREVIEW_STYLES, /html\[data-mdx-table="wide"\]\s+\.mdx-custom-component\s*\{[^}]*overflow:\s*visible/)
  })

  test('restricts wide breakout to borderless contexts and constrains bordered containers', () => {
    assert.match(
      MDX_PREVIEW_STYLES,
      /html\[data-mdx-table="wide"\]:is\(\[data-mdx-external-jsx="minimal"\],\s*\[data-mdx-external-jsx="hidden"\]\)/
    )
    for (const selector of [
      '.mdx-callout',
      '.mdx-tabs',
      '.mdx-accordion',
      '.mdx-blockquote',
      '.mdx-card',
      '.mdx-steps'
    ]) {
      assert.ok(
        MDX_PREVIEW_STYLES.includes(selector),
        `expected constrained container guard for ${selector}`
      )
    }
    assert.match(MDX_PREVIEW_STYLES, /html\[data-mdx-table="wrap"\][^}]*overflow-x:\s*auto;/)
  })
})
