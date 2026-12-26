import '../shared/protocol'
import { createDocumentImageLoader } from './images'
import { createLiveUpdates } from './live-updates'
import { escapeHtml, renderMdx } from './renderer'
import { MDX_PREVIEW_STYLES } from './styles'
import { startPreview } from './sync'
import { resolveMarkdownFontSize, resolveProseSansFont } from './typography'
import {
  DEFAULT_VIEW_SETTINGS,
  FONT_SCALE_STEPS,
  VIEW_SETTINGS_STORAGE_KEY,
  applyViewSettingsToRoot,
  createViewSettingsStore,
  isDefaultViewSettings,
  stepFontScale,
  type CodeWrapMode,
  type ContentWidthMode,
  type ExternalJsxMode,
  type FrontmatterMode,
  type TableLayoutMode,
  type ViewSettings
} from './view-settings'
import type { TocHeading } from './parser'

interface EditorTypography {
  fontFamily: string
  cssFontFamily: string
  fontSize: number
  fontWeight: string
  lineHeight: number
  fontLigatures: boolean
  wordWrap: 'on' | 'off'
  minimap: boolean
}

const SLIDERS_ICON_SVG =
  '<svg class="mdx-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M2.5 4.25h11M2.5 8h11M2.5 11.75h11"/>' +
  '<circle cx="5.5" cy="4.25" r="1.35" fill="var(--mdx-surface)"/>' +
  '<circle cx="10.5" cy="8" r="1.35" fill="var(--mdx-surface)"/>' +
  '<circle cx="6.75" cy="11.75" r="1.35" fill="var(--mdx-surface)"/>' +
  '</svg>'

function injectStyles(): void {
  const style = document.createElement('style')
  style.textContent = MDX_PREVIEW_STYLES
  document.head.append(style)
}

function syncProseSansFont(): void {
  const root = document.documentElement
  const orcaSans = getComputedStyle(root).getPropertyValue('--orca-font-sans')
  root.style.setProperty('--mdx-font-sans', resolveProseSansFont(orcaSans))
}

function applyTheme(colorScheme: 'light' | 'dark'): void {
  document.documentElement.dataset.theme = colorScheme
  document.documentElement.classList.toggle('dark', colorScheme === 'dark')
  document.documentElement.classList.toggle('light', colorScheme === 'light')
  syncProseSansFont()
}

function applyFontSize(editorFontSize: number | null, fontScale: number): void {
  const bodySize = resolveMarkdownFontSize(editorFontSize, fontScale)
  document.documentElement.style.setProperty('--mdx-font-size', `${bodySize}px`)
}

function renderTocHtml(headings: TocHeading[]): string {
  if (headings.length === 0) return ''
  const items = headings
    .map(
      (h) =>
        `<li><a class="mdx-toc-link mdx-toc-depth-${Math.min(6, Math.max(1, h.depth))}" href="#${escapeHtml(h.id)}" data-anchor-target="${escapeHtml(h.id)}" title="${escapeHtml(h.text)}">${escapeHtml(h.text)}</a></li>`
    )
    .join('')
  return `<div class="mdx-toc-title">On this page</div><ul class="mdx-toc-list">${items}</ul>`
}

function renderSegmentedControl(
  setting: keyof ViewSettings,
  label: string,
  options: readonly { value: string; label: string }[]
): string {
  const buttons = options
    .map(
      (opt) =>
        `<button type="button" class="mdx-view-seg-btn" data-view-setting="${setting}" data-view-value="${opt.value}" aria-pressed="false">${escapeHtml(opt.label)}</button>`
    )
    .join('')
  return (
    `<div class="mdx-view-row">` +
    `<span class="mdx-view-label">${escapeHtml(label)}</span>` +
    `<div class="mdx-view-segmented" role="group" aria-label="${escapeHtml(label)}">${buttons}</div>` +
    `</div>`
  )
}

function renderViewPopoverHtml(): string {
  return (
    `<div class="mdx-view-popover-head">` +
    `<span class="mdx-view-popover-title">View settings</span>` +
    `<button type="button" class="mdx-view-reset" data-view-reset="true" disabled>Reset</button>` +
    `</div>` +
    `<div class="mdx-view-groups">` +
    renderSegmentedControl('contentWidth', 'Width', [
      { value: 'readable', label: 'Readable' },
      { value: 'wide', label: 'Wide' },
      { value: 'full', label: 'Full' }
    ]) +
    renderSegmentedControl('tableLayout', 'Tables', [
      { value: 'scroll', label: 'Scroll' },
      { value: 'wrap', label: 'Wrap' },
      { value: 'wide', label: 'Wide' }
    ]) +
    renderSegmentedControl('codeWrap', 'Code', [
      { value: 'scroll', label: 'Scroll' },
      { value: 'wrap', label: 'Wrap' }
    ]) +
    `<div class="mdx-view-row mdx-view-row-inline">` +
    `<span class="mdx-view-label">Text size</span>` +
    `<div class="mdx-view-stepper" role="group" aria-label="Text size">` +
    `<button type="button" class="mdx-view-step-btn" data-font-step="-1" aria-label="Decrease text size">−</button>` +
    `<button type="button" class="mdx-view-step-btn mdx-view-step-value" data-font-reset="true" title="Auto (100% · tracks Orca editor font size)">100%</button>` +
    `<button type="button" class="mdx-view-step-btn" data-font-step="1" aria-label="Increase text size">+</button>` +
    `</div>` +
    `</div>` +
    renderSegmentedControl('frontmatter', 'Frontmatter', [
      { value: 'card', label: 'Card' },
      { value: 'collapsed', label: 'Collapsed' },
      { value: 'hidden', label: 'Hidden' }
    ]) +
    renderSegmentedControl('externalJsx', 'External JSX', [
      { value: 'detailed', label: 'Detailed' },
      { value: 'minimal', label: 'Minimal' },
      { value: 'hidden', label: 'Hidden' }
    ]) +
    `</div>`
  )
}

function preserveViewportScroll(layout: HTMLElement, article: HTMLElement, mutate: () => void): void {
  const prevScrollTop = layout.scrollTop
  if (prevScrollTop <= 4) {
    mutate()
    return
  }

  const layoutTop = layout.getBoundingClientRect().top
  const candidates = article.querySelectorAll<HTMLElement>(
    '.mdx-heading, .mdx-prose > p, .mdx-prose > .mdx-table-wrap, .mdx-prose > .mdx-code-block, .mdx-custom-component-body > .mdx-heading, .mdx-custom-component-body > p, .mdx-custom-component-body > .mdx-table-wrap'
  )

  let anchorEl: HTMLElement | null = null
  let beforeOffset = 0
  for (const el of candidates) {
    const rect = el.getBoundingClientRect()
    if (rect.height > 0 && rect.bottom > layoutTop + 8) {
      anchorEl = el
      beforeOffset = rect.top - layoutTop
      break
    }
  }

  mutate()

  if (anchorEl && anchorEl.isConnected) {
    const afterRect = anchorEl.getBoundingClientRect()
    if (afterRect.height > 0) {
      const delta = afterRect.top - layoutTop - beforeOffset
      if (Math.abs(delta) > 0.5) {
        layout.scrollTop = Math.max(0, layout.scrollTop + delta)
      }
      return
    }
  }
  layout.scrollTop = prevScrollTop
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

function scrollToTarget(targetId: string): void {
  if (!targetId) return
  let target = document.getElementById(targetId)
  if (!target) {
    try {
      target = document.getElementById(decodeURIComponent(targetId))
    } catch {
      // Ignore malformed URI components
    }
  }
  if (!target) return
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  target.classList.remove('is-highlighted')
  // Force reflow so repeat clicks re-trigger highlight animation
  void target.offsetWidth
  target.classList.add('is-highlighted')
}

function activateTab(button: HTMLButtonElement): void {
  const container = button.closest('[data-mdx-tabs]')
  if (!container) return
  const index = button.dataset.tabIndex
  if (index === undefined) return

  const buttons = container.querySelectorAll<HTMLButtonElement>(':scope > .mdx-tabs-list > .mdx-tab-btn')
  const panels = container.querySelectorAll<HTMLElement>(':scope > .mdx-tabs-panels > .mdx-tab-panel')

  buttons.forEach((btn) => {
    const active = btn.dataset.tabIndex === index
    btn.classList.toggle('is-active', active)
    btn.setAttribute('aria-selected', active ? 'true' : 'false')
  })

  panels.forEach((panel) => {
    const active = panel.dataset.tabPanelIndex === index
    panel.classList.toggle('is-active', active)
    panel.hidden = !active
  })
}

async function boot(): Promise<void> {
  injectStyles()

  const settingsStore = createViewSettingsStore()
  let lastEditorFontSize: number | null = null

  const initialDark = document.documentElement.classList.contains('dark')
  applyTheme(initialDark ? 'dark' : 'light')
  let onThemeSwitch: (() => void) | null = null
  orca.on('theme', ({ colorScheme }) => {
    applyTheme(colorScheme)
    onThemeSwitch?.()
  })

  const app = document.createElement('div')
  app.id = 'mdx-app'

  const topbar = document.createElement('header')
  topbar.className = 'mdx-topbar'

  const topbarLeft = document.createElement('div')
  topbarLeft.className = 'mdx-topbar-left'

  const modePill = document.createElement('span')
  modePill.className = 'mdx-mode-pill'
  modePill.textContent = 'MDX'

  const metaSpan = document.createElement('span')
  metaSpan.className = 'mdx-topbar-meta'
  metaSpan.textContent = 'Read-only preview'

  topbarLeft.append(modePill, metaSpan)

  const topbarRight = document.createElement('div')
  topbarRight.className = 'mdx-topbar-right'

  const tocToggle = document.createElement('button')
  tocToggle.type = 'button'
  tocToggle.className = 'mdx-toc-toggle'
  tocToggle.setAttribute('aria-expanded', 'false')
  tocToggle.hidden = true

  const viewToggle = document.createElement('button')
  viewToggle.type = 'button'
  viewToggle.className = 'mdx-view-toggle'
  viewToggle.setAttribute('aria-haspopup', 'dialog')
  viewToggle.setAttribute('aria-expanded', 'false')
  viewToggle.setAttribute('aria-controls', 'mdx-view-popover')
  viewToggle.innerHTML = `${SLIDERS_ICON_SVG}<span>View</span><span class="mdx-view-dot" hidden></span>`

  const viewDot = viewToggle.querySelector<HTMLSpanElement>('.mdx-view-dot')

  topbarRight.append(tocToggle, viewToggle)
  topbar.append(topbarLeft, topbarRight)

  const viewPopover = document.createElement('div')
  viewPopover.id = 'mdx-view-popover'
  viewPopover.className = 'mdx-view-popover'
  viewPopover.setAttribute('role', 'dialog')
  viewPopover.setAttribute('aria-label', 'View settings')
  viewPopover.hidden = true
  viewPopover.innerHTML = renderViewPopoverHtml()

  const layout = document.createElement('div')
  layout.className = 'mdx-layout'

  const stage = document.createElement('div')
  stage.className = 'mdx-stage'

  const tocPanel = document.createElement('nav')
  tocPanel.className = 'mdx-toc-panel'
  tocPanel.setAttribute('aria-label', 'Table of contents')
  tocPanel.hidden = true

  const article = document.createElement('main')
  article.className = 'mdx-container'

  stage.append(tocPanel, article)
  layout.append(stage)
  app.append(topbar, viewPopover, layout)
  document.body.replaceChildren(app)

  let tocOpen = false
  let viewOpen = false

  const syncTocVisibility = (hasHeadings: boolean): void => {
    tocToggle.hidden = !hasHeadings
    if (!hasHeadings) {
      tocOpen = false
    }
    tocPanel.hidden = !tocOpen || !hasHeadings
    tocToggle.setAttribute('aria-expanded', tocOpen && hasHeadings ? 'true' : 'false')
  }

  const syncViewPopoverVisibility = (): void => {
    viewPopover.hidden = !viewOpen
    viewToggle.setAttribute('aria-expanded', viewOpen ? 'true' : 'false')
  }

  const syncViewSettingsUi = (settings: ViewSettings): void => {
    applyViewSettingsToRoot(document.documentElement, settings)
    applyFontSize(lastEditorFontSize, settings.fontScale)

    const isDefault = isDefaultViewSettings(settings)
    if (viewDot) {
      viewDot.hidden = isDefault
    }
    viewToggle.classList.toggle('is-customized', !isDefault)

    const resetBtn = viewPopover.querySelector<HTMLButtonElement>('[data-view-reset]')
    if (resetBtn) {
      resetBtn.disabled = isDefault
    }

    const segButtons = viewPopover.querySelectorAll<HTMLButtonElement>('[data-view-setting]')
    segButtons.forEach((btn) => {
      const key = btn.dataset.viewSetting as keyof ViewSettings | undefined
      const val = btn.dataset.viewValue
      const active = key !== undefined && String(settings[key]) === val
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    })

    const decBtn = viewPopover.querySelector<HTMLButtonElement>('[data-font-step="-1"]')
    const incBtn = viewPopover.querySelector<HTMLButtonElement>('[data-font-step="1"]')
    const scaleBtn = viewPopover.querySelector<HTMLButtonElement>('[data-font-reset]')
    if (decBtn) {
      decBtn.disabled = settings.fontScale <= FONT_SCALE_STEPS[0]
    }
    if (incBtn) {
      incBtn.disabled = settings.fontScale >= FONT_SCALE_STEPS[FONT_SCALE_STEPS.length - 1]
    }
    if (scaleBtn) {
      const isCustomScale = settings.fontScale !== DEFAULT_VIEW_SETTINGS.fontScale
      scaleBtn.textContent = `${settings.fontScale}%`
      scaleBtn.classList.toggle('is-custom', isCustomScale)
      scaleBtn.title = isCustomScale
        ? 'Click to reset to Auto (100%)'
        : 'Auto (100% · tracks Orca editor font size)'
    }
  }

  const applyViewSettingsPatch = (patch: Partial<ViewSettings>): void => {
    const prevFrontmatter = settingsStore.get().frontmatter
    preserveViewportScroll(layout, article, () => {
      const next = settingsStore.update(patch)
      if (patch.frontmatter && patch.frontmatter !== prevFrontmatter) {
        const fmEl = article.querySelector<HTMLElement>('.mdx-frontmatter')
        if (fmEl) {
          fmEl.classList.remove('is-expanded')
          const fmBtn = fmEl.querySelector<HTMLButtonElement>('[data-fm-toggle]')
          fmBtn?.setAttribute('aria-expanded', 'false')
        }
      }
      syncViewSettingsUi(next)
    })
  }

  const resetViewSettings = (): void => {
    preserveViewportScroll(layout, article, () => {
      const next = settingsStore.reset()
      const fmEl = article.querySelector<HTMLElement>('.mdx-frontmatter')
      if (fmEl) {
        fmEl.classList.remove('is-expanded')
        const fmBtn = fmEl.querySelector<HTMLButtonElement>('[data-fm-toggle]')
        fmBtn?.setAttribute('aria-expanded', 'false')
      }
      syncViewSettingsUi(next)
    })
  }

  // Apply persisted/default settings before initial render
  syncViewSettingsUi(settingsStore.get())

  const applyTypography = (t: EditorTypography): void => {
    const root = document.documentElement
    if (t.cssFontFamily) {
      root.style.setProperty('--mdx-font-mono', t.cssFontFamily)
    }
    lastEditorFontSize = t.fontSize
    applyFontSize(lastEditorFontSize, settingsStore.get().fontScale)
    root.style.setProperty('--mdx-ligatures', t.fontLigatures ? 'normal' : 'none')
  }

  const initTypography = async (): Promise<void> => {
    if (orca.host.has('editor.readTypography')) {
      try {
        const typography = await orca.host.call('editor.readTypography')
        applyTypography(typography)
      } catch {
        // Optional enhancement; fall back to default Orca theme font variables.
      }
    }
    orca.on('editor.typography.changed', (typography) => {
      applyTypography(typography)
    })
  }

  tocToggle.addEventListener('click', () => {
    tocOpen = !tocOpen
    if (tocOpen && viewOpen) {
      viewOpen = false
      syncViewPopoverVisibility()
    }
    syncTocVisibility(tocPanel.childElementCount > 0)
  })

  viewToggle.addEventListener('click', () => {
    viewOpen = !viewOpen
    if (viewOpen && tocOpen) {
      tocOpen = false
      syncTocVisibility(tocPanel.childElementCount > 0)
    }
    syncViewPopoverVisibility()
  })

  viewPopover.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return

    const resetBtn = target.closest<HTMLButtonElement>('[data-view-reset]')
    if (resetBtn && !resetBtn.disabled) {
      resetViewSettings()
      return
    }

    const stepBtn = target.closest<HTMLButtonElement>('[data-font-step]')
    if (stepBtn && !stepBtn.disabled) {
      const delta = stepBtn.dataset.fontStep === '-1' ? -1 : 1
      const nextScale = stepFontScale(settingsStore.get().fontScale, delta)
      applyViewSettingsPatch({ fontScale: nextScale })
      return
    }

    const fontResetBtn = target.closest<HTMLButtonElement>('[data-font-reset]')
    if (fontResetBtn) {
      if (settingsStore.get().fontScale !== DEFAULT_VIEW_SETTINGS.fontScale) {
        applyViewSettingsPatch({ fontScale: DEFAULT_VIEW_SETTINGS.fontScale })
      }
      return
    }

    const segBtn = target.closest<HTMLButtonElement>('[data-view-setting]')
    if (segBtn) {
      const setting = segBtn.dataset.viewSetting as keyof ViewSettings | undefined
      const value = segBtn.dataset.viewValue
      if (!setting || !value) return
      switch (setting) {
        case 'contentWidth':
          applyViewSettingsPatch({ contentWidth: value as ContentWidthMode })
          break
        case 'tableLayout':
          applyViewSettingsPatch({ tableLayout: value as TableLayoutMode })
          break
        case 'codeWrap':
          applyViewSettingsPatch({ codeWrap: value as CodeWrapMode })
          break
        case 'frontmatter':
          applyViewSettingsPatch({ frontmatter: value as FrontmatterMode })
          break
        case 'externalJsx':
          applyViewSettingsPatch({ externalJsx: value as ExternalJsxMode })
          break
      }
    }
  })

  // Close View popover on outside click
  document.addEventListener('pointerdown', (event) => {
    if (!viewOpen) return
    const target = event.target instanceof Node ? event.target : null
    if (!target) return
    if (viewPopover.contains(target) || viewToggle.contains(target)) return
    viewOpen = false
    syncViewPopoverVisibility()
  })

  // Close popovers on Escape
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (viewOpen) {
      const focusInside = viewPopover.contains(document.activeElement)
      viewOpen = false
      syncViewPopoverVisibility()
      if (focusInside) {
        viewToggle.focus()
      }
      return
    }
    if (tocOpen) {
      const focusInside = tocPanel.contains(document.activeElement)
      tocOpen = false
      syncTocVisibility(tocPanel.childElementCount > 0)
      if (focusInside) {
        tocToggle.focus()
      }
    }
  })

  // Stay in sync across multiple open MDX tabs sharing the isolated plugin storage partition
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== VIEW_SETTINGS_STORAGE_KEY) return
    const reloaded = settingsStore.reloadFromStorage()
    syncViewSettingsUi(reloaded)
  })

  // Delegated interactions: frontmatter bar, tabs, copy buttons, external links, anchors, relative links
  layout.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return

    const fmToggle = target.closest<HTMLButtonElement>('[data-fm-toggle]')
    if (fmToggle) {
      const fmSection = fmToggle.closest<HTMLElement>('.mdx-frontmatter')
      if (fmSection) {
        const expanded = fmSection.classList.toggle('is-expanded')
        fmToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
      }
      return
    }

    const tabBtn = target.closest<HTMLButtonElement>('.mdx-tab-btn')
    if (tabBtn) {
      activateTab(tabBtn)
      return
    }

    const copyBtn = target.closest<HTMLButtonElement>('[data-copy-code]')
    if (copyBtn) {
      const codeEl = copyBtn.closest('.mdx-code-block')?.querySelector('pre code')
      const raw = codeEl?.textContent ?? ''
      void copyTextToClipboard(raw).then((ok) => {
        if (!ok) return
        const label = copyBtn.querySelector('span')
        copyBtn.classList.add('is-copied')
        if (label) label.textContent = 'Copied'
        window.setTimeout(() => {
          copyBtn.classList.remove('is-copied')
          if (label) label.textContent = 'Copy'
        }, 1600)
      })
      return
    }

    const externalLink = target.closest<HTMLAnchorElement>('a[data-external-url]')
    if (externalLink) {
      event.preventDefault()
      const url = externalLink.dataset.externalUrl
      if (url && orca.shell) {
        void orca.shell.openExternal(url).catch(() => {
          // User cancelled or frame cannot open external URLs.
        })
      }
      return
    }

    const anchorLink = target.closest<HTMLAnchorElement>('a[data-anchor-target]')
    if (anchorLink) {
      event.preventDefault()
      const targetId = anchorLink.dataset.anchorTarget ?? ''
      scrollToTarget(targetId)
      if (anchorLink.classList.contains('mdx-toc-link') && window.innerWidth < 900) {
        tocOpen = false
        syncTocVisibility(true)
      }
      return
    }

    const relativeLink = target.closest<HTMLAnchorElement>('a[data-relative-url]')
    if (relativeLink) {
      event.preventDefault()
    }
  })

  // Keyboard Left/Right navigation for Tabs
  layout.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const target = event.target instanceof HTMLButtonElement ? event.target : null
    if (!target || !target.classList.contains('mdx-tab-btn')) return
    const list = target.closest('.mdx-tabs-list')
    if (!list) return
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>(':scope > .mdx-tab-btn'))
    const idx = buttons.indexOf(target)
    if (idx < 0 || buttons.length < 2) return
    event.preventDefault()
    const nextIdx =
      event.key === 'ArrowRight'
        ? (idx + 1) % buttons.length
        : (idx - 1 + buttons.length) % buttons.length
    const nextBtn = buttons[nextIdx]
    activateTab(nextBtn)
    nextBtn.focus()
  })

  const imageLoader = createDocumentImageLoader()
  let latestSource = ''

  onThemeSwitch = () => {
    imageLoader.onThemeChanged()
    if (latestSource) {
      renderSource(latestSource, true)
    }
  }

  const renderSource = (source: string, preserveScroll: boolean): void => {
    latestSource = source
    const prevScrollTop = preserveScroll ? layout.scrollTop : 0
    const { html, doc } = renderMdx(source)

    article.innerHTML = html

    const isFallback = doc.mode === 'markdown-fallback'
    modePill.textContent = isFallback ? 'Markdown Fallback' : 'MDX'
    modePill.classList.toggle('is-fallback', isFallback)

    const metaParts: string[] = []
    if (doc.headings.length > 0) {
      metaParts.push(`${doc.headings.length} ${doc.headings.length === 1 ? 'section' : 'sections'}`)
    }
    if (doc.esm.length > 0) {
      const esmCount = doc.esm.reduce((sum, item) => sum + item.statementCount, 0)
      metaParts.push(`${esmCount} ESM`)
    }
    metaParts.push('Read-only')
    metaSpan.textContent = metaParts.join(' · ')

    tocPanel.innerHTML = renderTocHtml(doc.headings)
    tocToggle.innerHTML = `Outline <span class="mdx-toc-count">${doc.headings.length}</span>`
    syncTocVisibility(doc.headings.length > 0)

    if (preserveScroll) {
      layout.scrollTop = prevScrollTop
    }

    void imageLoader.hydrate(article, source)
  }

  if (orca.plugin && typeof orca.plugin.on === 'function') {
    orca.plugin.on('mdx.settingsChanged', () => {
      imageLoader.onSettingsChanged()
      if (latestSource) {
        renderSource(latestSource, true)
      }
    })
  }

  window.addEventListener('beforeunload', () => {
    imageLoader.dispose()
  })

  void initTypography()

  const session = await startPreview()
  syncProseSansFont()
  renderSource(session.value, false)
  const updates = createLiveUpdates(session.value, (nextText) => {
    renderSource(nextText, true)
  })
  session.onReplace((nextText) => {
    updates.push(nextText)
  })
  window.addEventListener('beforeunload', () => {
    updates.dispose()
  })
}

void boot()
