import { afterEach, assert, beforeEach, describe, test } from 'orca/testing'
import type { ImageRequestInput, ImageRequestOutput } from '../shared/protocol'
import { resolveAndReadImage } from '../worker/images'
import { RootFileIndexer } from '../worker/indexer'
import { RemoteImageFetcher } from '../worker/remote'
import { createDocumentImageLoader } from './images'

const PNG_CHUNK = btoa('abc')

// Waiting takes no real time: a timer fires in the next turn and moves this clock to its due time.
const realSetTimeout = globalThis.setTimeout
const realDocument = globalThis.document
let clock = 0
let waits: number[] = []

beforeEach(() => {
  clock = 0
  waits = []
  Object.assign(globalThis, {
    document: { createElement: () => ({ append() {} }) },
    setTimeout: (callback: () => void, ms: number) => {
      waits.push(ms)
      const due = clock + ms
      return realSetTimeout(() => {
        clock = Math.max(clock, due)
        callback()
      })
    }
  })
})

afterEach(() => {
  Object.assign(globalThis, { document: realDocument, setTimeout: realSetTimeout })
})

function hostError(code: string, retryAfterMs?: number): Error {
  return Object.assign(new Error(code), { code, retryable: true, retryAfterMs })
}

/** Orca's sliding window: `max` messages per 10 s, the others are refused. */
function createLimit(max: number): () => void {
  const sent: number[] = []
  return () => {
    while (sent.length > 0 && sent[0] <= clock - 10_000) sent.shift()
    if (sent.length >= max) throw hostError('rate_limited', sent[0] + 10_000 - clock)
    sent.push(clock)
  }
}

function dataFor(input: ImageRequestInput, etag = 'v1'): ImageRequestOutput {
  if (input.etag === etag) return { status: 'unchanged', etag }
  return { status: 'data', mime: 'image/png', size: 3, etag, offset: 0, data: PNG_CHUNK, done: true }
}

/** A loader whose requests go through `admit` to `answer`, with figures that need no browser. */
function setup(
  answer: (input: ImageRequestInput) => ImageRequestOutput | Promise<ImageRequestOutput>,
  admit: () => void = () => {}
) {
  const requested: string[] = []
  let locates = 0
  let blobs = 0
  const loader = createDocumentImageLoader({
    bridge: {
      locate: async () => {
        admit()
        locates++
        return { files: ['/repo/guide.mdx'], root: '/repo' }
      },
      fetchImage: async (input) => {
        admit()
        requested.push(input.src)
        return answer(input)
      }
    },
    createObjectURL: () => `blob:${++blobs}`,
    revokeObjectURL: () => {}
  })
  const update = (srcs: string[], text: string) => {
    const figures = srcs.map((src) => ({
      dataset: { imageSrc: src, mdxImage: 'pending' },
      className: '',
      classList: { add() {} },
      querySelector: () => null,
      append() {},
      replaceChildren() {}
    }))
    const container = { querySelectorAll: () => figures } as unknown as HTMLElement
    const done = loader.hydrate(container, text)
    return { done, states: () => figures.map((figure) => figure.dataset.mdxImage) }
  }
  return { loader, update, requested, locateCount: () => locates }
}

const names = (count: number): string[] => Array.from({ length: count }, (_, i) => `./${i}.png`)

describe('image loading under the message limit of Orca', () => {
  test('loads every image of a document that needs more messages than the limit', async () => {
    const { update } = setup((input) => dataFor(input), createLimit(6))
    const opened = update(names(15), 'text')
    await opened.done
    assert.deepEqual(new Set(opened.states()), new Set(['loaded']))
  })

  test('locates the document before loading images when the first request is refused', async () => {
    let refusals = 2
    const docFiles: unknown[] = []
    const { update, locateCount } = setup(
      (input) => {
        docFiles.push(input.docFiles)
        return dataFor(input)
      },
      () => {
        if (refusals-- > 0) throw hostError('rate_limited', 500)
      }
    )
    await update(['./a.png'], 'text').done
    assert.equal(locateCount(), 1)
    assert.deepEqual(docFiles, [['/repo/guide.mdx']])
  })

  test('keeps shown images while limited, and removes one that was deleted from disk', async () => {
    let deleted = false
    const { update } = setup(
      (input) => {
        if (clock > 0) statesAfterWait ??= edited.states()
        return deleted && input.src === './2.png' ? { status: 'missing', reason: 'not-found' } : dataFor(input)
      },
      createLimit(5)
    )
    let statesAfterWait: string[] | undefined
    await update(names(3), 'one').done
    deleted = true
    const edited = update(names(3), 'two')
    await edited.done
    assert.deepEqual(statesAfterWait, ['loaded', 'loaded', 'loaded'])
    assert.deepEqual(edited.states(), ['loaded', 'loaded', 'missing'])
  })

  test('keeps a shown image when the worker does not answer, and marks a new one missing', async () => {
    let failing = false
    const { update } = setup((input) => {
      if (failing) throw hostError('timeout')
      return dataFor(input)
    })
    await update(['./a.png'], 'one').done
    failing = true
    const edited = update(['./a.png', './b.png'], 'two')
    await edited.done
    assert.deepEqual(edited.states(), ['loaded', 'missing'])
    failing = false
    const later = update(['./a.png', './b.png'], 'three')
    await later.done
    assert.deepEqual(later.states(), ['loaded', 'loaded'])
  })

  test('loads a new image although the worker stopped during the request', async () => {
    let stops = 1
    const { update } = setup((input) => {
      if (stops-- > 0) throw hostError('unavailable')
      return dataFor(input)
    })
    const opened = update(['./a.png'], 'text')
    await opened.done
    assert.deepEqual(opened.states(), ['loaded'])
  })

  test('stops waiting when a newer update starts or the preview closes', async () => {
    let limited = true
    const { loader, update, requested } = setup(
      (input) => dataFor(input),
      () => {
        if (limited) throw hostError('rate_limited', 500)
      }
    )
    const first = update(['./old.png'], 'one')
    const second = update(['./new.png'], 'two')
    limited = false
    await Promise.all([first.done, second.done])
    assert.deepEqual(requested, ['./new.png'])

    limited = true
    const third = update(['./late.png'], 'three')
    loader.dispose()
    limited = false
    await third.done
    assert.deepEqual(requested, ['./new.png'])
  })

  test('sends no further chunks for an update that has been replaced', async () => {
    let release = (): void => {}
    let onRequest = (): void => {}
    const largeRequested = new Promise<void>((resolve) => (onRequest = resolve))
    const offsets: number[] = []
    const { update } = setup(async (input) => {
      if (input.src !== './large.png') return dataFor(input)
      offsets.push(input.offset ?? 0)
      onRequest()
      if (offsets.length === 1) await new Promise<void>((resolve) => (release = resolve))
      return { ...dataFor(input), size: 9, done: false } as ImageRequestOutput
    })
    const first = update(['./large.png'], 'one')
    await largeRequested
    const second = update(['./small.png'], 'two')
    release()
    await Promise.all([first.done, second.done])
    assert.deepEqual(offsets, [0])
  })

  test('reloads an image that became smaller than the offset of the next chunk', async () => {
    let requests = 0
    const { update } = setup((input) => {
      if (requests++ === 0) return { ...dataFor(input), size: 9, done: false } as ImageRequestOutput
      return input.offset ? { status: 'missing', reason: 'not-found' } : dataFor(input, 'v2')
    })
    const opened = update(['./a.png'], 'text')
    await opened.done
    assert.deepEqual(opened.states(), ['loaded'])
    assert.equal(requests, 3)
  })

  test('requests new images first, but not those that failed before', async () => {
    const { update, requested } = setup((input) =>
      input.src === './gone.png' ? { status: 'missing', reason: 'not-found' } : dataFor(input)
    )
    await update([...names(8), './gone.png'], 'one').done
    requested.length = 0
    await update([...names(8), './gone.png', './new.png'], 'two').done
    assert.equal(requested[0], './new.png')
    assert.equal(requested.at(-1), './gone.png')
  })

  test('never waits for less than 50 ms or more than 10 s, whatever delay it is given', async () => {
    const delays = [undefined, 0, -1, 1, NaN, Infinity, 1e12, 400]
    let requests = 0
    const { update } = setup((input) => {
      // Timers set while locating are not retries of an image request.
      if (requests++ === 0) waits = []
      if (delays.length > 0) throw hostError('rate_limited', delays.shift())
      return dataFor(input)
    })
    const opened = update(['./a.png'], 'text')
    await opened.done
    assert.deepEqual(opened.states(), ['loaded'])
    assert.deepEqual(waits, [1_000, 1_000, 50, 50, 1_000, 10_000, 10_000, 400])
  })
})

describe('shown remote images that are checked again', () => {
  const URL_A = 'https://example.com/a.png'

  /** A loader on the real worker code, whose cache has always expired. */
  function setupRemote(respond: () => number) {
    const remoteFetcher = new RemoteImageFetcher({
      cacheTtlMs: -1,
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: async () => ({
        statusCode: respond(),
        headers: { 'content-type': 'image/png' },
        body: Buffer.from('abc')
      })
    })
    const deps = {
      roots: { locateOrder: [], suffixOrder: [], canonicalPaths: [], focusedRoot: null, broadDiscoveryRoots: [] },
      indexer: new RootFileIndexer(),
      remoteFetcher,
      loadRemoteImages: true
    }
    return setup((input) => resolveAndReadImage(input, deps))
  }

  test('stay while the network or the server fails', async () => {
    let respond = (): number => 200
    const { update } = setupRemote(() => respond())
    await update([URL_A], 'online').done

    const failures: Record<string, () => number> = {
      offline: () => {
        throw new Error('ENETUNREACH')
      },
      'server error': () => 503,
      'rate limit': () => 429
    }
    for (const [name, failure] of Object.entries(failures)) {
      respond = failure
      const edited = update([URL_A], name)
      await edited.done
      assert.deepEqual(edited.states(), ['loaded'], name)
    }

    // Without an image on screen the same failure still shows the placeholder
    const added = update([URL_A, 'https://example.com/new.png'], 'new image')
    await added.done
    assert.deepEqual(added.states(), ['loaded', 'missing'])
  })

  for (const status of [404, 410]) {
    test(`are removed when the server answers ${status}`, async () => {
      let current = 200
      const { update } = setupRemote(() => current)
      await update([URL_A], 'one').done
      current = status
      const edited = update([URL_A], 'two')
      await edited.done
      assert.deepEqual(edited.states(), ['missing'])
    })
  }

  test('do not suggest the Extra folders setting after a 404', async () => {
    const badge = { textContent: '' }
    const hint = { textContent: '', hidden: false }
    const loader = createDocumentImageLoader({
      bridge: {
        locate: async () => ({ files: [], root: null }),
        fetchImage: async () => ({ status: 'missing', reason: 'not-found' })
      }
    })
    const figure = {
      dataset: { imageSrc: URL_A, imageKind: 'external', mdxImage: 'pending' },
      className: '',
      classList: { add() {}, remove() {} },
      querySelector: (selector: string) => (selector.endsWith('badge') ? badge : hint)
    }
    await loader.hydrate({ querySelectorAll: () => [figure] } as unknown as HTMLElement, 'text')
    assert.equal(badge.textContent, 'External image unavailable')
    assert.equal(hint.textContent, 'Could not load remote image.')
  })
})
