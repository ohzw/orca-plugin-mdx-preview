import type { EstreeNode, MdastNode, MdxAttribute } from './vendor/mdx-engine.js'

const MAX_ESTREE_DEPTH = 128

const INLINE_HTML_CONTAINER_TAGS = new Set([
  'p',
  'span',
  'a',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'del',
  'ins',
  'small',
  'mark',
  'sub',
  'sup',
  'abbr',
  'cite',
  'q',
  'time',
  'code',
  'kbd',
  'dt',
  'dd',
  'td',
  'th',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'summary',
  'caption',
  'figcaption',
  'output'
])

function isEstreeNode(value: unknown): value is EstreeNode {
  return typeof value === 'object' && value !== null && typeof (value as EstreeNode).type === 'string'
}

function unwrapParens(node: EstreeNode): EstreeNode {
  let current = node
  while (current.type === 'ParenthesizedExpression' && isEstreeNode(current.expression)) {
    current = current.expression
  }
  return current
}

/**
 * Standard React/JSX whitespace normalization for JSXText children:
 * strips leading/trailing indentation around newlines while preserving single inline spaces.
 */
function cleanJsxText(raw: string): string {
  const lines = raw.split(/\r\n|\n|\r/)
  let lastNonEmptyLine = 0
  for (let i = 0; i < lines.length; i++) {
    if (/[^ \t]/.test(lines[i])) {
      lastNonEmptyLine = i
    }
  }
  let out = ''
  for (let i = 0; i < lines.length; i++) {
    const isFirstLine = i === 0
    const isLastLine = i === lines.length - 1
    const isLastNonEmptyLine = i === lastNonEmptyLine
    let trimmed = lines[i].replace(/\t/g, ' ')
    if (!isFirstLine) trimmed = trimmed.replace(/^ +/, '')
    if (!isLastLine) trimmed = trimmed.replace(/ +$/, '')
    if (trimmed) {
      if (!isLastNonEmptyLine) trimmed += ' '
      out += trimmed
    }
  }
  return out
}

function extractStaticTemplateString(node: EstreeNode): string | null {
  if (node.type !== 'TemplateLiteral') return null
  if (Array.isArray(node.expressions) && node.expressions.length > 0) return null
  if (!Array.isArray(node.quasis)) return null
  let out = ''
  for (const quasi of node.quasis) {
    if (!isEstreeNode(quasi) || quasi.type !== 'TemplateElement') return null
    const val = quasi.value as { cooked?: string | null; raw?: string } | undefined
    out += val?.cooked ?? val?.raw ?? ''
  }
  return out
}

function extractStaticNumericUnary(node: EstreeNode): number | null {
  if (node.type !== 'UnaryExpression') return null
  if (node.operator !== '-' && node.operator !== '+') return null
  if (!isEstreeNode(node.argument) || node.argument.type !== 'Literal') return null
  if (typeof node.argument.value !== 'number' || !Number.isFinite(node.argument.value)) return null
  return node.operator === '-' ? -node.argument.value : +node.argument.value
}

function resolveJsxName(nameNode: unknown): string | null {
  if (!isEstreeNode(nameNode)) return null
  if (nameNode.type === 'JSXIdentifier' && typeof nameNode.name === 'string') {
    return nameNode.name
  }
  if (nameNode.type === 'JSXNamespacedName') {
    const ns = resolveJsxName(nameNode.namespace)
    const local = resolveJsxName(nameNode.name)
    return ns && local ? `${ns}:${local}` : null
  }
  if (nameNode.type === 'JSXMemberExpression') {
    const obj = resolveJsxName(nameNode.object)
    const prop = resolveJsxName(nameNode.property)
    return obj && prop ? `${obj}.${prop}` : null
  }
  return null
}

function serializeFallbackExpression(node: EstreeNode): string {
  switch (node.type) {
    case 'Identifier':
      return typeof node.name === 'string' ? node.name : ''
    case 'Literal':
      return typeof node.raw === 'string' ? node.raw : JSON.stringify(node.value)
    case 'MemberExpression': {
      const obj = isEstreeNode(node.object) ? serializeFallbackExpression(node.object) : ''
      const prop = isEstreeNode(node.property) ? serializeFallbackExpression(node.property) : ''
      return node.computed ? `${obj}[${prop}]` : `${obj}.${prop}`
    }
    default:
      return node.type
  }
}

function sliceRawExpression(node: EstreeNode, source?: string): string {
  if (
    typeof source === 'string' &&
    typeof node.start === 'number' &&
    typeof node.end === 'number' &&
    node.start >= 0 &&
    node.end >= node.start &&
    node.end <= source.length
  ) {
    return source.slice(node.start, node.end).trim()
  }
  return serializeFallbackExpression(node)
}

function convertJsxAttributes(
  rawAttrs: unknown,
  source?: string
): MdxAttribute[] {
  if (!Array.isArray(rawAttrs)) return []
  const attrs: MdxAttribute[] = []
  for (const attr of rawAttrs) {
    if (!isEstreeNode(attr)) continue
    if (attr.type === 'JSXSpreadAttribute') {
      const raw = isEstreeNode(attr.argument)
        ? `...${sliceRawExpression(attr.argument, source)}`
        : '...'
      attrs.push({ type: 'mdxJsxExpressionAttribute', value: raw })
      continue
    }
    if (attr.type !== 'JSXAttribute') continue
    const name = resolveJsxName(attr.name)
    if (!name) continue

    if (attr.value === null || attr.value === undefined) {
      attrs.push({ type: 'mdxJsxAttribute', name, value: null })
      continue
    }
    if (!isEstreeNode(attr.value)) continue

    if (attr.value.type === 'Literal') {
      attrs.push({
        type: 'mdxJsxAttribute',
        name,
        value: typeof attr.value.value === 'string' ? attr.value.value : String(attr.value.value ?? '')
      })
      continue
    }

    if (attr.value.type === 'JSXExpressionContainer' && isEstreeNode(attr.value.expression)) {
      const expr = unwrapParens(attr.value.expression)
      if (expr.type === 'Literal') {
        if (typeof expr.value === 'string') {
          attrs.push({ type: 'mdxJsxAttribute', name, value: expr.value })
          continue
        }
        if (typeof expr.value === 'boolean' || typeof expr.value === 'number' || expr.value === null) {
          attrs.push({
            type: 'mdxJsxAttribute',
            name,
            value: { type: 'mdxJsxAttributeValueExpression', value: String(expr.value) }
          })
          continue
        }
      }
      const staticTpl = extractStaticTemplateString(expr)
      if (staticTpl !== null) {
        attrs.push({ type: 'mdxJsxAttribute', name, value: staticTpl })
        continue
      }
      const staticNum = extractStaticNumericUnary(expr)
      if (staticNum !== null) {
        attrs.push({
          type: 'mdxJsxAttribute',
          name,
          value: { type: 'mdxJsxAttributeValueExpression', value: String(staticNum) }
        })
        continue
      }
      attrs.push({
        type: 'mdxJsxAttribute',
        name,
        value: { type: 'mdxJsxAttributeValueExpression', value: sliceRawExpression(expr, source) }
      })
    }
  }
  return attrs
}

function convertJsxChildExpression(
  rawExpr: EstreeNode,
  isInlineContext: boolean,
  source: string | undefined,
  depth: number
): MdastNode[] {
  if (depth > MAX_ESTREE_DEPTH) {
    return [{ type: 'mdxTextExpression', value: sliceRawExpression(rawExpr, source) }]
  }
  const expr = unwrapParens(rawExpr)
  if (expr.type === 'JSXEmptyExpression') {
    return []
  }
  if (expr.type === 'Literal') {
    if (typeof expr.value === 'string') {
      return expr.value ? [{ type: 'text', value: expr.value }] : []
    }
    if (typeof expr.value === 'number' && Number.isFinite(expr.value)) {
      return [{ type: 'text', value: String(expr.value) }]
    }
    // React renders nothing for {true}, {false}, {null}
    if (typeof expr.value === 'boolean' || expr.value === null) {
      return []
    }
  }
  const staticTpl = extractStaticTemplateString(expr)
  if (staticTpl !== null) {
    return staticTpl ? [{ type: 'text', value: staticTpl }] : []
  }
  const staticNum = extractStaticNumericUnary(expr)
  if (staticNum !== null) {
    return [{ type: 'text', value: String(staticNum) }]
  }
  if (expr.type === 'JSXElement' || expr.type === 'JSXFragment') {
    const converted = convertJsxNode(expr, isInlineContext, source, depth + 1)
    return converted ? [converted] : []
  }
  // Dynamic inner expression: preserve as mdxTextExpression so frontmatter.* resolves
  // and truly dynamic JS falls back cleanly to an inline expression chip without breaking outer JSX.
  return [{ type: 'mdxTextExpression', value: sliceRawExpression(expr, source) }]
}

function convertJsxNode(
  node: EstreeNode,
  isInlineContext: boolean,
  source: string | undefined,
  depth: number
): MdastNode | null {
  if (depth > MAX_ESTREE_DEPTH) return null

  if (node.type === 'JSXFragment') {
    const children: MdastNode[] = []
    for (const child of Array.isArray(node.children) ? node.children : []) {
      children.push(...convertJsxChild(child, isInlineContext, source, depth + 1))
    }
    return {
      type: isInlineContext ? 'mdxJsxTextElement' : 'mdxJsxFlowElement',
      name: null,
      attributes: [],
      children
    }
  }

  if (node.type !== 'JSXElement' || !isEstreeNode(node.openingElement)) {
    return null
  }

  const name = resolveJsxName(node.openingElement.name)
  if (!name) return null

  const attributes = convertJsxAttributes(node.openingElement.attributes, source)
  const lower = name.toLowerCase()
  const childInlineContext = INLINE_HTML_CONTAINER_TAGS.has(lower)

  const children: MdastNode[] = []
  for (const child of Array.isArray(node.children) ? node.children : []) {
    children.push(...convertJsxChild(child, childInlineContext, source, depth + 1))
  }

  return {
    type: isInlineContext ? 'mdxJsxTextElement' : 'mdxJsxFlowElement',
    name,
    attributes,
    children
  }
}

function convertJsxChild(
  child: unknown,
  isInlineContext: boolean,
  source: string | undefined,
  depth: number
): MdastNode[] {
  if (!isEstreeNode(child)) return []
  if (child.type === 'JSXText') {
    const cleaned = cleanJsxText(typeof child.value === 'string' ? child.value : '')
    return cleaned ? [{ type: 'text', value: cleaned }] : []
  }
  if (child.type === 'JSXElement' || child.type === 'JSXFragment') {
    const converted = convertJsxNode(child, isInlineContext, source, depth + 1)
    return converted ? [converted] : []
  }
  if (child.type === 'JSXExpressionContainer' && isEstreeNode(child.expression)) {
    return convertJsxChildExpression(child.expression, isInlineContext, source, depth + 1)
  }
  return []
}

/**
 * Safely converts purely static ESTree JSX / literal expressions embedded inside
 * `mdxFlowExpression` or `mdxTextExpression` nodes into standard MDAST nodes without eval.
 * Returns `null` when the expression is a comment, dynamic JS, or unsupported construct so
 * the caller keeps the original expression node for frontmatter resolution or fallback display.
 */
export function convertStaticEstreeExpression(
  node: MdastNode,
  source?: string
): MdastNode[] | null {
  if (node.type !== 'mdxFlowExpression' && node.type !== 'mdxTextExpression') {
    return null
  }
  const estree = node.data?.estree
  if (!estree || !Array.isArray(estree.body) || estree.body.length !== 1) {
    return null
  }
  const stmt = estree.body[0]
  if (!isEstreeNode(stmt) || stmt.type !== 'ExpressionStatement' || !isEstreeNode(stmt.expression)) {
    return null
  }

  const isFlow = node.type === 'mdxFlowExpression'
  const expr = unwrapParens(stmt.expression)

  if (expr.type === 'JSXElement' || expr.type === 'JSXFragment') {
    const converted = convertJsxNode(expr, !isFlow, source, 0)
    return converted ? [converted] : null
  }

  // Static string literal, expressionless template literal, or numeric literal
  let staticText: string | null = null
  if (expr.type === 'Literal') {
    if (typeof expr.value === 'string') {
      staticText = expr.value
    } else if (typeof expr.value === 'number' && Number.isFinite(expr.value)) {
      staticText = String(expr.value)
    } else if (typeof expr.value === 'boolean' || expr.value === null) {
      return []
    }
  } else {
    const tpl = extractStaticTemplateString(expr)
    if (tpl !== null) {
      staticText = tpl
    } else {
      const num = extractStaticNumericUnary(expr)
      if (num !== null) {
        staticText = String(num)
      }
    }
  }

  if (staticText !== null) {
    if (!staticText) return []
    const textNode: MdastNode = { type: 'text', value: staticText }
    return isFlow ? [{ type: 'paragraph', children: [textNode] }] : [textNode]
  }

  return null
}

/**
 * Recursively expands static ESTree JSX expressions across an MDAST node list so both
 * TOC/metadata extraction and HTML rendering see a unified AST.
 */
export function expandStaticEstreeNodes(nodes: MdastNode[], source?: string): MdastNode[] {
  const out: MdastNode[] = []
  for (const node of nodes) {
    if (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') {
      const converted = convertStaticEstreeExpression(node, source)
      if (converted !== null) {
        out.push(...converted)
        continue
      }
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      const expandedChildren = expandStaticEstreeNodes(node.children, source)
      out.push({ ...node, children: expandedChildren })
    } else {
      out.push(node)
    }
  }
  return out
}
