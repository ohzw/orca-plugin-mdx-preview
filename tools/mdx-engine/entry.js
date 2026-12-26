import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdx from 'remark-mdx'
import { Parser } from 'acorn'
import acornJsx from 'acorn-jsx'
import { parse } from 'yaml'
import { common, createLowlight } from 'lowlight'

// The parser that remark-mdx uses by default, with the document in `source` for
// the patched `micromark-util-events-to-acorn` to look ahead in.
const acorn = Parser.extend(acornJsx())

const mdx = unified()
  .use(remarkParse)
  .use(remarkFrontmatter, ['yaml'])
  .use(remarkGfm)
  .use(remarkMdx, { acorn })
const markdown = unified().use(remarkParse).use(remarkFrontmatter, ['yaml']).use(remarkGfm)
const lowlight = createLowlight(common)

const LANGUAGE_ALIASES = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'typescript',
  md: 'markdown',
  mdx: 'markdown',
  yml: 'yaml',
  sh: 'bash',
  zsh: 'bash',
  shell: 'bash',
  html: 'xml',
  svg: 'xml',
  py: 'python',
  rs: 'rust',
  rb: 'ruby',
  cs: 'csharp',
  toml: 'ini',
  txt: 'plaintext',
  text: 'plaintext'
}

export function parseMdxAst(source) {
  // micromark drops a byte order mark, and does not count it in offsets.
  acorn.source = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source
  try {
    return mdx.parse(source)
  } finally {
    acorn.source = undefined
  }
}

export function parseMarkdownAst(source) {
  return markdown.parse(source)
}

export function parseYaml(source) {
  return parse(source)
}

export function highlightCode(code, language) {
  if (!language) return null
  const requested = String(language).trim().toLowerCase()
  const name = LANGUAGE_ALIASES[requested] || requested
  if (!lowlight.registered(name)) return null
  try {
    return lowlight.highlight(name, code).children || []
  } catch {
    return null
  }
}

export function listHighlightLanguages() {
  return lowlight.listLanguages()
}
