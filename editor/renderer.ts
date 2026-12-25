import { convertStaticEstreeExpression } from './estree-jsx'
import {
  highlightCode,
  type HastNode,
  type MdastNode,
  type MdxAttribute
} from './vendor/mdx-engine.js'
import {
  extractPlainText,
  parseMdxDocument,
  type FrontmatterData,
  type ParsedMdxDocument
} from './parser'

export type ClassifiedUrl =
  | { kind: 'external'; url: string }
  | { kind: 'anchor'; url: string; targetId: string }
  | { kind: 'relative'; url: string }
  | { kind: 'unsafe'; reason: string }

export type ClassifiedImageUrl =
  | { kind: 'data-image'; url: string }
  | { kind: 'external'; url: string }
  | { kind: 'relative'; url: string }
  | { kind: 'unsafe'; url: string }

export interface ParsedProp {
  name: string
  kind: 'string' | 'boolean' | 'expression' | 'spread'
  stringValue?: string
  boolValue?: boolean
  rawExpression?: string
  resolvedFrom?: string
}

export interface ResolvedFrontmatterValue {
  expr: string
  display: string
  value: unknown
}

const SAFE_HTML_TAGS = new Set([
  'div',
  'span',
  'p',
  'details',
  'summary',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col',
  'a',
  'sub',
  'sup',
  'mark',
  'br',
  'hr',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'del',
  'ins',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'nav',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'abbr',
  'kbd',
  'small',
  'time',
  'q',
  'cite',
  'img',
  'output'
])

const VOID_HTML_TAGS = new Set(['br', 'hr', 'col'])

const BLOCKED_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'style',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'textarea',
  'select',
  'option',
  'button',
  'applet',
  'template',
  'noscript',
  'frame',
  'frameset',
  'foreignobject',
  'animate',
  'animatetransform',
  'animatemotion',
  'set',
  'handler',
  'listener',
  'math'
])

const SVG_TAG_CANONICAL: Record<string, string> = {
  svg: 'svg',
  g: 'g',
  defs: 'defs',
  symbol: 'symbol',
  use: 'use',
  title: 'title',
  desc: 'desc',
  clippath: 'clipPath',
  mask: 'mask',
  pattern: 'pattern',
  marker: 'marker',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  stop: 'stop',
  path: 'path',
  circle: 'circle',
  ellipse: 'ellipse',
  rect: 'rect',
  line: 'line',
  polyline: 'polyline',
  polygon: 'polygon',
  text: 'text',
  tspan: 'tspan',
  textpath: 'textPath'
}

const SVG_ATTR_CANONICAL: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  strokewidth: 'stroke-width',
  'stroke-width': 'stroke-width',
  strokelinecap: 'stroke-linecap',
  'stroke-linecap': 'stroke-linecap',
  strokelinejoin: 'stroke-linejoin',
  'stroke-linejoin': 'stroke-linejoin',
  strokedasharray: 'stroke-dasharray',
  'stroke-dasharray': 'stroke-dasharray',
  strokedashoffset: 'stroke-dashoffset',
  'stroke-dashoffset': 'stroke-dashoffset',
  strokeopacity: 'stroke-opacity',
  'stroke-opacity': 'stroke-opacity',
  fillopacity: 'fill-opacity',
  'fill-opacity': 'fill-opacity',
  fillrule: 'fill-rule',
  'fill-rule': 'fill-rule',
  cliprule: 'clip-rule',
  'clip-rule': 'clip-rule',
  clippath: 'clip-path',
  'clip-path': 'clip-path',
  textanchor: 'text-anchor',
  'text-anchor': 'text-anchor',
  dominantbaseline: 'dominant-baseline',
  'dominant-baseline': 'dominant-baseline',
  fontsize: 'font-size',
  'font-size': 'font-size',
  fontweight: 'font-weight',
  'font-weight': 'font-weight',
  fontfamily: 'font-family',
  'font-family': 'font-family',
  letterspacing: 'letter-spacing',
  'letter-spacing': 'letter-spacing',
  gradientunits: 'gradientUnits',
  'gradient-units': 'gradientUnits',
  gradienttransform: 'gradientTransform',
  'gradient-transform': 'gradientTransform',
  patternunits: 'patternUnits',
  'pattern-units': 'patternUnits',
  markerwidth: 'markerWidth',
  'marker-width': 'markerWidth',
  markerheight: 'markerHeight',
  'marker-height': 'markerHeight',
  markerunits: 'markerUnits',
  'marker-units': 'markerUnits',
  markerstart: 'marker-start',
  'marker-start': 'marker-start',
  markermid: 'marker-mid',
  'marker-mid': 'marker-mid',
  markerend: 'marker-end',
  'marker-end': 'marker-end',
  refx: 'refX',
  refy: 'refY',
  orient: 'orient',
  spreadmethod: 'spreadMethod',
  stopcolor: 'stop-color',
  'stop-color': 'stop-color',
  stopopacity: 'stop-opacity',
  'stop-opacity': 'stop-opacity',
  offset: 'offset',
  x: 'x',
  y: 'y',
  x1: 'x1',
  y1: 'y1',
  x2: 'x2',
  y2: 'y2',
  dx: 'dx',
  dy: 'dy',
  cx: 'cx',
  cy: 'cy',
  r: 'r',
  rx: 'rx',
  ry: 'ry',
  width: 'width',
  height: 'height',
  d: 'd',
  points: 'points',
  transform: 'transform',
  fill: 'fill',
  stroke: 'stroke',
  opacity: 'opacity',
  mask: 'mask',
  id: 'id',
  role: 'role',
  'aria-label': 'aria-label',
  'aria-hidden': 'aria-hidden',
  xmlns: 'xmlns'
}

const SVG_URL_REF_ATTRS = new Set([
  'fill',
  'stroke',
  'clip-path',
  'mask',
  'marker-start',
  'marker-mid',
  'marker-end'
])

const FORBIDDEN_FM_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__'
])

const SAFE_HTML_ATTRS = new Set([
  'id',
  'title',
  'colspan',
  'rowspan',
  'align',
  'open',
  'start',
  'reversed',
  'dir',
  'lang',
  'datetime',
  'cite',
  'aria-label',
  'aria-hidden',
  'role'
])

const CALLOUT_TAGS = new Set([
  'callout',
  'admonition',
  'note',
  'tip',
  'warning',
  'caution',
  'info',
  'danger',
  'important'
])

const CALLOUT_VARIANT_MAP: Record<string, string> = {
  note: 'note',
  info: 'info',
  tip: 'tip',
  success: 'tip',
  hint: 'tip',
  warning: 'warning',
  warn: 'warning',
  caution: 'caution',
  danger: 'danger',
  error: 'danger',
  important: 'important'
}

const CALLOUT_DEFAULT_TITLES: Record<string, string> = {
  note: 'Note',
  info: 'Info',
  tip: 'Tip',
  warning: 'Warning',
  caution: 'Caution',
  danger: 'Danger',
  important: 'Important'
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function classifyUrl(rawUrl: string): ClassifiedUrl {
  // Strip ASCII control characters and whitespace that browsers ignore in schemes
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  if (!cleaned) {
    return { kind: 'unsafe', reason: 'Empty URL' }
  }
  if (cleaned.startsWith('#')) {
    const targetId = cleaned.slice(1)
    return { kind: 'anchor', url: cleaned, targetId }
  }
  if (/^https?:\/\//i.test(cleaned) || /^mailto:/i.test(cleaned)) {
    return { kind: 'external', url: cleaned }
  }
  // Check if it declares any other URI scheme (javascript:, vbscript:, data:, file:, etc.)
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(cleaned)
  if (schemeMatch) {
    return { kind: 'unsafe', reason: `Blocked scheme: ${schemeMatch[1].toLowerCase()}:` }
  }
  if (cleaned.startsWith('//')) {
    return { kind: 'external', url: `https:${cleaned}` }
  }
  return { kind: 'relative', url: cleaned }
}

export function classifyImageUrl(rawUrl: string): ClassifiedImageUrl {
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  if (!cleaned) {
    return { kind: 'unsafe', url: '' }
  }
  if (
    /^data:image\/(png|jpe?g|gif|webp|avif|bmp|x-icon|apng|svg\+xml);base64,[a-zA-Z0-9+/=\s]+$/i.test(
      cleaned
    ) ||
    /^data:image\/svg\+xml(?:;(?:charset=utf-8|utf8))?,[\s\S]+$/i.test(cleaned)
  ) {
    return { kind: 'data-image', url: cleaned }
  }
  if (/^https?:\/\//i.test(cleaned)) {
    return { kind: 'external', url: cleaned }
  }
  if (/^file:\/\/(?:localhost)?\//i.test(cleaned) || /^[a-zA-Z]:[\\/]/.test(cleaned)) {
    return { kind: 'relative', url: cleaned }
  }
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(cleaned)
  if (schemeMatch) {
    return { kind: 'unsafe', url: cleaned }
  }
  return { kind: 'relative', url: cleaned }
}

function renderSvgIcon(name: string): string {
  const base = 'viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'
  switch (name) {
    case 'note':
    case 'info':
      return `<svg class="mdx-icon" ${base}><circle cx="8" cy="8" r="6.25"/><path d="M8 7.2v3.6"/><circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none"/></svg>`
    case 'tip':
      return `<svg class="mdx-icon" ${base}><path d="M6 12.2h4M6.6 14h2.8M8 2a4 4 0 0 0-2.5 7.1c.5.4.8 1 .8 1.6v.3h3.4v-.3c0-.6.3-1.2.8-1.6A4 4 0 0 0 8 2Z"/></svg>`
    case 'warning':
    case 'caution':
      return `<svg class="mdx-icon" ${base}><path d="M8 2.2 14 13H2L8 2.2Z"/><path d="M8 6.2v3.2"/><circle cx="8" cy="11.3" r="0.6" fill="currentColor" stroke="none"/></svg>`
    case 'danger':
      return `<svg class="mdx-icon" ${base}><circle cx="8" cy="8" r="6.25"/><path d="m5.7 5.7 4.6 4.6M10.3 5.7l-4.6 4.6"/></svg>`
    case 'important':
      return `<svg class="mdx-icon" ${base}><path d="M8 2.2 13.5 5v6L8 13.8 2.5 11V5L8 2.2Z"/><path d="M8 5.8v3.2"/><circle cx="8" cy="11" r="0.6" fill="currentColor" stroke="none"/></svg>`
    case 'image':
      return `<svg class="mdx-icon" ${base}><rect x="2" y="2.75" width="12" height="10.5" rx="1.75"/><circle cx="5.6" cy="6.2" r="1.1"/><path d="m14 10.6-3.2-3.2a1 1 0 0 0-1.4 0L4.4 12.4"/></svg>`
    case 'code':
      return `<svg class="mdx-icon" ${base}><path d="m5.2 4.8-3 3.2 3 3.2M10.8 4.8l3 3.2-3 3.2M9 3.5l-2 9"/></svg>`
    case 'component':
      return `<svg class="mdx-icon" ${base}><path d="M8 2.2 13.2 5.2v5.6L8 13.8 2.8 10.8V5.2L8 2.2Z"/><path d="M2.8 5.2 8 8.2l5.2-3M8 8.2v5.6"/></svg>`
    case 'copy':
      return `<svg class="mdx-icon" ${base}><rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M3.5 10.5H3a1.2 1.2 0 0 1-1.2-1.2V3A1.2 1.2 0 0 1 3 1.8h6.3A1.2 1.2 0 0 1 10.5 3v.5"/></svg>`
    case 'chevron':
      return `<svg class="mdx-icon mdx-chevron" ${base}><path d="m6 4 4 4-4 4"/></svg>`
    case 'external':
      return `<svg class="mdx-icon mdx-ext-svg" ${base}><path d="M6.5 3.5H3.75A1.25 1.25 0 0 0 2.5 4.75v7.5A1.25 1.25 0 0 0 3.75 13.5h7.5a1.25 1.25 0 0 0 1.25-1.25V9.5M9.5 2.5h4v4M13.5 2.5 7.5 8.5"/></svg>`
    case 'check':
      return `<svg class="mdx-icon" ${base}><path d="m3.5 8.3 3 3 6-6.3"/></svg>`
    default:
      return ''
  }
}

function formatResolvedFrontmatterScalar(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (Array.isArray(value) && value.length <= 8) {
    const formatted: string[] = []
    for (const item of value) {
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        formatted.push(String(item))
      } else {
        return null
      }
    }
    return formatted.join(', ')
  }
  return null
}

/**
 * Safely resolves simple dot-separated `frontmatter.foo.bar` property paths against parsed YAML
 * frontmatter without eval and with strict prototype-pollution guards.
 */
export function resolveFrontmatterExpression(
  expr: string,
  frontmatter: FrontmatterData | null
): ResolvedFrontmatterValue | null {
  if (!frontmatter || !frontmatter.data) return null
  const trimmed = expr.trim()
  if (!/^frontmatter(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+$/.test(trimmed)) {
    return null
  }
  const segments = trimmed.split('.').slice(1)
  let current: unknown = frontmatter.data
  for (const key of segments) {
    if (FORBIDDEN_FM_KEYS.has(key)) return null
    if (typeof current !== 'object' || current === null || Array.isArray(current)) {
      return null
    }
    if (!Object.prototype.hasOwnProperty.call(current, key)) {
      return null
    }
    current = (current as Record<string, unknown>)[key]
  }
  if (current === null || current === undefined) return null
  const display = formatResolvedFrontmatterScalar(current)
  if (display === null) return null
  return { expr: trimmed, display, value: current }
}

function parseProps(attributes?: MdxAttribute[], frontmatter: FrontmatterData | null = null): ParsedProp[] {
  if (!Array.isArray(attributes)) return []
  const result: ParsedProp[] = []
  for (const attr of attributes) {
    if (attr.type === 'mdxJsxExpressionAttribute') {
      result.push({
        name: '...',
        kind: 'spread',
        rawExpression: attr.value.trim()
      })
      continue
    }
    if (attr.value === null || attr.value === undefined) {
      result.push({
        name: attr.name,
        kind: 'boolean',
        boolValue: true
      })
      continue
    }
    if (typeof attr.value === 'string') {
      result.push({
        name: attr.name,
        kind: 'string',
        stringValue: attr.value
      })
      continue
    }
    const raw = (attr.value.value ?? '').trim()
    if (raw === 'true' || raw === 'false') {
      result.push({
        name: attr.name,
        kind: 'boolean',
        boolValue: raw === 'true',
        rawExpression: raw
      })
      continue
    }
    // Extract simple quoted string literal like {'note'} or {"info"} without eval
    const strMatch = /^(?:'([^'\\]*)'|"([^"\\]*)"|`([^`\\$]*)`)$/.exec(raw)
    if (strMatch) {
      result.push({
        name: attr.name,
        kind: 'string',
        stringValue: strMatch[1] ?? strMatch[2] ?? strMatch[3] ?? '',
        rawExpression: raw
      })
      continue
    }
    // Safely resolve static `frontmatter.foo` references without eval
    const fmResolved = resolveFrontmatterExpression(raw, frontmatter)
    if (fmResolved) {
      result.push({
        name: attr.name,
        kind: 'string',
        stringValue: fmResolved.display,
        rawExpression: raw,
        resolvedFrom: fmResolved.expr
      })
      continue
    }
    result.push({
      name: attr.name,
      kind: 'expression',
      rawExpression: raw
    })
  }
  return result
}

function getPropString(props: ParsedProp[], ...names: string[]): string | undefined {
  const lowered = names.map((n) => n.toLowerCase())
  for (const p of props) {
    if (lowered.includes(p.name.toLowerCase())) {
      if (p.kind === 'string' && p.stringValue !== undefined) return p.stringValue
      if (p.kind === 'expression' && p.rawExpression !== undefined) return p.rawExpression
    }
  }
  return undefined
}

function getPropBool(props: ParsedProp[], ...names: string[]): boolean | undefined {
  const lowered = names.map((n) => n.toLowerCase())
  for (const p of props) {
    if (lowered.includes(p.name.toLowerCase())) {
      if (p.kind === 'boolean') return p.boolValue
      if (p.kind === 'string') return p.stringValue !== 'false'
    }
  }
  return undefined
}

function getPropNumber(props: ParsedProp[], ...names: string[]): number | undefined {
  const val = getPropString(props, ...names)
  if (val === undefined) return undefined
  const num = Number(val)
  return Number.isFinite(num) ? num : undefined
}

/** Safely parses a simple JS string array literal like `['npm', "pnpm", 'yarn']` without eval. */
function parseSimpleStringArray(raw?: string): string[] | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null
  const inner = trimmed.slice(1, -1).trim()
  if (!inner) return []
  const items: string[] = []
  const re = /(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*(?:,|$)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(inner)) !== null) {
    if (inner.slice(lastIndex, match.index).trim() !== '') {
      return null
    }
    const val = (match[1] ?? match[2] ?? '').replace(/\\(['"\\])/g, '$1')
    items.push(val)
    lastIndex = re.lastIndex
  }
  if (inner.slice(lastIndex).trim() !== '') {
    return null
  }
  return items
}

function formatPropChip(prop: ParsedProp): string {
  if (prop.kind === 'spread') {
    return `<span class="mdx-prop-chip"><span class="mdx-prop-val">{${escapeHtml(prop.rawExpression ?? '...')}}</span></span>`
  }
  if (prop.kind === 'boolean') {
    if (prop.boolValue === true && !prop.rawExpression) {
      return `<span class="mdx-prop-chip"><span class="mdx-prop-key">${escapeHtml(prop.name)}</span></span>`
    }
    return `<span class="mdx-prop-chip"><span class="mdx-prop-key">${escapeHtml(prop.name)}</span>=<span class="mdx-prop-val">{${prop.boolValue ? 'true' : 'false'}}</span></span>`
  }
  if (prop.kind === 'string') {
    if (prop.resolvedFrom) {
      return `<span class="mdx-prop-chip mdx-prop-resolved" data-resolved-from="${escapeHtml(prop.resolvedFrom)}" title="Resolved from {${escapeHtml(prop.resolvedFrom)}}"><span class="mdx-prop-key">${escapeHtml(prop.name)}</span>=<span class="mdx-prop-str">"${escapeHtml(prop.stringValue ?? '')}"</span></span>`
    }
    return `<span class="mdx-prop-chip"><span class="mdx-prop-key">${escapeHtml(prop.name)}</span>=<span class="mdx-prop-str">"${escapeHtml(prop.stringValue ?? '')}"</span></span>`
  }
  return `<span class="mdx-prop-chip"><span class="mdx-prop-key">${escapeHtml(prop.name)}</span>=<span class="mdx-prop-val">{${escapeHtml(prop.rawExpression ?? '')}}</span></span>`
}

function renderHastNodes(nodes: HastNode[]): string {
  let out = ''
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeHtml(node.value ?? '')
      continue
    }
    if (node.type === 'element' && node.tagName === 'span') {
      const classes = (node.properties?.className ?? []).filter((c) =>
        /^[a-zA-Z0-9_-]+$/.test(c)
      )
      const inner = renderHastNodes(node.children ?? [])
      if (classes.length > 0) {
        out += `<span class="${classes.join(' ')}">${inner}</span>`
      } else {
        out += inner
      }
      continue
    }
    if (Array.isArray(node.children)) {
      out += renderHastNodes(node.children)
    }
  }
  return out
}

function highlightToHtml(code: string, lang?: string | null): string {
  const hast = highlightCode(code, lang)
  if (!hast) {
    return escapeHtml(code)
  }
  return renderHastNodes(hast)
}

function parseCodeMetaTitle(meta?: string | null): string | null {
  if (!meta) return null
  const match = /(?:^|\s)(?:title|filename|file)=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(meta)
  return match ? (match[1] ?? match[2] ?? match[3] ?? null) : null
}

function renderImagePlaceholder(url: string, alt: string, title?: string | null): string {
  const classified = classifyImageUrl(url)
  if (classified.kind === 'data-image') {
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
    const caption = title ? `<figcaption class="mdx-figcaption">${escapeHtml(title)}</figcaption>` : ''
    return `<figure class="mdx-figure"><img class="mdx-image" src="${escapeHtml(classified.url)}" alt="${escapeHtml(alt)}"${titleAttr} />${caption}</figure>`
  }

  const badgeLabel =
    classified.kind === 'external'
      ? 'External image'
      : classified.kind === 'unsafe'
        ? 'Blocked image URL'
        : 'Relative asset'
  const displayAlt = alt.trim() || title?.trim() || 'Image'
  const srcLine = classified.kind === 'unsafe' ? 'URL blocked for security' : classified.url
  const pendingAttrs =
    classified.kind === 'relative' || classified.kind === 'external'
      ? ` data-mdx-image="pending" data-image-src="${escapeHtml(classified.url)}" data-image-alt="${escapeHtml(alt)}" data-image-title="${escapeHtml(title ?? '')}"`
      : ''

  return (
    `<figure class="mdx-image-placeholder" data-image-kind="${classified.kind}"${pendingAttrs}>` +
    `<div class="mdx-image-placeholder-icon">${renderSvgIcon('image')}</div>` +
    `<div class="mdx-image-placeholder-body">` +
    `<div class="mdx-image-placeholder-top">` +
    `<span class="mdx-image-placeholder-alt">${escapeHtml(displayAlt)}</span>` +
    `<span class="mdx-image-placeholder-badge">${escapeHtml(badgeLabel)}</span>` +
    `</div>` +
    `<code class="mdx-image-placeholder-src">${escapeHtml(srcLine)}</code>` +
    `<div class="mdx-image-placeholder-hint" hidden></div>` +
    `</div>` +
    `</figure>`
  )
}

function renderSafeLink(
  rawUrl: string,
  innerHtml: string,
  title?: string | null,
  extraClass = ''
): string {
  const classified = classifyUrl(rawUrl)
  const clsPrefix = extraClass ? `${extraClass} ` : ''
  if (classified.kind === 'external') {
    const tooltip = title ? `${title} (${classified.url})` : classified.url
    return `<a class="${clsPrefix}mdx-link mdx-link-external" href="${escapeHtml(classified.url)}" data-external-url="${escapeHtml(classified.url)}" rel="noopener noreferrer" title="${escapeHtml(tooltip)}">${innerHtml}${renderSvgIcon('external')}</a>`
  }
  if (classified.kind === 'anchor') {
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
    return `<a class="${clsPrefix}mdx-link mdx-link-anchor" href="${escapeHtml(classified.url)}" data-anchor-target="${escapeHtml(classified.targetId)}"${titleAttr}>${innerHtml}</a>`
  }
  if (classified.kind === 'relative') {
    const tooltip = title ? `${title} (${classified.url})` : `Relative link: ${classified.url}`
    return `<a class="${clsPrefix}mdx-link mdx-link-relative" href="#" data-relative-url="${escapeHtml(classified.url)}" title="${escapeHtml(tooltip)}">${innerHtml}</a>`
  }
  return `<span class="${clsPrefix}mdx-link-sanitized" data-blocked-url="true" title="Blocked unsafe URL">${innerHtml}</span>`
}

function formatFrontmatterValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '<span class="mdx-fm-muted">null</span>'
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return `<code class="mdx-fm-code">${escapeHtml(String(value))}</code>`
  }
  if (typeof value === 'string') {
    return escapeHtml(value)
  }
  if (value instanceof Date) {
    return escapeHtml(value.toISOString().slice(0, 10))
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => `<span class="mdx-fm-chip">${escapeHtml(typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item))}</span>`)
      .join(' ')
  }
  return `<code class="mdx-fm-code">${escapeHtml(JSON.stringify(value))}</code>`
}

function formatFrontmatterSummaryPreview(data: Record<string, unknown>, title: string | null): string {
  if (title && title.trim()) return title.trim()
  for (const [key, val] of Object.entries(data)) {
    if (val === null || val === undefined) continue
    if (typeof val === 'string' && val.trim()) return `${key}: ${val.trim()}`
    if (typeof val === 'number' || typeof val === 'boolean') return `${key}: ${String(val)}`
    if (val instanceof Date) return `${key}: ${val.toISOString().slice(0, 10)}`
  }
  return ''
}

function renderFrontmatter(fm: FrontmatterData): string {
  if (fm.error || !fm.data) {
    return (
      `<section class="mdx-frontmatter mdx-frontmatter-error" aria-label="Frontmatter">` +
      `<button type="button" class="mdx-fm-bar" data-fm-toggle="true" aria-expanded="false">` +
      `<span class="mdx-fm-bar-left">` +
      renderSvgIcon('chevron') +
      `<span class="mdx-fm-bar-label">Frontmatter</span>` +
      `<span class="mdx-fm-bar-badge mdx-fm-bar-badge-error">Error</span>` +
      `</span>` +
      `<span class="mdx-fm-bar-preview">${escapeHtml(fm.error ?? 'Invalid YAML')}</span>` +
      `</button>` +
      `<div class="mdx-fm-card-body">` +
      `<div class="mdx-fm-eyebrow">Frontmatter (YAML parse error)</div>` +
      `<div class="mdx-fm-error-msg">${escapeHtml(fm.error ?? 'Invalid YAML')}</div>` +
      `<pre class="mdx-fm-raw"><code>${escapeHtml(fm.raw)}</code></pre>` +
      `</div>` +
      `</section>`
    )
  }

  const entries = Object.entries(fm.data)
  if (entries.length === 0) return ''

  const data = fm.data
  const title = typeof data.title === 'string' ? data.title : null
  const description =
    typeof data.description === 'string'
      ? data.description
      : typeof data.summary === 'string'
        ? data.summary
        : null

  const tagKey = ['tags', 'keywords', 'categories'].find((k) => Array.isArray(data[k]))
  const tags = tagKey ? (data[tagKey] as unknown[]).map((t) => String(t)) : []

  const metaPillKeys = ['date', 'updated', 'publishedAt', 'author', 'authors', 'status', 'version']
  const metaPills: { key: string; value: string }[] = []
  const consumed = new Set<string>()
  if (title !== null) consumed.add('title')
  if (description !== null) consumed.add(typeof data.description === 'string' ? 'description' : 'summary')
  if (tagKey) consumed.add(tagKey)

  for (const key of metaPillKeys) {
    if (key in data && data[key] !== undefined && data[key] !== null) {
      consumed.add(key)
      const val = data[key]
      const formatted = Array.isArray(val)
        ? val.map(String).join(', ')
        : val instanceof Date
          ? val.toISOString().slice(0, 10)
          : String(val)
      metaPills.push({ key, value: formatted })
    }
  }

  const extraEntries = entries.filter(([k]) => !consumed.has(k))
  const summaryPreview = formatFrontmatterSummaryPreview(data, title)

  let html = `<section class="mdx-frontmatter" aria-label="Document metadata">`
  html +=
    `<button type="button" class="mdx-fm-bar" data-fm-toggle="true" aria-expanded="false">` +
    `<span class="mdx-fm-bar-left">` +
    renderSvgIcon('chevron') +
    `<span class="mdx-fm-bar-label">Frontmatter</span>` +
    `<span class="mdx-fm-bar-badge">${entries.length}</span>` +
    `</span>` +
    (summaryPreview ? `<span class="mdx-fm-bar-preview">${escapeHtml(summaryPreview)}</span>` : '') +
    `</button>`
  html += `<div class="mdx-fm-card-body">`
  html += `<div class="mdx-fm-top"><span class="mdx-fm-eyebrow">Frontmatter</span>`
  if (metaPills.length > 0) {
    html += `<div class="mdx-fm-pills">`
    for (const pill of metaPills) {
      html += `<span class="mdx-fm-pill"><span class="mdx-fm-pill-key">${escapeHtml(pill.key)}</span><span class="mdx-fm-pill-val">${escapeHtml(pill.value)}</span></span>`
    }
    html += `</div>`
  }
  html += `</div>`

  if (title) {
    html += `<div class="mdx-fm-title">${escapeHtml(title)}</div>`
  }
  if (description) {
    html += `<p class="mdx-fm-desc">${escapeHtml(description)}</p>`
  }
  if (tags.length > 0) {
    html += `<div class="mdx-fm-tags">`
    for (const tag of tags) {
      html += `<span class="mdx-fm-tag">#${escapeHtml(tag)}</span>`
    }
    html += `</div>`
  }
  if (extraEntries.length > 0) {
    html += `<dl class="mdx-fm-grid">`
    for (const [key, val] of extraEntries) {
      html += `<div class="mdx-fm-row"><dt>${escapeHtml(key)}</dt><dd>${formatFrontmatterValue(val)}</dd></div>`
    }
    html += `</dl>`
  }

  html += `</div>`
  html += `</section>`
  return html
}

function renderEsmBar(doc: ParsedMdxDocument): string {
  if (doc.esm.length === 0) return ''
  const combined = doc.esm.map((item) => item.code).join('\n\n')
  const highlighted = highlightToHtml(combined, 'typescript')
  const count = doc.esm.reduce((sum, item) => sum + item.statementCount, 0)
  return (
    `<details class="mdx-esm-bar">` +
    `<summary class="mdx-esm-summary">` +
    `<span class="mdx-esm-summary-left">` +
    renderSvgIcon('chevron') +
    renderSvgIcon('code') +
    `<span>Imports / Exports</span>` +
    `<span class="mdx-esm-badge">${count}</span>` +
    `</span>` +
    `<span class="mdx-esm-hint">Static ESM (not executed)</span>` +
    `</summary>` +
    `<div class="mdx-esm-body"><pre class="mdx-code-pre"><code class="hljs language-typescript">${highlighted}</code></pre></div>` +
    `</details>`
  )
}

function renderParseErrorBanner(doc: ParsedMdxDocument): string {
  if (!doc.parseError) return ''
  const { message, line, column } = doc.parseError
  const loc =
    line !== undefined
      ? column !== undefined
        ? `Line ${line}, Col ${column}`
        : `Line ${line}`
      : null
  return (
    `<div class="mdx-error-banner" role="alert">` +
    `<div class="mdx-error-banner-head">` +
    renderSvgIcon('warning') +
    `<span class="mdx-error-banner-title">MDX parse error — showing Markdown fallback</span>` +
    (loc ? `<span class="mdx-error-banner-loc">${escapeHtml(loc)}</span>` : '') +
    `</div>` +
    `<div class="mdx-error-banner-msg">${escapeHtml(message)}</div>` +
    `</div>`
  )
}

interface RenderContext {
  doc: ParsedMdxDocument
  tabsCounter: number
  footnoteOrder: string[]
  footnoteIndex: Map<string, number>
  inSvg: boolean
  inPre: boolean
}

function renderChildren(nodes: MdastNode[] | undefined, ctx: RenderContext): string {
  if (!Array.isArray(nodes) || nodes.length === 0) return ''
  return nodes.map((child) => renderNode(child, ctx)).join('')
}

function detectGithubAlert(
  node: MdastNode
): { variant: string; title: string; restChildren: MdastNode[] } | null {
  const children = node.children ?? []
  if (children.length === 0 || children[0].type !== 'paragraph') return null
  const firstPara = children[0]
  const paraChildren = firstPara.children ?? []
  if (paraChildren.length === 0 || paraChildren[0].type !== 'text') return null
  const firstText = paraChildren[0].value ?? ''
  const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|$)/i.exec(firstText)
  if (!match) return null

  const variant = CALLOUT_VARIANT_MAP[match[1].toLowerCase()] ?? 'note'
  const title = CALLOUT_DEFAULT_TITLES[variant] ?? match[1]
  const remainingText = firstText.slice(match[0].length)

  const newFirstParaChildren: MdastNode[] = []
  if (remainingText.length > 0) {
    newFirstParaChildren.push({ type: 'text', value: remainingText })
  }
  for (let i = 1; i < paraChildren.length; i++) {
    if (i === 1 && remainingText.length === 0 && paraChildren[i].type === 'break') {
      continue
    }
    newFirstParaChildren.push(paraChildren[i])
  }

  const restChildren: MdastNode[] = []
  if (newFirstParaChildren.length > 0) {
    restChildren.push({ ...firstPara, children: newFirstParaChildren })
  }
  for (let i = 1; i < children.length; i++) {
    restChildren.push(children[i])
  }
  return { variant, title, restChildren }
}

function renderCallout(
  variantInput: string,
  titleInput: string | undefined,
  bodyHtml: string
): string {
  const variant = CALLOUT_VARIANT_MAP[variantInput.toLowerCase()] ?? 'note'
  const title = titleInput?.trim() || CALLOUT_DEFAULT_TITLES[variant] || 'Note'
  return (
    `<aside class="mdx-callout mdx-callout-${variant}" role="note">` +
    `<div class="mdx-callout-header">${renderSvgIcon(variant)}<span class="mdx-callout-title">${escapeHtml(title)}</span></div>` +
    `<div class="mdx-callout-body">${bodyHtml}</div>` +
    `</aside>`
  )
}

function unwrapContainerJsxChildren(nodes: MdastNode[] | undefined, allowedTags: Set<string>): MdastNode[] {
  const out: MdastNode[] = []
  for (const node of nodes ?? []) {
    if (node.type === 'text' && (node.value ?? '').trim() === '') {
      continue
    }
    if (
      (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
      typeof node.name === 'string' &&
      allowedTags.has(node.name.toLowerCase())
    ) {
      out.push(node)
      continue
    }
    if (node.type === 'paragraph' && Array.isArray(node.children)) {
      const meaningful = node.children.filter(
        (c) => !(c.type === 'text' && (c.value ?? '').trim() === '')
      )
      if (
        meaningful.length > 0 &&
        meaningful.every(
          (c) =>
            (c.type === 'mdxJsxFlowElement' || c.type === 'mdxJsxTextElement') &&
            typeof c.name === 'string' &&
            allowedTags.has(c.name.toLowerCase())
        )
      ) {
        out.push(...meaningful)
        continue
      }
    }
  }
  return out
}

const BLOCK_LEVEL_JSX_TAGS = new Set([
  'tabs',
  'tab',
  'tabitem',
  'steps',
  'step',
  'cards',
  'cardgroup',
  'card',
  'details',
  'accordion',
  'accordiongroup',
  'div',
  'figure',
  'table',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'nav',
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'ul',
  'ol',
  'dl',
  'pre',
  'hr',
  'svg'
])

function isBlockLevelJsxName(name?: string | null): boolean {
  if (!name) return false
  const lower = name.toLowerCase()
  return BLOCKED_TAGS.has(lower) || CALLOUT_TAGS.has(lower) || BLOCK_LEVEL_JSX_TAGS.has(lower)
}

function renderTabs(node: MdastNode, props: ParsedProp[], ctx: RenderContext): string {
  const itemsProp = parseSimpleStringArray(getPropString(props, 'items', 'values', 'labels'))
  const defaultValue = getPropString(props, 'defaultValue', 'defaultTab')
  const defaultIndex = getPropNumber(props, 'defaultIndex')

  const rawChildren = (node.children ?? []).filter(
    (c) => !(c.type === 'text' && (c.value ?? '').trim() === '')
  )

  const tabNodes = unwrapContainerJsxChildren(rawChildren, new Set(['tab', 'tabitem']))
  const panesSource = tabNodes.length > 0 ? tabNodes : rawChildren

  if (panesSource.length === 0) {
    return `<div class="mdx-tabs mdx-tabs-empty">Empty Tabs</div>`
  }

  const panes = panesSource.map((pane, idx) => {
    const paneProps = parseProps(pane.attributes, ctx.doc.frontmatter)
    const value = getPropString(paneProps, 'value')
    const label =
      getPropString(paneProps, 'label', 'title', 'name') ??
      itemsProp?.[idx] ??
      value ??
      `Tab ${idx + 1}`
    const bodyHtml =
      tabNodes.length > 0 ? renderChildren(pane.children, ctx) : renderNode(pane, ctx)
    return { label, value: value ?? label, bodyHtml }
  })

  let activeIdx = 0
  if (defaultIndex !== undefined && defaultIndex >= 0 && defaultIndex < panes.length) {
    activeIdx = Math.floor(defaultIndex)
  } else if (defaultValue) {
    const found = panes.findIndex(
      (p) =>
        p.value.toLowerCase() === defaultValue.toLowerCase() ||
        p.label.toLowerCase() === defaultValue.toLowerCase()
    )
    if (found >= 0) activeIdx = found
  }

  const groupId = `mdx-tabs-${++ctx.tabsCounter}`
  const tabButtons = panes
    .map((p, idx) => {
      const selected = idx === activeIdx
      return `<button type="button" class="mdx-tab-btn${selected ? ' is-active' : ''}" role="tab" id="${groupId}-tab-${idx}" aria-selected="${selected ? 'true' : 'false'}" aria-controls="${groupId}-panel-${idx}" data-tab-index="${idx}">${escapeHtml(p.label)}</button>`
    })
    .join('')

  const tabPanels = panes
    .map((p, idx) => {
      const selected = idx === activeIdx
      return `<div class="mdx-tab-panel${selected ? ' is-active' : ''}" role="tabpanel" id="${groupId}-panel-${idx}" aria-labelledby="${groupId}-tab-${idx}" data-tab-panel-index="${idx}"${selected ? '' : ' hidden'}>${p.bodyHtml}</div>`
    })
    .join('')

  return (
    `<div class="mdx-tabs" data-mdx-tabs="${groupId}">` +
    `<div class="mdx-tabs-list" role="tablist">${tabButtons}</div>` +
    `<div class="mdx-tabs-panels">${tabPanels}</div>` +
    `</div>`
  )
}

function renderSteps(node: MdastNode, ctx: RenderContext): string {
  const children = (node.children ?? []).filter(
    (c) => !(c.type === 'text' && (c.value ?? '').trim() === '')
  )

  const stepElements = unwrapContainerJsxChildren(children, new Set(['step']))

  if (stepElements.length > 0) {
    const itemsHtml = stepElements
      .map((step, idx) => {
        const sProps = parseProps(step.attributes, ctx.doc.frontmatter)
        const title = getPropString(sProps, 'title', 'label', 'heading')
        const body = renderChildren(step.children, ctx)
        return (
          `<li class="mdx-step">` +
          `<div class="mdx-step-marker" aria-hidden="true">${idx + 1}</div>` +
          `<div class="mdx-step-content">` +
          (title ? `<div class="mdx-step-title">${escapeHtml(title)}</div>` : '') +
          `<div class="mdx-step-body">${body}</div>` +
          `</div>` +
          `</li>`
        )
      })
      .join('')
    return `<ol class="mdx-steps">${itemsHtml}</ol>`
  }

  // Nextra/Fumadocs style: headings inside <Steps> start each step
  const groups: { heading?: MdastNode; body: MdastNode[] }[] = []
  for (const child of children) {
    if (child.type === 'heading') {
      groups.push({ heading: child, body: [] })
    } else {
      if (groups.length === 0) {
        groups.push({ body: [] })
      }
      groups[groups.length - 1].body.push(child)
    }
  }

  const itemsHtml = groups
    .map((group, idx) => {
      const titleHtml = group.heading
        ? `<div class="mdx-step-title">${renderChildren(group.heading.children, ctx)}</div>`
        : ''
      const bodyHtml = renderChildren(group.body, ctx)
      return (
        `<li class="mdx-step">` +
        `<div class="mdx-step-marker" aria-hidden="true">${idx + 1}</div>` +
        `<div class="mdx-step-content">${titleHtml}<div class="mdx-step-body">${bodyHtml}</div></div>` +
        `</li>`
      )
    })
    .join('')

  return `<ol class="mdx-steps">${itemsHtml}</ol>`
}

function renderCard(node: MdastNode, props: ParsedProp[], ctx: RenderContext): string {
  const title = getPropString(props, 'title', 'heading', 'label')
  const description = getPropString(props, 'description', 'subtitle')
  const href = getPropString(props, 'href', 'url', 'to')
  const icon = getPropString(props, 'icon')
  const bodyHtml = renderChildren(node.children, ctx)

  let headerInner = ''
  if (icon) {
    headerInner += `<span class="mdx-card-icon">${escapeHtml(icon)}</span>`
  }
  if (title) {
    headerInner += `<span class="mdx-card-title">${escapeHtml(title)}</span>`
  }

  let titleBlock = ''
  if (headerInner) {
    if (href) {
      titleBlock = `<div class="mdx-card-header">${renderSafeLink(href, headerInner, title, 'mdx-card-link')}</div>`
    } else {
      titleBlock = `<div class="mdx-card-header">${headerInner}</div>`
    }
  }

  const descBlock = description ? `<p class="mdx-card-desc">${escapeHtml(description)}</p>` : ''
  const bodyBlock = bodyHtml ? `<div class="mdx-card-body">${bodyHtml}</div>` : ''

  return `<div class="mdx-card">${titleBlock}${descBlock}${bodyBlock}</div>`
}

function renderDetailsComponent(node: MdastNode, props: ParsedProp[], ctx: RenderContext): string {
  const isOpen = getPropBool(props, 'open', 'defaultOpen') ?? false
  let summaryHtml = ''
  const remainingChildren: MdastNode[] = []

  const titleProp = getPropString(props, 'title', 'summary', 'label', 'heading')
  if (titleProp) {
    summaryHtml = escapeHtml(titleProp)
    remainingChildren.push(...(node.children ?? []))
  } else {
    for (const child of node.children ?? []) {
      if (
        !summaryHtml &&
        (child.type === 'mdxJsxFlowElement' || child.type === 'mdxJsxTextElement') &&
        child.name?.toLowerCase() === 'summary'
      ) {
        summaryHtml = renderChildren(child.children, ctx)
      } else {
        remainingChildren.push(child)
      }
    }
    if (!summaryHtml) summaryHtml = 'Details'
  }

  const bodyHtml = renderChildren(remainingChildren, ctx)
  return (
    `<details class="mdx-accordion"${isOpen ? ' open' : ''}>` +
    `<summary class="mdx-accordion-summary">${renderSvgIcon('chevron')}<span>${summaryHtml}</span></summary>` +
    `<div class="mdx-accordion-body">${bodyHtml}</div>` +
    `</details>`
  )
}

function renderHtmlElement(
  tagName: string,
  node: MdastNode,
  props: ParsedProp[],
  ctx: RenderContext
): string {
  if (BLOCKED_TAGS.has(tagName)) {
    return ''
  }

  if (tagName === 'a') {
    const href = getPropString(props, 'href') ?? ''
    const title = getPropString(props, 'title')
    const inner = renderChildren(node.children, ctx) || escapeHtml(href)
    return renderSafeLink(href, inner, title)
  }

  if (tagName === 'img') {
    const src = getPropString(props, 'src') ?? ''
    const alt = getPropString(props, 'alt') ?? ''
    const title = getPropString(props, 'title')
    return renderImagePlaceholder(src, alt, title)
  }

  if (tagName === 'details') {
    return renderDetailsComponent(node, props, ctx)
  }

  if (tagName === 'kbd') {
    return `<kbd class="mdx-kbd">${renderChildren(node.children, ctx)}</kbd>`
  }

  if (tagName === 'hr') {
    return `<hr class="mdx-hr" />`
  }

  if (tagName === 'br') {
    return `<br />`
  }

  const buildSafeAttrParts = (omit?: Set<string>): string[] => {
    const parts: string[] = []
    for (const prop of props) {
      if (prop.kind === 'spread') continue
      const attrName = prop.name.toLowerCase()
      if (omit?.has(attrName) || attrName.startsWith('on') || !SAFE_HTML_ATTRS.has(attrName)) {
        continue
      }
      if (prop.kind === 'boolean') {
        if (prop.boolValue) parts.push(attrName)
      } else if (prop.kind === 'string' && prop.stringValue !== undefined) {
        parts.push(`${attrName}="${escapeHtml(prop.stringValue)}"`)
      }
    }
    return parts
  }

  if (/^h[1-6]$/.test(tagName)) {
    const depth = Number(tagName[1])
    const id = ctx.doc.headingIds.get(node) ?? getPropString(props, 'id')?.trim() ?? ''
    const inner = renderChildren(node.children, ctx)
    const idAttr = id ? ` id="${escapeHtml(id)}"` : ''
    const extraParts = buildSafeAttrParts(new Set(['id']))
    const extraStr = extraParts.length > 0 ? ` ${extraParts.join(' ')}` : ''
    const anchor = id
      ? `<a class="mdx-anchor" href="#${escapeHtml(id)}" data-anchor-target="${escapeHtml(id)}" aria-label="Jump to section">#</a>`
      : ''
    return `<h${depth}${idAttr}${extraStr} class="mdx-heading mdx-h${depth}">${anchor}<span class="mdx-heading-text">${inner}</span></h${depth}>`
  }

  const attrParts = buildSafeAttrParts()
  const attrStr = attrParts.length > 0 ? ` ${attrParts.join(' ')}` : ''
  if (VOID_HTML_TAGS.has(tagName)) {
    return `<${tagName}${attrStr} />`
  }
  if (tagName === 'pre') {
    const preCtx: RenderContext = ctx.inPre ? ctx : { ...ctx, inPre: true }
    const inner = renderChildren(node.children, preCtx)
    return `<pre${attrStr}>${inner}</pre>`
  }
  if (tagName === 'code') {
    const inner = renderChildren(node.children, ctx)
    return ctx.inPre
      ? `<code${attrStr}>${inner}</code>`
      : `<code class="mdx-inline-code"${attrStr}>${inner}</code>`
  }
  const inner = renderChildren(node.children, ctx)
  if (tagName === 'table') {
    return `<div class="mdx-table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table${attrStr}>${inner}</table></div>`
  }
  return `<${tagName}${attrStr}>${inner}</${tagName}>`
}

function sanitizeSvgAttrValue(canonicalAttr: string, rawValue: string): string | null {
  const cleaned = rawValue.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  if (!cleaned) return null
  if (/(?:javascript|vbscript|data)\s*:|expression\s*\(/i.test(cleaned)) {
    return null
  }
  if (canonicalAttr === 'xmlns') {
    return cleaned === 'http://www.w3.org/2000/svg' ? cleaned : null
  }
  if (canonicalAttr === 'href') {
    return /^#[A-Za-z_][A-Za-z0-9_.:-]*$/.test(cleaned) ? cleaned : null
  }
  if (SVG_URL_REF_ATTRS.has(canonicalAttr) && /url\s*\(/i.test(cleaned)) {
    return /^url\(\s*#[A-Za-z_][A-Za-z0-9_.:-]*\s*\)$/i.test(cleaned) ? cleaned : null
  }
  return cleaned
}

function renderSvgElement(
  lowerTag: string,
  node: MdastNode,
  props: ParsedProp[],
  ctx: RenderContext
): string {
  const canonicalTag = SVG_TAG_CANONICAL[lowerTag]
  if (!canonicalTag) return ''

  const attrParts: string[] = []
  const seenAttrs = new Set<string>()
  for (const prop of props) {
    if (prop.kind === 'spread') continue
    const lowerName = prop.name.toLowerCase()
    if (lowerName.startsWith('on') || lowerName === 'style') continue

    let canonicalAttr: string | undefined
    if (lowerName === 'href' || lowerName === 'xlink:href' || lowerName === 'xlinkhref') {
      canonicalAttr = 'href'
    } else {
      canonicalAttr = SVG_ATTR_CANONICAL[lowerName]
    }
    if (!canonicalAttr || seenAttrs.has(canonicalAttr)) continue

    let valueStr: string | null = null
    if (prop.kind === 'string' && prop.stringValue !== undefined) {
      valueStr = prop.stringValue
    } else if (
      prop.kind === 'expression' &&
      prop.rawExpression !== undefined &&
      /^-?\d+(?:\.\d+)?$/.test(prop.rawExpression.trim())
    ) {
      valueStr = prop.rawExpression.trim()
    } else if (prop.kind === 'boolean' && canonicalAttr === 'aria-hidden') {
      valueStr = prop.boolValue ? 'true' : 'false'
    }

    if (valueStr === null) continue
    const sanitized = sanitizeSvgAttrValue(canonicalAttr, valueStr)
    if (sanitized === null) continue

    seenAttrs.add(canonicalAttr)
    attrParts.push(`${canonicalAttr}="${escapeHtml(sanitized)}"`)
  }

  if (canonicalTag === 'svg' && !seenAttrs.has('xmlns')) {
    attrParts.unshift('xmlns="http://www.w3.org/2000/svg"')
  }

  const childCtx: RenderContext = ctx.inSvg ? ctx : { ...ctx, inSvg: true }
  const inner = renderChildren(node.children, childCtx)
  const attrStr = attrParts.length > 0 ? ` ${attrParts.join(' ')}` : ''
  const svgHtml = `<${canonicalTag}${attrStr}>${inner}</${canonicalTag}>`

  if (canonicalTag === 'svg' && !ctx.inSvg) {
    return `<div class="mdx-svg-wrap">${svgHtml}</div>`
  }
  return svgHtml
}

function renderUnknownComponent(
  tagName: string,
  node: MdastNode,
  props: ParsedProp[],
  isInline: boolean,
  ctx: RenderContext
): string {
  const propChips = props.map(formatPropChip).join('')
  const hasChildren = Array.isArray(node.children) && node.children.length > 0
  const bodyHtml = hasChildren ? renderChildren(node.children, ctx) : ''

  if (isInline) {
    return (
      `<span class="mdx-inline-component${hasChildren ? ' has-children' : ' is-self-closing'}" data-component-name="${escapeHtml(tagName)}" title="External JSX component (not executed in AST preview)">` +
      `<span class="mdx-inline-component-tag">&lt;${escapeHtml(tagName)}</span>` +
      (propChips ? `<span class="mdx-inline-component-props">${propChips}</span>` : '') +
      (bodyHtml
        ? `<span class="mdx-inline-component-tag">&gt;</span><span class="mdx-inline-component-body">${bodyHtml}</span><span class="mdx-inline-component-tag">&lt;/${escapeHtml(tagName)}&gt;</span>`
        : `<span class="mdx-inline-component-tag"> /&gt;</span>`) +
      `</span>`
    )
  }

  const hintText = hasChildren
    ? 'External component · AST preview'
    : 'External component · not executed in AST preview'
  const hintTitle = hasChildren
    ? 'External JSX component: children are rendered, but external component code is not executed in AST preview.'
    : 'External JSX component: external code is not executed in sandboxed AST preview.'

  return (
    `<div class="mdx-custom-component${hasChildren ? ' has-children' : ' is-self-closing'}" data-component-name="${escapeHtml(tagName)}">` +
    `<div class="mdx-custom-component-header">` +
    `<div class="mdx-custom-component-top">` +
    `<span class="mdx-custom-component-badge">${renderSvgIcon('component')}<code>&lt;${escapeHtml(tagName)}${hasChildren ? '' : ' /'}&gt;</code></span>` +
    `<span class="mdx-custom-component-hint" title="${escapeHtml(hintTitle)}">${escapeHtml(hintText)}</span>` +
    `</div>` +
    (propChips ? `<div class="mdx-custom-component-props">${propChips}</div>` : '') +
    `</div>` +
    (bodyHtml ? `<div class="mdx-custom-component-body">${bodyHtml}</div>` : '') +
    `</div>`
  )
}

function renderJsxElement(node: MdastNode, isInline: boolean, ctx: RenderContext): string {
  const name = node.name
  if (!name) {
    // JSX Fragment <>...</>
    return renderChildren(node.children, ctx)
  }

  const lower = name.toLowerCase()
  const props = parseProps(node.attributes, ctx.doc.frontmatter)

  // Always block dangerous HTML/SVG tags regardless of casing
  if (BLOCKED_TAGS.has(lower)) {
    return ''
  }

  // Safe inline SVG subtree handling
  if (lower === 'svg' || ctx.inSvg) {
    if (lower in SVG_TAG_CANONICAL) {
      return renderSvgElement(lower, node, props, ctx)
    }
    if (lower === 'a') {
      const href = getPropString(props, 'href', 'xlink:href', 'xlinkHref') ?? ''
      const title = getPropString(props, 'title')
      const inner = renderChildren(node.children, ctx)
      const classified = classifyUrl(href)
      if (classified.kind === 'external') {
        return `<a href="${escapeHtml(classified.url)}" data-external-url="${escapeHtml(classified.url)}" rel="noopener noreferrer"${title ? ` title="${escapeHtml(title)}"` : ''}>${inner}</a>`
      }
      if (classified.kind === 'anchor') {
        return `<a href="${escapeHtml(classified.url)}" data-anchor-target="${escapeHtml(classified.targetId)}"${title ? ` title="${escapeHtml(title)}"` : ''}>${inner}</a>`
      }
      return inner
    }
    // Drop unrecognized or unsafe elements inside <svg> (e.g. <image>, <foreignObject>)
    return ''
  }

  // Built-in documentation components (case-insensitive)
  if (CALLOUT_TAGS.has(lower)) {
    const defaultVariant = lower === 'callout' || lower === 'admonition' ? 'note' : lower
    const variant = getPropString(props, 'type', 'variant', 'kind', 'tone') ?? defaultVariant
    const title = getPropString(props, 'title', 'label', 'heading')
    const bodyHtml = renderChildren(node.children, ctx)
    return renderCallout(variant, title, bodyHtml)
  }

  if (lower === 'tabs') {
    return renderTabs(node, props, ctx)
  }

  if (lower === 'tab' || lower === 'tabitem') {
    // Standalone Tab outside Tabs
    const label = getPropString(props, 'label', 'title', 'value') ?? 'Tab'
    return `<div class="mdx-standalone-tab"><div class="mdx-standalone-tab-label">${escapeHtml(label)}</div>${renderChildren(node.children, ctx)}</div>`
  }

  if (lower === 'steps') {
    return renderSteps(node, ctx)
  }

  if (lower === 'step') {
    const title = getPropString(props, 'title', 'label', 'heading')
    return (
      `<div class="mdx-step-standalone">` +
      (title ? `<div class="mdx-step-title">${escapeHtml(title)}</div>` : '') +
      `<div class="mdx-step-body">${renderChildren(node.children, ctx)}</div>` +
      `</div>`
    )
  }

  if (lower === 'cards' || lower === 'cardgroup') {
    const colsRaw = getPropNumber(props, 'cols', 'columns')
    const cols = colsRaw !== undefined ? Math.min(4, Math.max(1, Math.round(colsRaw))) : null
    const styleAttr = cols ? ` style="--mdx-card-cols:${cols}"` : ''
    const unwrappedCards = unwrapContainerJsxChildren(node.children, new Set(['card']))
    const content =
      unwrappedCards.length > 0
        ? renderChildren(unwrappedCards, ctx)
        : renderChildren(node.children, ctx)
    return `<div class="mdx-cards"${styleAttr}>${content}</div>`
  }

  if (lower === 'card') {
    return renderCard(node, props, ctx)
  }

  if (lower === 'accordiongroup') {
    return `<div class="mdx-accordion-group">${renderChildren(node.children, ctx)}</div>`
  }

  if (lower === 'details' || lower === 'accordion') {
    return renderDetailsComponent(node, props, ctx)
  }

  if (lower === 'badge' || lower === 'tag' || lower === 'pill') {
    const rawTone = (getPropString(props, 'variant', 'type', 'tone', 'color') ?? 'neutral').toLowerCase()
    const allowedTones = new Set(['neutral', 'accent', 'info', 'success', 'tip', 'warning', 'danger', 'error'])
    const tone = allowedTones.has(rawTone) ? (rawTone === 'error' ? 'danger' : rawTone === 'tip' ? 'success' : rawTone) : 'neutral'
    const inner = renderChildren(node.children, ctx) || escapeHtml(getPropString(props, 'label', 'text') ?? '')
    return `<span class="mdx-badge mdx-badge-${tone}">${inner}</span>`
  }

  if (lower === 'kbd') {
    const inner = renderChildren(node.children, ctx) || escapeHtml(getPropString(props, 'label', 'text') ?? '')
    return `<kbd class="mdx-kbd">${inner}</kbd>`
  }

  // Standard lowercase HTML element
  if (name === lower && SAFE_HTML_TAGS.has(lower)) {
    return renderHtmlElement(lower, node, props, ctx)
  }

  // Unknown custom JSX component
  return renderUnknownComponent(name, node, props, isInline, ctx)
}

function renderExpression(value: string, isFlow: boolean, ctx: RenderContext): string {
  const trimmed = value.trim()
  // Pure JSX comment {/* ... */} — suppress silently as in standard MDX
  if (/^\/\*[\s\S]*\*\/$/.test(trimmed)) {
    return ''
  }
  if (!trimmed) return ''

  const fmResolved = resolveFrontmatterExpression(trimmed, ctx.doc.frontmatter)
  if (fmResolved) {
    if (ctx.inSvg) {
      return escapeHtml(fmResolved.display)
    }
    const inline = `<span class="mdx-fm-resolved" data-frontmatter-expr="${escapeHtml(fmResolved.expr)}" title="Resolved from {${escapeHtml(fmResolved.expr)}}">${escapeHtml(fmResolved.display)}</span>`
    return isFlow ? `<p class="mdx-fm-resolved-block">${inline}</p>` : inline
  }

  if (ctx.inSvg) {
    return ''
  }

  if (isFlow) {
    return (
      `<div class="mdx-expr-block" title="MDX expression (not evaluated)">` +
      `<span class="mdx-expr-label">Expression</span>` +
      `<code class="mdx-expr-code">{ ${escapeHtml(trimmed)} }</code>` +
      `</div>`
    )
  }
  return `<code class="mdx-expr-chip" title="MDX expression (not evaluated)">{${escapeHtml(trimmed)}}</code>`
}

function renderRawHtmlFallback(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  // Suppress HTML comments and dangerous elements completely
  if (/^<!--[\s\S]*-->$/.test(trimmed)) return ''
  if (/^<\s*\/?\s*(script|iframe|object|embed|style|link|meta|base|form)\b/i.test(trimmed)) {
    return ''
  }
  if (/^<\s*br\s*\/?\s*>$/i.test(trimmed)) return '<br />'
  if (/^<\s*hr\s*\/?\s*>$/i.test(trimmed)) return '<hr class="mdx-hr" />'
  return `<code class="mdx-raw-tag">${escapeHtml(trimmed)}</code>`
}

function renderNode(node: MdastNode, ctx: RenderContext): string {
  switch (node.type) {
    case 'heading': {
      const depth = Math.min(6, Math.max(1, node.depth ?? 1))
      const id = ctx.doc.headingIds.get(node) ?? ''
      const inner = renderChildren(node.children, ctx)
      const idAttr = id ? ` id="${escapeHtml(id)}"` : ''
      const anchor = id
        ? `<a class="mdx-anchor" href="#${escapeHtml(id)}" data-anchor-target="${escapeHtml(id)}" aria-label="Jump to section">#</a>`
        : ''
      return `<h${depth}${idAttr} class="mdx-heading mdx-h${depth}">${anchor}<span class="mdx-heading-text">${inner}</span></h${depth}>`
    }

    case 'paragraph': {
      const children = node.children ?? []
      if (ctx.inSvg) {
        return renderChildren(children, ctx)
      }
      const meaningful = children.filter(
        (c) => !(c.type === 'text' && (c.value ?? '').trim() === '')
      )
      // Unwrap standalone images or block-level JSX/HTML elements so block tags aren't nested in <p>
      if (
        meaningful.length > 0 &&
        meaningful.every(
          (c) =>
            c.type === 'image' ||
            c.type === 'imageReference' ||
            ((c.type === 'mdxJsxFlowElement' || c.type === 'mdxJsxTextElement') &&
              isBlockLevelJsxName(c.name))
        )
      ) {
        return renderChildren(meaningful, ctx)
      }
      const rendered = renderChildren(children, ctx)
      return rendered.trim() ? `<p>${rendered}</p>` : ''
    }

    case 'text':
      return escapeHtml(node.value ?? '')

    case 'strong':
      return `<strong>${renderChildren(node.children, ctx)}</strong>`

    case 'emphasis':
      return `<em>${renderChildren(node.children, ctx)}</em>`

    case 'delete':
      return `<del>${renderChildren(node.children, ctx)}</del>`

    case 'inlineCode':
      return `<code class="mdx-inline-code">${escapeHtml(node.value ?? '')}</code>`

    case 'break':
      return '<br />'

    case 'thematicBreak':
      return '<hr class="mdx-hr" />'

    case 'blockquote': {
      const alert = detectGithubAlert(node)
      if (alert) {
        return renderCallout(alert.variant, alert.title, renderChildren(alert.restChildren, ctx))
      }
      return `<blockquote class="mdx-blockquote">${renderChildren(node.children, ctx)}</blockquote>`
    }

    case 'list': {
      const tag = node.ordered ? 'ol' : 'ul'
      const startAttr =
        node.ordered && typeof node.start === 'number' && node.start !== 1
          ? ` start="${node.start}"`
          : ''
      const hasTask = (node.children ?? []).some((c) => typeof c.checked === 'boolean')
      const cls = hasTask ? ' class="mdx-task-list"' : ''
      return `<${tag}${startAttr}${cls}>${renderChildren(node.children, ctx)}</${tag}>`
    }

    case 'listItem': {
      const inner = renderChildren(node.children, ctx)
      if (typeof node.checked === 'boolean') {
        const checked = node.checked
        return (
          `<li class="mdx-task-item${checked ? ' is-checked' : ''}">` +
          `<span class="mdx-checkbox${checked ? ' is-checked' : ''}" role="checkbox" aria-checked="${checked ? 'true' : 'false'}" aria-label="${checked ? 'Completed task' : 'Incomplete task'}">${checked ? renderSvgIcon('check') : ''}</span>` +
          `<div class="mdx-task-content">${inner}</div>` +
          `</li>`
        )
      }
      return `<li>${inner}</li>`
    }

    case 'code': {
      const rawCode = node.value ?? ''
      const lang = node.lang?.trim() || ''
      const title = parseCodeMetaTitle(node.meta)
      const highlighted = highlightToHtml(rawCode, lang)
      const langLabel = lang || 'text'
      return (
        `<div class="mdx-code-block">` +
        `<div class="mdx-code-header">` +
        `<div class="mdx-code-meta">` +
        `<span class="mdx-code-lang">${escapeHtml(langLabel)}</span>` +
        (title ? `<span class="mdx-code-title">${escapeHtml(title)}</span>` : '') +
        `</div>` +
        `<button type="button" class="mdx-copy-btn" data-copy-code="true" aria-label="Copy code">${renderSvgIcon('copy')}<span>Copy</span></button>` +
        `</div>` +
        `<pre class="mdx-code-pre"><code class="hljs${lang ? ` language-${escapeHtml(lang.toLowerCase())}` : ''}">${highlighted}</code></pre>` +
        `</div>`
      )
    }

    case 'table': {
      const rows = node.children ?? []
      if (rows.length === 0) return ''
      const align = node.align ?? []
      const renderCells = (row: MdastNode, cellTag: 'th' | 'td'): string => {
        const cells = row.children ?? []
        return cells
          .map((cell, idx) => {
            const a = align[idx]
            const alignAttr =
              a === 'left' || a === 'center' || a === 'right' ? ` data-align="${a}"` : ''
            return `<${cellTag}${alignAttr}>${renderChildren(cell.children, ctx)}</${cellTag}>`
          })
          .join('')
      }
      const head = `<thead><tr>${renderCells(rows[0], 'th')}</tr></thead>`
      const bodyRows = rows
        .slice(1)
        .map((r) => `<tr>${renderCells(r, 'td')}</tr>`)
        .join('')
      const body = bodyRows ? `<tbody>${bodyRows}</tbody>` : ''
      return `<div class="mdx-table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="mdx-table">${head}${body}</table></div>`
    }

    case 'link': {
      const inner = renderChildren(node.children, ctx) || escapeHtml(node.url ?? '')
      return renderSafeLink(node.url ?? '', inner, node.title)
    }

    case 'linkReference': {
      const key = (node.identifier ?? '').toLowerCase()
      const def = ctx.doc.definitions.get(key)
      const inner = renderChildren(node.children, ctx)
      if (!def) {
        return escapeHtml(`[${extractPlainText(node)}]`)
      }
      return renderSafeLink(def.url, inner, def.title)
    }

    case 'image':
      return renderImagePlaceholder(node.url ?? '', node.alt ?? '', node.title)

    case 'imageReference': {
      const key = (node.identifier ?? '').toLowerCase()
      const def = ctx.doc.definitions.get(key)
      if (!def) {
        return renderImagePlaceholder(key, node.alt ?? '')
      }
      return renderImagePlaceholder(def.url, node.alt ?? '', def.title)
    }

    case 'footnoteReference': {
      const key = (node.identifier ?? '').toLowerCase()
      let num = ctx.footnoteIndex.get(key)
      if (num === undefined) {
        ctx.footnoteOrder.push(key)
        num = ctx.footnoteOrder.length
        ctx.footnoteIndex.set(key, num)
      }
      const fnId = `fn-${escapeHtml(key)}`
      const refId = `fnref-${escapeHtml(key)}`
      return `<sup class="mdx-fn-ref"><a href="#${fnId}" id="${refId}" data-anchor-target="${fnId}">${num}</a></sup>`
    }

    case 'mdxJsxFlowElement':
      return renderJsxElement(node, false, ctx)

    case 'mdxJsxTextElement':
      return renderJsxElement(node, true, ctx)

    case 'mdxFlowExpression': {
      const staticNodes = convertStaticEstreeExpression(node)
      if (staticNodes !== null) {
        return renderChildren(staticNodes, ctx)
      }
      return renderExpression(node.value ?? '', true, ctx)
    }

    case 'mdxTextExpression': {
      const staticNodes = convertStaticEstreeExpression(node)
      if (staticNodes !== null) {
        return renderChildren(staticNodes, ctx)
      }
      return renderExpression(node.value ?? '', false, ctx)
    }

    case 'html':
      return renderRawHtmlFallback(node.value ?? '')

    default:
      if (Array.isArray(node.children)) {
        return renderChildren(node.children, ctx)
      }
      return typeof node.value === 'string' ? escapeHtml(node.value) : ''
  }
}

function renderFootnotesSection(ctx: RenderContext): string {
  // Include referenced footnotes first, then any unreferenced definitions
  const orderedKeys = [...ctx.footnoteOrder]
  for (const key of ctx.doc.footnotes.keys()) {
    if (!ctx.footnoteIndex.has(key)) {
      orderedKeys.push(key)
    }
  }
  const existing = orderedKeys.filter((k) => ctx.doc.footnotes.has(k))
  if (existing.length === 0) return ''

  const items = existing
    .map((key) => {
      const fn = ctx.doc.footnotes.get(key)!
      const body = renderChildren(fn.children, ctx)
      const fnId = `fn-${escapeHtml(key)}`
      const refId = `fnref-${escapeHtml(key)}`
      return (
        `<li id="${fnId}" class="mdx-footnote-item">` +
        `<div class="mdx-footnote-row">` +
        `<div class="mdx-footnote-body">${body}</div>` +
        `<a class="mdx-footnote-back" href="#${refId}" data-anchor-target="${refId}" aria-label="Back to reference">↩</a>` +
        `</div>` +
        `</li>`
      )
    })
    .join('')

  return (
    `<section class="mdx-footnotes" aria-label="Footnotes">` +
    `<h2 class="mdx-footnotes-title">Footnotes</h2>` +
    `<ol class="mdx-footnotes-list">${items}</ol>` +
    `</section>`
  )
}

export function renderMdxDocument(doc: ParsedMdxDocument): string {
  const ctx: RenderContext = {
    doc,
    tabsCounter: 0,
    footnoteOrder: [],
    footnoteIndex: new Map(),
    inSvg: false,
    inPre: false
  }

  const errorBanner = renderParseErrorBanner(doc)
  const frontmatterHtml = doc.frontmatter ? renderFrontmatter(doc.frontmatter) : ''
  const esmHtml = renderEsmBar(doc)
  const bodyHtml = renderChildren(doc.children, ctx)
  const footnotesHtml = renderFootnotesSection(ctx)

  const isEmpty = !errorBanner && !frontmatterHtml && !esmHtml && !bodyHtml.trim()
  const contentHtml = isEmpty
    ? `<div class="mdx-empty-state"><p>Empty MDX document</p><span>Edit this file in Source view to see live preview updates.</span></div>`
    : `${errorBanner}${frontmatterHtml}${esmHtml}<div class="mdx-prose">${bodyHtml}</div>${footnotesHtml}`

  return contentHtml
}

export function renderMdx(source: string): { html: string; doc: ParsedMdxDocument } {
  const doc = parseMdxDocument(source)
  const html = renderMdxDocument(doc)
  return { html, doc }
}
