// Run by verify.sh: compares the engine with and without the patches.
import { readdirSync, readFileSync } from 'node:fs'
import { parseMdxAst as unpatched } from './unpatched.mjs'
import { parseMdxAst as patched } from './patched.mjs'
import { parseMdxAst as eager } from './eager.mjs'

const [root, seed, seconds] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])]
const generator = (state) => () => {
  state = (state + 0x6d2b79f5) | 0
  let t = Math.imul(state ^ (state >>> 15), 1 | state)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const random = generator(seed)
const chance = (p) => random() < p
const int = (n) => Math.floor(random() * n)
const [pick, call] = [(list) => list[int(list.length)], (list) => pick(list)()]
const many = (n, f) => Array.from({ length: int(n) }, f).join('')

/** First difference between two results, in keys, their order, and values. */
function difference(a, b, path = '') {
  if (Object.is(a, b)) return
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || a instanceof RegExp) {
    return String(a) === String(b) && typeof a === typeof b ? undefined : `${path}: ${a} != ${b}`
  }
  if (a.message !== b.message) return `${path}: ${a.message} != ${b.message}`
  const keys = Object.keys(a)
  if (keys.join() !== Object.keys(b).join()) return `${path}: ${keys} != ${Object.keys(b)}`
  for (const key of keys) {
    const found = key === 'stack' ? undefined : difference(a[key], b[key], `${path}.${key}`)
    if (found) return found
  }
  if (a instanceof Error) return difference(a.cause, b.cause, `${path}.cause`)
}

function run(parse, source) {
  try {
    return { tree: parse(source) }
  } catch (error) {
    return { error }
  }
}

globalThis.skips = 0
let compared = 0
let failed = 0
function mismatch(source, windows) {
  const size = generator(windows)
  globalThis.nextWindow = () => 1 + Math.floor(size() * (size() < 0.5 ? 60 : 4000))
  const expected = run(unpatched, source)
  if (expected.error) failed++
  for (const [name, parse] of Object.entries({ patched, eager })) {
    const found = difference(expected, run(parse, source))
    if (found) return `${name} ${found}`
  }
}

function check(source) {
  const windows = int(2 ** 31)
  compared++
  if (!mismatch(source, windows)) return
  // Remove parts for as long as it still fails.
  for (let before = Infinity; source.length < before; ) {
    before = source.length
    for (let size = before; size >= 1; size = Math.floor(size / 2)) {
      for (let at = 0; at < source.length; ) {
        const shorter = source.slice(0, at) + source.slice(at + size)
        if (mismatch(shorter, windows)) source = shorter
        else at += size
      }
    }
  }
  console.error(`Mismatch, seed ${seed}, document ${compared}: ${mismatch(source, windows)}`)
  console.error(`Smallest input: ${JSON.stringify(source)}`)
  process.exit(1)
}

// JavaScript with braces in every place where they do not count, and errors.
const strings = ['"}"', "'{'", '"it\'s }"', "'\\'}'", '"\\u{41}"', '"a\\\n}"', '"*/"', "'/*'", '"é`}"']
const regexes = ['/}/', '/[}/]/g', '/\\u{61}/u', '/{1,2}/', '/a{2}}/', '/\\}/']
const comments = ['/* } */', '/* { \n } */', '// }\n', "// it's {\n", '/**/', '/* // */', '// /* }\n',
  '// /*\n"*/"\n', '//* }\n', '/* \n\n } */', '//\n', '<!-- } -->', '/*/ } */', '// \u2028 }\n']
const words = ['a', 'b', 'props.x', 'é', '\\u{61}', '𝒳', 'null', '1', '1.5e3', '10n', 'let', 'async',
  'await', 'using', 'yield', 'of', 'in', 'typeof', 'new', 'class', 'function', 'import', '']
const operators = [' + ', ' / ', '/', ' in ', '\n++', '?.', ' ', ' ? {} : ', ' = ', ' < ', ' => ', ', ', '\n']
const texts = ["it's ", 'text', '\n', '\n\n  ', '&amp;', '&', '"', '`', '//', '/* } */', ' é ', '}', '>']
const lineEnds = ['\n', '\n', '\n\n', '\n  ', '\n\t', '\n   \n', '\n    ', '\r\n', '\r', '\n\n\n']
const space = () => (chance(0.6) ? '' : chance(0.25) ? pick(comments) : chance(0.4) ? ' ' : pick(lineEnds))
const atom = () => call([() => pick(strings), () => pick(words), () => pick(words), () => pick(regexes)])
const template = (d) =>
  `\`${many(4, () => call([() => 'text } ', () => '{', () => `\${${js(d)}}`, () => '\n\n', () => '\\`', () => '\\u{']))}\``
const object = (d) =>
  `{${many(4, () => space() + call([() => `k: ${js(d)}`, () => `...${js(d)}`, () => 'a', () => 'a = 1',
    () => `m() {${statements(d)}}`, () => `[${js(d)}]: 1`]) + space() + ',')}${space()}}`
const statements = (d) =>
  many(3, () => call([() => `let x = ${js(d)}`, () => `if (a) {${statements(d - 1)}}`, () => `return ${js(d)}`,
    () => js(d), () => pick(comments), () => pick(words), () => '{}\n/}/']) + pick([';', '\n', '\n\n', ';\n\n']))
const attribute = (d) =>
  call([() => ' k="}"', () => " k='{\n'", () => ` k={${js(d)}}`, () => ` {...${js(d)}}`, () => ' k'])
function element(d) {
  const name = pick(['a', 'b.c', 'p', 'x:y', 'A-b'])
  if (d <= 0) return `<${name}/>`
  const children = many(4, () =>
    call([() => pick(chance(0.95) ? texts.slice(0, -2) : texts), () => element(d - 1), () => `{${js(d - 1)}}`]))
  return `<${name}${many(3, () => attribute(d - 1))}>${children}</${chance(0.97) ? name : 'z'}>`
}
function js(d) {
  if (d <= 0) return atom()
  const e = d - 1
  return space() + call([atom, () => object(e), () => object(e), () => template(e), () => element(d),
    () => element(d), () => `[${many(4, () => `${js(e)},${space()}`)}]`, () => `(${js(e)})`,
    () => js(e) + pick(operators) + js(e), () => `() => {${statements(e)}}`,
    () => `class { x = ${js(e)}; m() {} }`]) + space()
}
const code = () => js(1 + int(4))

const blocks = [() => `{${code()}}\n`, () => `{${code()}}\n`, () => `Text {${code()}} *b* {${code()}}\n`,
  () => `<A${attribute(3)}${attribute(3)} />\n`, () => `<A {${code()}}>x</A>\n`,
  () => `export const a${int(99)} = ${code()}\n\n`, () => `export const a${int(99)} = ${code()}\n\n`,
  () => `export function f${int(99)}() {${statements(4)}}\n`, () => "import a, {b} from 'c'\n", () => 'export {c}\n',
  () => `| a | {${code()}} |\n|---|---|\n| {${code()}} | b |\n`, () => `# H {${code()}}\n`,
  () => `<b>\n\n{${code()}}\n\n</b>\n`, () => '```js\n{}\n```\n', () => `[a {${code()}}](b)\n`]
function contain(source) {
  const first = pick(['> ', '- ', '1. ', '>', '- > ', '> - ', '> > ', '\t', '[^1]: ', '[^1]: > ', '>\t'])
  const next = first.replace('[^1]: ', '    ').replace(/[-1.]/g, ' ')
  return source.replace(/^/gm, (_, at) => (at === 0 ? first : chance(0.02) ? '' : next))
}
function mutate(source) {
  const at = int(source.length + 1)
  const insert = pick([...'{}`"\'/<>()[],;\\ \t\0\n', '/*', '*/', '//', '\n\n', '${', '\u2029', '\ufeff', ''])
  return source.slice(0, at) + insert + source.slice(at + (insert ? 0 : int(8)))
}
/** Long enough for the regular budget. */
function large() {
  const rows = pick(['{a: "}", b: {c: 1}},\n', '<p k={"}"}>it&apos;s {1} text</p>,\n', '`${{}} }`,\n\n',
    "'\\'}', /[}]/, /* } */\n", '{\n\n a() { return {} } },\n']).repeat(40 + int(60))
  return call([() => `{[${rows}${code()},${rows}]}\n`, () => `<A b={[${rows}${code()}]} {...[${rows}]} />\n`,
    () => `export const a = [${rows}${code()},\n${rows}]\n`, () => `T {[${rows}${code()}]} u\n`])
}
function documentOf() {
  let source = many(4, () => {
    const block = chance(0.01) ? large() : call(blocks)
    return (chance(0.3) ? contain(chance(0.3) ? contain(block) : block) : block) + (chance(0.6) ? '\n' : '')
  })
  if (chance(0.25)) source = mutate(chance(0.5) ? mutate(source) : source)
  if (chance(0.15)) source = source.slice(0, int(source.length))
  if (chance(0.12)) source = source.replace(/\r?\n/g, '\r\n')
  return chance(0.03) ? `\ufeff${source}` : source
}

const files = readdirSync(`${root}/fixtures`).filter((name) => /\.mdx?$/.test(name)).map((name) => `fixtures/${name}`)
for (const name of [...files, 'README.md']) {
  const source = readFileSync(`${root}/${name}`, 'utf8')
  for (let part = 1; part <= 10; part++) {
    const cut = source.slice(0, Math.ceil((source.length * part) / 10))
    for (const variant of [cut, cut.replace(/\n/g, '\r\n'), contain(cut), `{[\n${cut}\n]}`]) check(variant)
  }
}
const end = Date.now() + seconds * 1000
while (Date.now() < end) check(documentOf())
if (globalThis.skips === 0) throw new Error('Nothing was skipped, so nothing was verified')
console.log(`Same result for ${compared} documents (${failed} with a parse error), ${globalThis.skips} places skipped, seed ${seed}`)
