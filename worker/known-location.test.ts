import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, assert, describe, mockHost, mountWorker, test } from 'orca/testing'
import { createDocumentImageLoader, type ImageWorkerBridge } from '../editor/images'
import { computeDocumentFingerprint } from '../shared/fingerprint'
import type { DocumentLocation, LocateOutput } from '../shared/protocol'
import * as workerModule from './index'
import { MRU_STORAGE_KEY } from './mru'
import { canonicalRealpath } from './security'

const tempDirs: string[] = []

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return (await canonicalRealpath(dir)) ?? dir
}

async function writeFixture(filePath: string, content: string | Buffer): Promise<string> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
  await fs.promises.writeFile(filePath, content)
  return (await canonicalRealpath(filePath)) ?? filePath
}

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
})

describe('Checking the known location on live updates', () => {
  // Everything sits in one synthetic home, so a full search never reaches the real user folders
  const withWorker = async (
    run: (ctx: {
      home: string
      main: string
      worktree: string
      locate: (text: string, known?: unknown) => Promise<LocateOutput>
      bridge: ImageWorkerBridge
      scans: () => number
      recentDirs: () => string[]
    }) => Promise<void>
  ): Promise<void> => {
    const home = await makeTempDir('mdx-known-home-')
    const main = path.join(home, 'work', 'main')
    const worktree = path.join(home, 'work', 'feature')
    await fs.promises.mkdir(main, { recursive: true })
    await fs.promises.mkdir(worktree, { recursive: true })

    const workspace = (id: string, dir: string) => ({
      id,
      kind: 'worktree' as const,
      name: id,
      path: dir,
      branch: id,
      hostId: 'local'
    })
    const host = mockHost({
      capabilities: ['workspace:read', 'settings:own', 'storage:own'],
      settings: { extraFolders: '', loadRemoteImages: false },
      results: {
        'workspace.readContext': { workspaceId: 'main', branch: 'main', displayName: 'main', terminals: [] },
        'workspace.list': {
          workspaces: [workspace('main', main), workspace('feature', worktree)],
          truncated: false
        },
        'project.list': { projects: [], truncated: false }
      }
    })

    const prevEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
    process.env.HOME = home
    process.env.USERPROFILE = home
    const readdir = fs.promises.readdir
    let scans = 0
    fs.promises.readdir = ((...args: Parameters<typeof readdir>) => {
      scans++
      return readdir(...args)
    }) as typeof readdir
    const worker = await mountWorker(workerModule, { host })
    try {
      await run({
        home,
        main,
        worktree,
        locate: (text, known) =>
          worker.request('mdx.locate', {
            fingerprint: computeDocumentFingerprint(text),
            ...(known === undefined ? {} : { known: known as DocumentLocation })
          }),
        bridge: {
          locate: (input) => worker.request('mdx.locate', input),
          fetchImage: (input) => worker.request('mdx.image', input)
        },
        scans: () => scans,
        recentDirs: () => {
          const entries = host.data().storage[MRU_STORAGE_KEY] as { dir: string }[]
          return entries.map((e) => path.basename(e.dir))
        }
      })
    } finally {
      await worker.deactivate()
      fs.promises.readdir = readdir
      for (const [key, value] of Object.entries(prevEnv)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    }
  }

  test('answers saved and unsaved edits of the known file without scanning a directory', () =>
    withWorker(async ({ main, locate, scans }) => {
      const doc = await writeFixture(path.join(main, 'docs', 'guide.mdx'), '# One\n')
      const known = await locate('# One\n')
      assert.deepEqual(known, { files: [doc], root: main })
      const scansAfterOpen = scans()

      await writeFixture(doc, '# Two\n')
      assert.deepEqual(await locate('# Two\n', known), known)
      assert.deepEqual(await locate('# Not saved yet\n', known), {
        files: [],
        root: null,
        knownExists: true
      })
      assert.equal(scans(), scansAfterOpen)
    }))

  test('follows an edit made in another worktree that started as an identical copy', () =>
    withWorker(async ({ main, worktree, locate, scans }) => {
      const mainDoc = await writeFixture(path.join(main, 'docs', 'guide.mdx'), '# Same\n')
      const featureDoc = await writeFixture(path.join(worktree, 'docs', 'guide.mdx'), '# Same\n')
      const known = await locate('# Same\n')
      assert.deepEqual(known, { files: [mainDoc], root: main })
      const scansAfterOpen = scans()

      await writeFixture(featureDoc, '# Edited in the feature worktree\n')
      const moved = await locate('# Edited in the feature worktree\n', known)
      assert.deepEqual(moved, { files: [featureDoc], root: worktree })
      assert.equal(scans(), scansAfterOpen)
    }))

  test('reports a renamed or deleted file as gone so that a full search follows', () =>
    withWorker(async ({ main, locate }) => {
      const doc = await writeFixture(path.join(main, 'docs', 'guide.mdx'), '# Doc\n')
      const known = await locate('# Doc\n')
      const renamed = path.join(main, 'docs', 'renamed.mdx')
      await fs.promises.rename(doc, renamed)
      assert.deepEqual(await locate('# Doc\n', known), { files: [], root: null })
    }))

  test('keeps the folder of the edited document first in the recent folders', () =>
    withWorker(async ({ main, locate, recentDirs }) => {
      const doc = await writeFixture(path.join(main, 'docs', 'guide.mdx'), '# Guide\n')
      await writeFixture(path.join(main, 'pages', 'page.mdx'), '# Page\n')
      const known = await locate('# Guide\n')
      await locate('# Page\n')
      assert.deepEqual(recentDirs(), ['pages', 'docs'])

      await writeFixture(doc, '# Guide, edited\n')
      assert.deepEqual(await locate('# Guide, edited\n', known), known)
      assert.deepEqual(recentDirs(), ['docs', 'pages'])
    }))

  test('rejects known locations outside the allowed roots, in sensitive folders, or malformed', () =>
    withWorker(async ({ home, main, locate, scans }) => {
      const text = '# Private\n'
      const inside = await writeFixture(path.join(main, 'open.mdx'), '# Open\n')
      const outside = await writeFixture(path.join(home, 'private', 'secret.mdx'), text)
      const gitDoc = await writeFixture(path.join(main, '.git', 'secret.mdx'), text)
      const plain = await writeFixture(path.join(main, 'notes.txt'), text)
      const link = path.join(main, 'link.mdx')
      await fs.promises.symlink(outside, link)
      const { root } = await locate('# Open\n')
      assert.equal(root, main)
      const scansAfterOpen = scans()

      const rejected: unknown[] = [
        { files: [outside], root: path.dirname(outside) },
        { files: [outside], root: main },
        { files: [link], root: main },
        { files: [`${main}/../../private/secret.mdx`], root: main },
        { files: [gitDoc], root: main },
        { files: [plain], root: main },
        { files: ['open.mdx'], root: main },
        { files: [inside], root: home },
        { files: [inside], root: null },
        { files: inside, root: main },
        { files: [42], root: main },
        { files: [], root: main },
        { files: Array.from({ length: 9 }, () => inside), root: main },
        { files: [path.join(main, 'a'.repeat(5000) + '.mdx')], root: main },
        null,
        'text'
      ]
      for (const known of rejected) {
        assert.deepEqual(await locate(text, known), { files: [], root: null }, JSON.stringify(known))
      }
      assert.equal(scans(), scansAfterOpen)
    }))

  test('switches images to the right folder when the frame shows a different document', () =>
    withWorker(async ({ main, bridge }) => {
      const guide = await writeFixture(path.join(main, 'docs', 'guide.mdx'), '# Guide\n')
      const page = await writeFixture(path.join(main, 'pages', 'page.mdx'), '# Page\n')
      await writeFixture(path.join(main, 'docs', 'a.png'), Buffer.from('DOCS'))
      await writeFixture(path.join(main, 'pages', 'a.png'), Buffer.from('PAGES!'))

      const shownSizes: number[] = []
      const figure = {
        dataset: { imageSrc: './a.png', imageKind: 'relative' },
        classList: { add() {}, remove() {} },
        querySelector: () => null,
        replaceChildren() {},
        append() {}
      }
      const container = { querySelectorAll: () => [figure] } as unknown as HTMLElement
      const scope = globalThis as unknown as { document: unknown }
      const prevDocument = scope.document
      scope.document = { createElement: () => ({}) }
      const loader = createDocumentImageLoader({
        bridge,
        createObjectURL: (blob) => `blob:${shownSizes.push(blob.size)}`,
        revokeObjectURL: () => {}
      })
      try {
        await loader.hydrate(container, '# Guide\n')
        assert.deepEqual(loader.lastLocation, { files: [guide], root: main })
        await loader.hydrate(container, '# Page\n')
        assert.deepEqual(loader.lastLocation, { files: [page], root: main })
        assert.deepEqual(shownSizes, ['DOCS'.length, 'PAGES!'.length])
      } finally {
        loader.dispose()
        scope.document = prevDocument
      }
    }))
})
