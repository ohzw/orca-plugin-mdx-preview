import { assert, describe, test } from 'orca/testing'
import { parseMdxDocument } from './parser'
import { classifyImageUrl, classifyUrl, renderMdx, resolveFrontmatterExpression } from './renderer'

describe('frontmatter & ESM extraction', () => {
  test('parses YAML frontmatter into a metadata card', () => {
    const source = [
      '---',
      'title: Hello MDX',
      'description: Compact summary',
      'date: 2026-12-22',
      'tags: [orca, mdx]',
      'customKey: 42',
      '---',
      '',
      '# Body Heading'
    ].join('\n')

    const { html, doc } = renderMdx(source)
    assert.equal(doc.mode, 'mdx')
    assert.equal(doc.frontmatter?.data?.title, 'Hello MDX')
    assert.match(html, /class="mdx-frontmatter"/)
    assert.match(html, /data-fm-toggle="true"/)
    assert.match(html, /class="mdx-fm-bar-badge">5</)
    assert.match(html, /class="mdx-fm-bar-preview">Hello MDX</)
    assert.match(html, /class="mdx-fm-card-body"/)
    assert.match(html, /Hello MDX/)
    assert.match(html, /Compact summary/)
    assert.match(html, /#orca/)
    assert.match(html, /#mdx/)
    assert.match(html, /customKey/)
    assert.match(html, />42</)
  })

  test('collects import/export statements into a collapsible bar', () => {
    const source = [
      "import { Foo } from './Foo'",
      'export const version = "1.0"',
      '',
      'Hello world.'
    ].join('\n')

    const { html, doc } = renderMdx(source)
    const totalStatements = doc.esm.reduce((sum, item) => sum + item.statementCount, 0)
    assert.equal(totalStatements, 2)
    assert.match(html, /class="mdx-esm-bar"/)
    assert.match(html, /Imports \/ Exports/)
    assert.match(html, /class="mdx-esm-badge">2</)
    assert.match(html, /Hello world\./)
  })
})

describe('GFM Markdown & code blocks', () => {
  test('renders headings with anchor IDs, tables, task lists, footnotes, and highlighted code', () => {
    const source = [
      '# Main Title',
      '',
      '- [x] Done item',
      '- [ ] Todo item',
      '',
      '| Name | Score |',
      '| :--- | ---: |',
      '| ~~Old~~ New | 100 |',
      '',
      'Footnoted text[^alpha].',
      '',
      '```ts title="demo.ts"',
      'const count: number = 42',
      '```',
      '',
      '[^alpha]: Footnote explanation.'
    ].join('\n')

    const { html, doc } = renderMdx(source)
    assert.equal(doc.headings.length, 1)
    assert.equal(doc.headings[0].id, 'main-title')
    assert.match(html, /id="main-title"/)
    assert.match(html, /mdx-task-item is-checked/)
    assert.match(html, /<del>Old<\/del>/)
    assert.match(html, /data-align="right"/)
    assert.match(html, /class="mdx-code-title">demo\.ts</)
    assert.match(html, /hljs-keyword/)
    assert.match(html, /data-copy-code="true"/)
    assert.match(html, /class="mdx-footnotes"/)
    assert.match(html, /Footnote explanation\./)
  })

  test('wraps GFM and HTML tables in keyboard-scrollable region wrappers inside nested containers', () => {
    const source = [
      '<CustomPanel>',
      '',
      '| Col A | Col B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '</CustomPanel>',
      '',
      '<Details title="Nested">',
      '',
      '| Key | Value |',
      '| --- | --- |',
      '| X | Y |',
      '',
      '</Details>',
      '',
      '<table><thead><tr><th>Raw</th></tr></thead><tbody><tr><td>Cell</td></tr></tbody></table>'
    ].join('\n')

    const { html } = renderMdx(source)
    const wrapMatches = html.match(/<div class="mdx-table-wrap" tabindex="0" role="region" aria-label="Scrollable table">/g)
    assert.equal(wrapMatches?.length, 3)
  })
})

describe('built-in MDX components & unknown JSX fallback', () => {
  test('renders Callout, Warning, Tabs, Steps, Cards, Details, Badge, and Kbd', () => {
    const source = [
      '<Callout type="tip" title="Pro Tip">Use **AST** parsing.</Callout>',
      '',
      '<Warning>Be careful.</Warning>',
      '',
      '<Tabs items={["npm", "pnpm"]}>',
      '  <Tab>Run `npm i`</Tab>',
      '  <Tab>Run `pnpm i`</Tab>',
      '</Tabs>',
      '',
      '<Steps>',
      '  <Step title="First">Step one</Step>',
      '  <Step title="Second">Step two</Step>',
      '</Steps>',
      '',
      '<Cards cols={2}>',
      '  <Card title="Docs" href="https://example.com">Read more</Card>',
      '</Cards>',
      '',
      '<Details title="More">Hidden **content**</Details>',
      '',
      'Press <Kbd>Esc</Kbd> for <Badge variant="info">Beta</Badge>.'
    ].join('\n')

    const { html } = renderMdx(source)
    assert.match(html, /mdx-callout-tip/)
    assert.match(html, /Pro Tip/)
    assert.match(html, /<strong>AST<\/strong>/)
    assert.match(html, /mdx-callout-warning/)
    assert.match(html, /data-mdx-tabs=/)
    assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>npm</)
    assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>pnpm</)
    assert.match(html, /class="mdx-steps"/)
    assert.match(html, /class="mdx-step-marker"[^>]*>1</)
    assert.match(html, /class="mdx-step-marker"[^>]*>2</)
    assert.match(html, /--mdx-card-cols:2/)
    assert.match(html, /data-external-url="https:\/\/example\.com"/)
    assert.match(html, /class="mdx-accordion"/)
    assert.match(html, /<kbd class="mdx-kbd">Esc<\/kbd>/)
    assert.match(html, /class="mdx-badge mdx-badge-info">Beta</)
  })

  test('renders unknown custom JSX components with hints, props, and recursive Markdown children', () => {
    const source = [
      '<DiagramWidget />',
      '',
      '<CustomChart metric="dau" range={{ days: 7 }} live>',
      '  Tracks **active users** via {metrics.dau}.',
      '</CustomChart>',
      '',
      'Inline <StatusDot /> and <PillTag tone="blue">wrapped</PillTag>.'
    ].join('\n')

    const { html } = renderMdx(source)
    assert.match(html, /class="mdx-custom-component is-self-closing"[^>]*data-component-name="DiagramWidget"/)
    assert.match(html, /External component · not executed in AST preview/)
    assert.match(html, /class="mdx-custom-component has-children"[^>]*data-component-name="CustomChart"/)
    assert.match(html, /External component · AST preview/)
    assert.match(html, /class="mdx-inline-component is-self-closing"[^>]*data-component-name="StatusDot"/)
    assert.match(html, /class="mdx-inline-component has-children"[^>]*data-component-name="PillTag"/)
    assert.match(html, /&lt;CustomChart&gt;/)
    assert.match(html, /metric/)
    assert.match(html, />"dau"</)
    assert.match(html, /range/)
    assert.match(html, /<strong>active users<\/strong>/)
    assert.match(html, /class="mdx-expr-chip"[^>]*>\{metrics\.dau\}</)
  })

  test('resolves static frontmatter.* paths safely and blocks prototype pollution', () => {
    const source = [
      '---',
      'id: "doc-01"',
      'title: Architecture Guide',
      'tags: [docs, ast]',
      'meta:',
      '  owner: Docs',
      '---',
      '',
      '<DocSection id={frontmatter.id} title={frontmatter.title}>',
      '  Document **{frontmatter.title}** owned by {frontmatter.meta.owner} ({frontmatter.tags}).',
      '',
      '  Unsafe or missing: {frontmatter.__proto__} {frontmatter.constructor} {frontmatter.prototype} {frontmatter.toString} {frontmatter.missing} {frontmatter.id + 1}',
      '</DocSection>',
      '',
      '<Callout title={frontmatter.title}>Resolved built-in title</Callout>'
    ].join('\n')

    const { html, doc } = renderMdx(source)
    // Prop resolution on unknown and built-in components
    assert.match(html, /data-resolved-from="frontmatter\.id"/)
    assert.match(html, /title="Resolved from \{frontmatter\.id\}"/)
    assert.match(html, />"doc-01"</)
    assert.match(html, />"Architecture Guide"</)
    assert.match(html, /class="mdx-callout-title">Architecture Guide</)
    // Body expression resolution
    assert.match(html, /data-frontmatter-expr="frontmatter\.title"[^>]*>Architecture Guide</)
    assert.match(html, /data-frontmatter-expr="frontmatter\.meta\.owner"[^>]*>Docs</)
    assert.match(html, /data-frontmatter-expr="frontmatter\.tags"[^>]*>docs, ast</)
    // Prototype-pollution & complex expressions remain unevaluated chips
    assert.equal(resolveFrontmatterExpression('frontmatter.__proto__', doc.frontmatter), null)
    assert.equal(resolveFrontmatterExpression('frontmatter.constructor', doc.frontmatter), null)
    assert.equal(resolveFrontmatterExpression('frontmatter.prototype', doc.frontmatter), null)
    assert.equal(resolveFrontmatterExpression('frontmatter.toString', doc.frontmatter), null)
    assert.equal(resolveFrontmatterExpression('frontmatter.meta.constructor', doc.frontmatter), null)
    assert.equal(resolveFrontmatterExpression('frontmatter.id + 1', doc.frontmatter), null)
    assert.match(html, /class="mdx-expr-chip"[^>]*>\{frontmatter\.__proto__\}</)
    assert.match(html, /class="mdx-expr-chip"[^>]*>\{frontmatter\.constructor\}</)
    assert.match(html, /class="mdx-expr-chip"[^>]*>\{frontmatter\.id \+ 1\}</)
  })

  test('renders safe inline SVG while blocking dangerous SVG tags, events, and URLs', () => {
    const source = [
      '<svg viewBox="0 0 200 80" width={200} height={80} onload="alert(1)" style="background:red">',
      '  <defs>',
      '    <linearGradient id="g1"><stop offset="0%" stopColor="#60a5fa" /></linearGradient>',
      '  </defs>',
      '  <rect x={4} y={4} width={192} height={72} rx={8} fill="url(#g1)" stroke="currentColor" strokeWidth={2} onclick="alert(2)" />',
      '  <text x="100" y="44" textAnchor="middle" fill="currentColor">Safe SVG</text>',
      '  <use href="#g1" />',
      '  <use href="javascript:alert(3)" />',
      '  <use xlink:href="https://evil.example/x.svg#p" />',
      '  <rect x="0" y="0" width="10" height="10" fill="url(https://evil.example/a)" />',
      '  <script>alert(4)</script>',
      '  <foreignObject><div>XSS</div></foreignObject>',
      '  <animate attributeName="x" from="0" to="10" />',
      '  <image href="https://evil.example/track.png" />',
      '</svg>'
    ].join('\n')

    const { html } = renderMdx(source)
    assert.match(html, /class="mdx-svg-wrap"/)
    assert.match(html, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 200 80" width="200" height="80">/)
    assert.match(html, /<linearGradient id="g1"><stop offset="0%" stop-color="#60a5fa"><\/stop><\/linearGradient>/)
    assert.match(html, /<rect x="4" y="4" width="192" height="72" rx="8" fill="url\(#g1\)" stroke="currentColor" stroke-width="2">/)
    assert.match(html, /<text x="100" y="44" text-anchor="middle" fill="currentColor">Safe SVG<\/text>/)
    assert.match(html, /<use href="#g1"><\/use>/)
    assert.doesNotMatch(html, /onload=/i)
    assert.doesNotMatch(html, /onclick=/i)
    assert.doesNotMatch(html, /style=/i)
    assert.doesNotMatch(html, /<script/i)
    assert.doesNotMatch(html, /foreignObject/i)
    assert.doesNotMatch(html, /<animate/i)
    assert.doesNotMatch(html, /<image/i)
    assert.doesNotMatch(html, /javascript:/i)
    assert.doesNotMatch(html, /evil\.example/i)
  })

  test('suppresses pure JSX comments while rendering expressions safely', () => {
    const { html } = renderMdx('{/* hidden comment */}\n\nValue is {user.name}.')
    assert.doesNotMatch(html, /hidden comment/)
    assert.match(html, /\{user\.name\}/)
  })
})

describe('XSS sanitization, URL classification, and image placeholders', () => {
  test('strips dangerous tags, event attributes, and javascript: URLs', () => {
    const source = [
      '<script>alert("xss")</script>',
      '',
      '<iframe src="https://evil.example"></iframe>',
      '',
      '<div onclick="alert(1)" onerror="alert(2)" title="Safe Title">Clean text</div>',
      '',
      '[Bad Link](javascript:alert(1))',
      '',
      '<a href="JaVaScRiPt:alert(1)">Bad JSX Link</a>',
      '',
      '<a href="https://orca.stably.ai">Good Link</a>'
    ].join('\n')

    const { html } = renderMdx(source)
    assert.doesNotMatch(html, /<script/i)
    assert.doesNotMatch(html, /<iframe/i)
    assert.doesNotMatch(html, /onclick=/i)
    assert.doesNotMatch(html, /onerror=/i)
    assert.doesNotMatch(html, /javascript:/i)
    assert.match(html, /title="Safe Title"/)
    assert.match(html, /Clean text/)
    assert.match(html, /data-blocked-url="true"/)
    assert.match(html, /data-external-url="https:\/\/orca\.stably\.ai"/)
  })

  test('classifies URLs and images accurately and renders data images and pending placeholders', () => {
    assert.equal(classifyUrl('https://example.com').kind, 'external')
    assert.equal(classifyUrl('#intro').kind, 'anchor')
    assert.equal(classifyUrl('./guide.md').kind, 'relative')
    assert.equal(classifyUrl('java\tscript:alert(1)').kind, 'unsafe')
    assert.equal(classifyUrl('vbscript:msgbox(1)').kind, 'unsafe')

    assert.equal(classifyImageUrl('./hero.png').kind, 'relative')
    assert.equal(classifyImageUrl('..\\img.png').kind, 'relative')
    assert.equal(classifyImageUrl('C:\\Users\\alice\\Documents\\図解\\a.svg').kind, 'relative')
    assert.equal(classifyImageUrl('file:///Users/demo/hero.png').kind, 'relative')
    assert.equal(classifyImageUrl('file://evil.example/hero.png').kind, 'unsafe')
    assert.equal(classifyImageUrl('https://cdn.example.com/a.png').kind, 'external')
    assert.equal(classifyImageUrl('data:image/svg+xml;base64,PHN2Zz4=').kind, 'data-image')
    assert.equal(
      classifyImageUrl('data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E').kind,
      'data-image'
    )
    assert.equal(classifyImageUrl('data:image/png;base64,iVBORw0KGgo=').kind, 'data-image')
    assert.equal(classifyImageUrl('data:text/html;base64,PHNjcmlwdD4=').kind, 'unsafe')
    assert.equal(classifyImageUrl('javascript:alert(1)').kind, 'unsafe')

    const { html } = renderMdx(
      [
        '![Architecture](./diagram.png)',
        '',
        '![Inline PNG](data:image/png;base64,iVBORw0KGgo=)',
        '',
        '![Inline SVG](data:image/svg+xml;base64,PHN2Zz4=)'
      ].join('\n')
    )
    assert.match(html, /data-image-kind="relative"/)
    assert.match(html, /data-mdx-image="pending"/)
    assert.match(html, /data-image-src="\.\/diagram\.png"/)
    assert.match(html, /\.\/diagram\.png/)
    assert.match(html, /<img class="mdx-image" src="data:image\/png;base64,iVBORw0KGgo="/)
    assert.match(html, /<img class="mdx-image" src="data:image\/svg\+xml;base64,PHN2Zz4="/)
  })
})

describe('graceful syntax error fallback', () => {
  test('falls back to GFM Markdown and shows line/column banner on unclosed JSX', () => {
    const malformed = [
      '# Recovery Heading',
      '',
      '<Callout type="warning">',
      '  Missing closing tag!',
      '',
      'Still renders **bold markdown**.',
      '',
      '<script>alert(1)</script>'
    ].join('\n')

    const doc = parseMdxDocument(malformed)
    assert.equal(doc.mode, 'markdown-fallback')
    assert.ok(doc.parseError)
    assert.ok(typeof doc.parseError?.line === 'number')

    const { html } = renderMdx(malformed)
    assert.match(html, /class="mdx-error-banner"/)
    assert.match(html, /MDX parse error — showing Markdown fallback/)
    assert.match(html, /Line \d+/)
    assert.match(html, /Recovery Heading/)
    assert.match(html, /<strong>bold markdown<\/strong>/)
    assert.doesNotMatch(html, /<script/i)
  })
})
