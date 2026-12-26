import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, assert, beforeEach, describe, test } from 'orca/testing'
import type { ImageRequestOutput } from '../shared/protocol'
import { resolveAndReadImage } from './images'
import { MAX_FAILED_SEARCHES, MAX_SEARCH_PAUSE_MS, RootFileIndexer } from './indexer'
import { RemoteImageFetcher } from './remote'
import type { DiscoveredRoots } from './roots'
import { canonicalRealpath } from './security'

const realNow = Date.now
const realReaddir = fs.promises.readdir
let now = 0
let base = ''
let focused = ''
let other = ''
let docFile = ''
let otherScans = 0
let indexer: RootFileIndexer

async function writeFixture(filePath: string, content: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
  await fs.promises.writeFile(filePath, content)
}

function makeRoots(others: string[]): DiscoveredRoots {
  const all = [
    { path: focused, tier: 'focused' as const, source: 'focused' as const },
    ...others.map((p) => ({ path: p, tier: 'other' as const, source: 'workspace' as const }))
  ]
  return {
    locateOrder: all,
    suffixOrder: all,
    canonicalPaths: all.map((r) => r.path),
    focusedRoot: focused,
    broadDiscoveryRoots: []
  }
}

async function request(
  src: string,
  opts: { others?: string[]; docFiles?: string[]; hintPaths?: string[]; indexer?: RootFileIndexer } = {}
): Promise<ImageRequestOutput> {
  return resolveAndReadImage(
    { src, docFiles: opts.docFiles ?? [docFile], root: focused, hintPaths: opts.hintPaths },
    {
      roots: makeRoots(opts.others ?? [other]),
      indexer: opts.indexer ?? indexer,
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: false
    }
  )
}

async function readText(src: string, opts?: Parameters<typeof request>[1]): Promise<string | null> {
  const answer = await request(src, opts)
  return answer.status === 'data' ? Buffer.from(answer.data, 'base64').toString('utf8') : null
}

/** Requests the link every 5 s, so the pause between searches reaches its maximum; ends 30 s before the next one. */
async function keepMissing(src: string, ms: number): Promise<void> {
  for (const end = now + ms; now < end; now += 5_000) {
    assert.equal(await readText(src), null)
  }
}

beforeEach(async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mdx-broken-'))
  base = (await canonicalRealpath(dir)) ?? dir
  focused = path.join(base, 'focused')
  other = path.join(base, 'other')
  docFile = path.join(focused, 'docs', 'guide.mdx')
  await writeFixture(docFile, '# Guide')
  await writeFixture(path.join(other, 'readme.mdx'), '# Other')
  indexer = new RootFileIndexer()
  now = 1_800_000_030_000
  Date.now = () => now
  otherScans = 0
  fs.promises.readdir = ((dirPath: string, ...rest: unknown[]) => {
    if (dirPath === other) otherScans++
    return (realReaddir as (...args: unknown[]) => unknown)(dirPath, ...rest)
  }) as typeof fs.promises.readdir
})

afterEach(async () => {
  Date.now = realNow
  fs.promises.readdir = realReaddir
  await fs.promises.rm(base, { recursive: true, force: true })
})

describe('Links to images that do not exist', () => {
  test('do not scan the other workspaces on every request', async () => {
    await keepMissing('./shots/gone.png', 30 * 60_000)
    assert.ok(otherScans <= 35, `expected about one scan per minute, got ${otherScans} in 30 minutes`)
  })

  test('that failed at different times share one scan', async () => {
    const links: string[] = []
    for (let i = 0; i < 8; i++) {
      links.push(`./shots/gone-${i}.png`)
      for (const src of links) await request(src)
      now += 25_000
    }
    otherScans = 0
    for (const end = now + 30 * 60_000; now < end; now += 15_000) {
      for (const src of links) await request(src)
    }
    assert.ok(otherScans <= 35, `expected about one scan per minute, got ${otherScans} in 30 minutes`)
  })

  test('find a file added beside the document at once', async () => {
    await keepMissing('./shots/late.png', 5 * 60_000)
    await writeFixture(path.join(focused, 'docs', 'shots', 'late.png'), 'beside')
    assert.equal(await readText('./shots/late.png'), 'beside')
  })

  test('find a file added elsewhere in the same workspace after one index lifetime', async () => {
    await keepMissing('./shots/late.png', 5 * 60_000)
    await writeFixture(path.join(focused, 'public', 'shots', 'late.png'), 'same workspace')
    now += 10_000
    assert.equal(await readText('./shots/late.png'), 'same workspace')
  })

  test('find a file added to another workspace within the longest pause', async () => {
    await keepMissing('./shots/late.png', 5 * 60_000)
    await writeFixture(path.join(other, 'public', 'shots', 'late.png'), 'other workspace')
    now += MAX_SEARCH_PAUSE_MS
    assert.equal(await readText('./shots/late.png'), 'other workspace')
  })

  test('get the same file as a first search when several files match', async () => {
    const src = './shots/late.png'
    const hintPaths = [src, './shots/sibling.png']
    await keepMissing(src, 5 * 60_000)
    await writeFixture(path.join(other, 'shots', 'late.png'), 'other workspace')
    await writeFixture(path.join(focused, 'a', 'shots', 'late.png'), 'shortest path')
    await writeFixture(path.join(focused, 'longer-name', 'shots', 'late.png'), 'beside the sibling')
    await writeFixture(path.join(focused, 'longer-name', 'shots', 'sibling.png'), 'sibling')
    now += 10_000
    const first = await readText(src, { hintPaths, indexer: new RootFileIndexer() })
    assert.equal(first, 'beside the sibling')
    assert.equal(await readText(src, { hintPaths }), first)
  })

  test('are searched again at once in a new workspace, for a moved document and after a settings change', async () => {
    const src = './shots/late.png'
    await keepMissing(src, 5 * 60_000)
    const added = path.join(base, 'added')
    await writeFixture(path.join(added, 'shots', 'late.png'), 'new workspace')
    assert.equal(await readText(src, { others: [other, added] }), 'new workspace')

    await keepMissing(src, 5 * 60_000)
    await writeFixture(path.join(other, 'shots', 'late.png'), 'other workspace')
    now += 10_000
    const moved = path.join(focused, 'moved', 'guide.mdx')
    await writeFixture(moved, '# Guide')
    assert.equal(await readText(src, { docFiles: [moved] }), 'other workspace')

    assert.equal(await readText(src), null)
    indexer.invalidate()
    assert.equal(await readText(src), 'other workspace')
  })

  test('are remembered up to a fixed number', () => {
    for (let i = 0; i <= MAX_FAILED_SEARCHES; i++) indexer.recordSearch(`link-${i}`, false)
    assert.equal(indexer.isSearchOnHold('link-0'), false)
    assert.equal(indexer.isSearchOnHold('link-1'), true)
    assert.equal(indexer.isSearchOnHold(`link-${MAX_FAILED_SEARCHES}`), true)
  })
})
