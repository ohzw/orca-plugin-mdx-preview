import {
  parseMarkdownAst,
  parseMdxAst,
  parseYaml,
  type MdastNode,
  type MdastRoot
} from './vendor/mdx-engine.js'

export interface FrontmatterData {
  raw: string
  data: Record<string, unknown> | null
  error?: string
}

export interface EsmStatement {
  code: string
  kind: 'import' | 'export' | 'mixed'
  statementCount: number
  line?: number
}

export interface TocHeading {
  id: string
  text: string
  depth: number
}

export interface ParseErrorInfo {
  message: string
  line?: number
  column?: number
}

export interface LinkDefinition {
  url: string
  title?: string | null
}

export interface FootnoteDefinitionData {
  identifier: string
  label: string
  children: MdastNode[]
}

export interface ParsedMdxDocument {
  mode: 'mdx' | 'markdown-fallback'
  frontmatter: FrontmatterData | null
  esm: EsmStatement[]
  headings: TocHeading[]
  headingIds: Map<MdastNode, string>
  definitions: Map<string, LinkDefinition>
  footnotes: Map<string, FootnoteDefinitionData>
  children: MdastNode[]
  parseError: ParseErrorInfo | null
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractErrorInfo(err: unknown): ParseErrorInfo {
  if (!err || typeof err !== 'object') {
    return { message: String(err ?? 'Unknown MDX parse error') }
  }
  const e = err as {
    reason?: unknown
    message?: unknown
    name?: unknown
    line?: unknown
    column?: unknown
    place?: {
      line?: unknown
      column?: unknown
      start?: { line?: unknown; column?: unknown }
    }
  }
  const lineRaw = e.line ?? e.place?.line ?? e.place?.start?.line
  const colRaw = e.column ?? e.place?.column ?? e.place?.start?.column
  let line = typeof lineRaw === 'number' && Number.isFinite(lineRaw) ? lineRaw : undefined
  let column = typeof colRaw === 'number' && Number.isFinite(colRaw) ? colRaw : undefined
  const message =
    typeof e.reason === 'string' && e.reason.trim()
      ? e.reason.trim()
      : typeof e.message === 'string' && e.message.trim()
        ? e.message.trim()
        : 'MDX syntax error'

  // Fallback for EOF/unclosed-tag VFileMessages that encode (line:col-...) in message or name
  if (line === undefined) {
    const inMessage = /\((\d+):(\d+)(?:-\d+:\d+)?\)/.exec(message)
    const inName = typeof e.name === 'string' ? /^(\d+):(\d+)/.exec(e.name) : null
    const match = inMessage ?? inName
    if (match) {
      line = Number(match[1])
      column = Number(match[2])
    }
  }
  return { message, line, column }
}

function classifyEsm(code: string): 'import' | 'export' | 'mixed' {
  const hasImport = /^\s*import\b/m.test(code)
  const hasExport = /^\s*export\b/m.test(code)
  if (hasImport && hasExport) return 'mixed'
  if (hasExport) return 'export'
  return 'import'
}

export function extractPlainText(node: MdastNode): string {
  if (typeof node.value === 'string') {
    if (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') {
      return `{${node.value.trim()}}`
    }
    return node.value
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractPlainText).join('')
  }
  return ''
}

export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'section'
}

function collectMetadata(
  nodes: MdastNode[],
  definitions: Map<string, LinkDefinition>,
  footnotes: Map<string, FootnoteDefinitionData>,
  headings: TocHeading[],
  headingIds: Map<MdastNode, string>,
  slugCounts: Map<string, number>
): void {
  for (const node of nodes) {
    if (node.type === 'definition' && node.identifier && typeof node.url === 'string') {
      definitions.set(node.identifier.toLowerCase(), {
        url: node.url,
        title: node.title ?? null
      })
      continue
    }

    if (node.type === 'footnoteDefinition' && node.identifier) {
      const key = node.identifier.toLowerCase()
      footnotes.set(key, {
        identifier: key,
        label: node.label || node.identifier,
        children: node.children ?? []
      })
      continue
    }

    if (node.type === 'heading' && typeof node.depth === 'number') {
      const text = extractPlainText(node).trim()
      const base = slugifyHeading(text)
      const count = slugCounts.get(base) ?? 0
      slugCounts.set(base, count + 1)
      const id = count === 0 ? base : `${base}-${count}`
      headingIds.set(node, id)
      headings.push({ id, text: text || 'Untitled section', depth: node.depth })
    }

    if (Array.isArray(node.children) && node.children.length > 0) {
      collectMetadata(node.children, definitions, footnotes, headings, headingIds, slugCounts)
    }
  }
}

export function parseMdxDocument(source: string): ParsedMdxDocument {
  let root: MdastRoot
  let mode: 'mdx' | 'markdown-fallback' = 'mdx'
  let parseError: ParseErrorInfo | null = null

  try {
    root = parseMdxAst(source)
  } catch (err) {
    mode = 'markdown-fallback'
    parseError = extractErrorInfo(err)
    try {
      root = parseMarkdownAst(source)
    } catch {
      root = {
        type: 'root',
        children: [{ type: 'paragraph', children: [{ type: 'text', value: source }] }]
      }
    }
  }

  let frontmatter: FrontmatterData | null = null
  const esm: EsmStatement[] = []
  const bodyChildren: MdastNode[] = []

  for (const node of root.children) {
    if (node.type === 'yaml' && typeof node.value === 'string' && frontmatter === null) {
      try {
        const parsed = parseYaml(node.value)
        if (isPlainRecord(parsed)) {
          frontmatter = { raw: node.value, data: parsed }
        } else if (parsed === null || parsed === undefined) {
          frontmatter = { raw: node.value, data: {} }
        } else {
          frontmatter = { raw: node.value, data: { value: parsed } }
        }
      } catch (yamlErr) {
        const msg = yamlErr instanceof Error ? yamlErr.message : String(yamlErr)
        frontmatter = { raw: node.value, data: null, error: msg }
      }
      continue
    }

    if (node.type === 'mdxjsEsm' && typeof node.value === 'string') {
      const code = node.value.trim()
      if (code) {
        const bodyLen = node.data?.estree?.body?.length
        const statementCount = typeof bodyLen === 'number' && bodyLen > 0 ? bodyLen : 1
        esm.push({
          code,
          kind: classifyEsm(code),
          statementCount,
          line: node.position?.start?.line
        })
      }
      continue
    }

    if (node.type === 'definition' || node.type === 'footnoteDefinition') {
      // Collected below from root.children so references anywhere resolve.
      continue
    }

    bodyChildren.push(node)
  }

  const definitions = new Map<string, LinkDefinition>()
  const footnotes = new Map<string, FootnoteDefinitionData>()
  const headings: TocHeading[] = []
  const headingIds = new Map<MdastNode, string>()
  const slugCounts = new Map<string, number>()

  // Collect definitions & footnotes from the entire root, and headings from bodyChildren.
  for (const node of root.children) {
    if (node.type === 'definition' && node.identifier && typeof node.url === 'string') {
      definitions.set(node.identifier.toLowerCase(), {
        url: node.url,
        title: node.title ?? null
      })
    } else if (node.type === 'footnoteDefinition' && node.identifier) {
      const key = node.identifier.toLowerCase()
      footnotes.set(key, {
        identifier: key,
        label: node.label || node.identifier,
        children: node.children ?? []
      })
    }
  }

  collectMetadata(bodyChildren, definitions, footnotes, headings, headingIds, slugCounts)

  return {
    mode,
    frontmatter,
    esm,
    headings,
    headingIds,
    definitions,
    footnotes,
    children: bodyChildren,
    parseError
  }
}
