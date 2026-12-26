import { assert, describe, test } from 'orca/testing'
import { parseMdxDocument } from './parser'
import { parseMdxAst } from './vendor/mdx-engine.js'

const rows = (count: number, row: (index: number) => string): string =>
  Array.from({ length: count }, (_, index) => row(index)).join('')

/** How often each character of the source is read, on average. */
function readsPerCharacter(source: string): number {
  const charCodeAt = String.prototype.charCodeAt
  let reads = 0
  String.prototype.charCodeAt = function (index) {
    reads++
    return charCodeAt.call(this, index)
  }
  try {
    parseMdxDocument(source)
  } finally {
    String.prototype.charCodeAt = charCodeAt
  }
  return reads / source.length
}

describe('large expressions', () => {
  const jsx = rows(300, (i) => `  <p className={"c${i}"}>Item {${i}} text</p>\n`)
  const data = rows(300, (i) => `  { id: ${i}, name: "ordinary name" },\n`)
  const sources: Record<string, string> = {
    'flow expression': `{(<section>\n${jsx}</section>)}\n`,
    'text expression': `Text {[${data.replace(/\n/g, '')}]} end\n`,
    attribute: `<Chart data={[\n${data}]} />\n`,
    'spread attribute': `<Chart {...{ data: [\n${data}] }} />\n`,
    'ESM with blank lines': `export const data = [\n${data.replace(/\n/g, '\n\n')}]\n`,
    'block quote': `> {[\n${data.replace(/^/gm, '> ')}]}\n`,
    'unclosed expression': `{(<section>\n${jsx}`,
    'syntax error': `{[\n${data}  { id: 1 name },\n${data}]}\n`
  }
  for (const [name, source] of Object.entries(sources)) {
    test(`${name}: reads the source a fixed number of times, not once per brace or blank line`, () => {
      const reads = readsPerCharacter(source)
      assert.ok(reads < 30, `${reads.toFixed(1)} reads per character`)
    })
  }

  // Long enough for the parser to look ahead, with braces that do not close anything.
  const tricky = rows(
    40,
    (i) => `  { a: "}", b: '\\'}', c: /[}]}/, d: \`} \${{ e: "}" }.e} {\` }, // it's } ${i}\n  /* } */\n`
  )

  test('ends an expression at its own brace, not at one in a string, regex, template or comment', () => {
    for (const [prefix, linePrefix] of [['', ''], ['> ', '> '], ['- ', '  ']]) {
      const lines = `{[\n${tricky}]}\n\nAfter {1}.\n`.split('\n')
      const source = lines.map((line, i) => (i ? linePrefix : prefix) + line).join('\n')
      let nodes = parseMdxAst(source).children
      while (nodes[0].type !== 'mdxFlowExpression') nodes = nodes[0].children ?? []
      assert.equal(nodes.length, 2)
      assert.equal(nodes[0].position?.end?.line, 82)
      assert.equal(nodes[0].data?.estree?.body?.length, 1)
      assert.equal(nodes[1].type, 'paragraph')
    }
  })

  test('ends attributes and ESM at the same place', () => {
    const attributes = parseMdxAst(`<A b={[\n${tricky}]} {...{ c: [\n${tricky}] }} d />\n`).children
    assert.deepEqual(attributes.map((node) => node.type), ['mdxJsxFlowElement'])
    assert.equal(attributes[0].attributes?.length, 3)
    const esm = parseMdxAst(`export const a = [\n${tricky.replace(/\n/g, '\n\n')}]\n\n# After\n`).children
    assert.deepEqual(esm.map((node) => node.type), ['mdxjsEsm', 'heading'])
  })

  test('reports an unclosed expression where acorn cannot go on', () => {
    const { parseError } = parseMdxDocument(`{[\n${tricky}\nText with {braces} here.\n`)
    assert.deepEqual(parseError, {
      message: 'Could not parse expression with acorn',
      line: 83,
      column: 6
    })
  })

  test('reports a syntax error in the middle at its own place', () => {
    const { parseError } = parseMdxDocument(`{[\n${tricky}  { id: 1 name },\n${tricky}]}\n`)
    assert.deepEqual(parseError, {
      message: 'Could not parse expression with acorn',
      line: 82,
      column: 11
    })
  })
})
