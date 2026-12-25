export interface AstPoint {
  line?: number
  column?: number
  offset?: number
}

export interface AstPosition {
  start?: AstPoint
  end?: AstPoint
}

export interface MdxJsxAttributeValueExpression {
  type: 'mdxJsxAttributeValueExpression'
  value: string
}

export interface MdxJsxAttribute {
  type: 'mdxJsxAttribute'
  name: string
  value: string | MdxJsxAttributeValueExpression | null
}

export interface MdxJsxExpressionAttribute {
  type: 'mdxJsxExpressionAttribute'
  value: string
}

export type MdxAttribute = MdxJsxAttribute | MdxJsxExpressionAttribute

export interface EstreeNode {
  type: string
  start?: number
  end?: number
  [key: string]: unknown
}

export interface MdastNode {
  type: string
  value?: string
  depth?: number
  ordered?: boolean | null
  start?: number | null
  spread?: boolean | null
  checked?: boolean | null
  lang?: string | null
  meta?: string | null
  url?: string
  title?: string | null
  alt?: string | null
  identifier?: string
  label?: string
  referenceType?: string
  align?: (('left' | 'right' | 'center' | null)[] | null)
  name?: string | null
  attributes?: MdxAttribute[]
  children?: MdastNode[]
  position?: AstPosition
  data?: {
    estree?: {
      type?: string
      start?: number
      end?: number
      body?: EstreeNode[]
    }
  }
}

export interface MdastRoot extends MdastNode {
  type: 'root'
  children: MdastNode[]
}

export interface HastNode {
  type: 'text' | 'element' | string
  value?: string
  tagName?: string
  properties?: {
    className?: string[]
  }
  children?: HastNode[]
}

export function parseMdxAst(source: string): MdastRoot
export function parseMarkdownAst(source: string): MdastRoot
export function parseYaml(source: string): unknown
export function highlightCode(code: string, language?: string | null): HastNode[] | null
export function listHighlightLanguages(): string[]
