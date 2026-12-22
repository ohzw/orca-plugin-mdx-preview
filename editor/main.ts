import { escapeHtml, renderMdx } from './renderer'
import { MDX_PREVIEW_STYLES } from './styles'
import { startPreview } from './sync'
import { resolveProseSansFont } from './typography'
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

function applyTypography(t: EditorTypography): void {
  const root = document.documentElement
  if (t.cssFontFamily) {
    root.style.setProperty('--mdx-font-mono', t.cssFontFamily)
  }
  if (typeof t.fontSize === 'number' && Number.isFinite(t.fontSize)) {
    const bodySize = Math.min(22, Math.max(13, Math.round(t.fontSize * 1.07)))
    const codeSize = Math.min(20, Math.max(11, Math.round(t.fontSize * 0.94)))
    root.style.setProperty('--mdx-font-size', `${bodySize}px`)
    root.style.setProperty('--mdx-code-size', `${codeSize}px`)
  }
  if (typeof t.lineHeight === 'number' && Number.isFinite(t.lineHeight) && t.lineHeight > 1) {
    const ratio = t.lineHeight > 3 ? t.lineHeight / Math.max(12, t.fontSize || 14) : t.lineHeight
    const clampedCodeLh = Math.min(2.1, Math.max(1.35, ratio))
    root.style.setProperty('--mdx-code-line-height', clampedCodeLh.toFixed(2))
  }
  root.style.setProperty('--mdx-ligatures', t.fontLigatures ? 'normal' : 'none')
}

async function initTypography(): Promise<void> {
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

  const initialDark = document.documentElement.classList.contains('dark')
  applyTheme(initialDark ? 'dark' : 'light')
  orca.on('theme', ({ colorScheme }) => {
    applyTheme(colorScheme)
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

  topbarRight.append(tocToggle)
  topbar.append(topbarLeft, topbarRight)

  const layout = document.createElement('div')
  layout.className = 'mdx-layout'

  const tocPanel = document.createElement('nav')
  tocPanel.className = 'mdx-toc-panel'
  tocPanel.setAttribute('aria-label', 'Table of contents')
  tocPanel.hidden = true

  const article = document.createElement('main')
  article.className = 'mdx-container'

  layout.append(tocPanel, article)
  app.append(topbar, layout)
  document.body.replaceChildren(app)

  let tocOpen = false
  const syncTocVisibility = (hasHeadings: boolean): void => {
    tocToggle.hidden = !hasHeadings
    if (!hasHeadings) {
      tocOpen = false
    }
    tocPanel.hidden = !tocOpen || !hasHeadings
    tocToggle.setAttribute('aria-expanded', tocOpen && hasHeadings ? 'true' : 'false')
  }

  tocToggle.addEventListener('click', () => {
    tocOpen = !tocOpen
    syncTocVisibility(tocPanel.childElementCount > 0)
  })

  // Delegated interactions: tabs, copy buttons, external links, anchors, relative links
  layout.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return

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

  const renderSource = (source: string, preserveScroll: boolean): void => {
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
  }

  void initTypography()

  const session = await startPreview()
  syncProseSansFont()
  renderSource(session.value, false)
  session.onReplace((nextText) => {
    renderSource(nextText, true)
  })
}

void boot()
