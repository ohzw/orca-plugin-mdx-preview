import { assert, describe, test } from 'orca/testing'
import { createDocumentImageLoader, type ImageWorkerBridge } from './images'

type FakeFigure = { dataset: { imageSrc: string; mdxImage: string } }

function makeFigure(src: string): FakeFigure {
  const child = { textContent: '', hidden: true }
  return {
    dataset: { imageSrc: src, mdxImage: 'pending' },
    className: '',
    classList: { add() {} },
    querySelector: () => child,
    replaceChildren() {}
  } as unknown as FakeFigure
}

/** Starts loading `srcs`; the test answers each request itself, so unanswered hosts stay silent. */
async function withRequests(
  srcs: string[],
  run: (page: {
    /** Sources requested and not answered yet, in request order. */
    waiting: () => string[]
    answer: (src: string) => Promise<void>
    states: () => Record<string, string>
    done: Promise<void>
  }) => Promise<void>
): Promise<void> {
  const open = new Map<string, () => void>()
  const bridge: ImageWorkerBridge = {
    locate: async () => ({ files: [], root: null }),
    fetchImage: ({ src }) =>
      new Promise((resolve) => {
        open.set(src, () =>
          resolve({ status: 'data', mime: 'image/png', size: 1, etag: src, offset: 0, data: 'QQ==', done: true })
        )
      })
  }
  // Lets every pending promise callback run; nothing here depends on elapsed time
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  const scope = globalThis as unknown as { document: unknown }
  const previousDocument = scope.document
  scope.document = { createElement: () => ({}) }
  try {
    const figures = srcs.map(makeFigure)
    const loader = createDocumentImageLoader({
      bridge,
      createObjectURL: () => 'blob:test',
      revokeObjectURL() {}
    })
    const done = loader.hydrate(
      { querySelectorAll: () => figures } as unknown as HTMLElement,
      '# Images'
    )
    await settle()
    await run({
      waiting: () => [...open.keys()],
      answer: async (src) => {
        const reply = open.get(src)
        assert.ok(reply, `${src} was not requested`)
        open.delete(src)
        reply()
        await settle()
      },
      states: () => Object.fromEntries(figures.map((f) => [f.dataset.imageSrc, f.dataset.mdxImage])),
      done
    })
  } finally {
    scope.document = previousDocument
  }
}

const images = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${prefix}/${i}.png`)

describe('image request slots', () => {
  test('silent hosts with several images each do not block another host or local files', async () => {
    const dead = ['a', 'b', 'c'].flatMap((name) => images(`https://${name}.dead`, 4))
    const healthy = images('https://ok.test', 6)
    const local = images('.', 6)
    await withRequests([...dead, ...healthy, ...local], async ({ waiting, answer, states }) => {
      const answering = new Set([...healthy, ...local])
      let next: string | undefined
      while ((next = waiting().find((src) => answering.has(src)))) await answer(next)

      const loaded = Object.entries(states()).filter(([, state]) => state === 'loaded')
      assert.deepEqual(loaded.map(([src]) => src), [...healthy, ...local])
    })
  })

  test('local files load while silent hosts hold every remote slot', async () => {
    const dead = Array.from({ length: 20 }, (_, i) => `https://dead${i}.test/x.png`)
    const local = images('.', 6)
    await withRequests([...dead, ...local], async ({ waiting, answer, states }) => {
      for (const src of local) await answer(src)
      assert.ok(local.every((src) => states()[src] === 'loaded'))
      assert.deepEqual(waiting(), dead.slice(0, 4))
    })
  })

  test('remote requests stay within 4 in total, because more would time out on a slow connection', async () => {
    const srcs = Array.from({ length: 12 }, (_, i) => `https://host${i}.test/x.png`)
    await withRequests(srcs, async ({ waiting, answer, done }) => {
      for (let i = 0; i < srcs.length; i++) {
        assert.deepEqual(waiting(), srcs.slice(i, i + 4))
        await answer(srcs[i])
      }
      await done
    })
  })

  test('images of one host load 4 at a time, in document order', async () => {
    const srcs = images('https://ok.test', 10)
    await withRequests(srcs, async ({ waiting, answer, done }) => {
      for (let i = 0; i < srcs.length; i++) {
        assert.deepEqual(waiting(), srcs.slice(i, i + 4))
        await answer(srcs[i])
      }
      await done
    })
  })

  test('malformed URLs do not stop the images after them', async () => {
    const malformed = ['https://', 'http://[::1', 'https://%zz/a.png', 'http://a b/c.png', 'https:///x']
    const srcs = [...malformed, './a.png', 'https://ok.test/b.png']
    await withRequests(srcs, async ({ waiting, answer, states, done }) => {
      while (waiting().length > 0) await answer(waiting()[0])
      await done
      assert.ok(srcs.every((src) => states()[src] === 'loaded'))
    })
  })
})
