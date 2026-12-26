import { assert, describe, test } from 'orca/testing'
import {
  createDocumentImageLoader,
  decodeBase64ChunksToBytes,
  fetchImageChunked,
  prepareSvgBlobBytes,
  type ImageWorkerBridge
} from './images'
import type { DocumentLocation, LocateInput, LocateOutput } from '../shared/protocol'

describe('editor chunked image fetcher', () => {
  test('reassembles sequential base64 chunks into exact Uint8Array', async () => {
    const part1 = Buffer.from('ABC').toString('base64')
    const part2 = Buffer.from('DEF').toString('base64')
    const part3 = Buffer.from('GH').toString('base64')
    const chunks = [part1, part2, part3]

    const offsetsSeen: number[] = []
    const bridge: ImageWorkerBridge = {
      locate: async () => ({ files: [], root: null }),
      fetchImage: async (input) => {
        const offset = input.offset ?? 0
        offsetsSeen.push(offset)
        const idx = offset === 0 ? 0 : offset === 3 ? 1 : 2
        return {
          status: 'data',
          mime: 'image/png',
          size: 8,
          etag: '100-8',
          offset,
          data: chunks[idx],
          done: idx === 2
        }
      }
    }

    const res = await fetchImageChunked(bridge, { src: './test.png' })
    assert.equal(res.status, 'loaded')
    assert.deepEqual(offsetsSeen, [0, 3, 6])
    if (res.status === 'loaded') {
      assert.equal(Buffer.from(res.bytes).toString('utf8'), 'ABCDEFGH')
      assert.equal(res.etag, '100-8')
    }
  })

  test('restarts transfer once if etag changes mid-stream', async () => {
    let call = 0
    const bridge: ImageWorkerBridge = {
      locate: async () => ({ files: [], root: null }),
      fetchImage: async (input) => {
        call++
        const offset = input.offset ?? 0
        // Call 1: chunk 0 of v1; Call 2: chunk 1 now reports v2 -> triggers restart
        if (call === 1) {
          return {
            status: 'data',
            mime: 'image/png',
            size: 6,
            etag: 'v1',
            offset: 0,
            data: Buffer.from('OLD').toString('base64'),
            done: false
          }
        }
        if (call === 2) {
          return {
            status: 'data',
            mime: 'image/png',
            size: 6,
            etag: 'v2',
            offset: 3,
            data: Buffer.from('NEW').toString('base64'),
            done: true
          }
        }
        // Restarted attempt with v2
        if (offset === 0) {
          return {
            status: 'data',
            mime: 'image/png',
            size: 6,
            etag: 'v2',
            offset: 0,
            data: Buffer.from('NEW').toString('base64'),
            done: false
          }
        }
        return {
          status: 'data',
          mime: 'image/png',
          size: 6,
          etag: 'v2',
          offset: 3,
          data: Buffer.from('IMG').toString('base64'),
          done: true
        }
      }
    }

    const res = await fetchImageChunked(bridge, { src: './changing.png' })
    assert.equal(res.status, 'loaded')
    if (res.status === 'loaded') {
      assert.equal(res.etag, 'v2')
      assert.equal(Buffer.from(res.bytes).toString('utf8'), 'NEWIMG')
    }
  })

  test('decodes empty 0-byte image cleanly', () => {
    const empty = decodeBase64ChunksToBytes([''], 0)
    assert.equal(empty.byteLength, 0)
  })

  test('injects theme tokens and intrinsic viewBox size into theme-aware SVGs while leaving explicit SVGs untouched', () => {
    const tokens = {
      color: '#f0f0f0',
      background: '#1e1e1e',
      primary: '#4493f8',
      mutedForeground: '#a1a1aa',
      border: 'rgba(255,255,255,0.16)',
      card: '#171717',
      fontSans: 'system-ui, sans-serif'
    }
    const themedSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 460"><style>.bar{fill:var(--primary)}.txt{fill:currentColor}</style></svg>'
    )
    const patched = new TextDecoder().decode(prepareSvgBlobBytes(themedSvg, tokens))
    assert.match(patched, /width="660" height="460"/)
    assert.match(patched, /color-scheme:dark/)
    assert.match(patched, /--primary:#4493f8/)
    assert.match(patched, /--primary-foreground:#ffffff/)
    assert.match(patched, /--muted:#262626/)
    assert.match(patched, /--secondary:#2a2a2e/)
    assert.match(patched, /--secondary-foreground:#f0f0f0/)
    assert.match(patched, /--card-foreground:#f0f0f0/)
    assert.match(patched, /--accent-foreground:#ffffff/)
    assert.match(patched, /--ring:#4493f8/)
    assert.match(patched, /--diagram-line:#a1a1aa/)
    assert.match(patched, /color:#f0f0f0/)

    // Appends injected theme <style> before </svg> so host dark theme wins over embedded light :root fallback
    const embeddedRootSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect fill="var(--muted)"/><style>:root{--muted:#f5f5f5;}</style></svg>'
    )
    const patchedEmbedded = new TextDecoder().decode(prepareSvgBlobBytes(embeddedRootSvg, tokens))
    const embeddedIdx = patchedEmbedded.indexOf('--muted:#f5f5f5')
    const injectedIdx = patchedEmbedded.indexOf('--muted:#262626')
    assert.ok(embeddedIdx >= 0 && injectedIdx > embeddedIdx)

    // Light theme tokens inject light defaults & color-scheme:light
    const lightTokens = {
      colorScheme: 'light' as const,
      color: '#0a0a0a',
      background: '#ffffff',
      primary: '#0969da',
      mutedForeground: '#52525b',
      border: '#d4d4d8',
      card: '#ffffff',
      fontSans: 'system-ui, sans-serif'
    }
    const canvasFallbackSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect fill="var(--muted, Canvas)" stroke="var(--diagram-line, CanvasText)"/></svg>'
    )
    const patchedLight = new TextDecoder().decode(prepareSvgBlobBytes(canvasFallbackSvg, lightTokens))
    assert.match(patchedLight, /color-scheme:light/)
    assert.match(patchedLight, /--muted:#f4f4f5/)
    assert.match(patchedLight, /--diagram-line:#52525b/)

    const explicitSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><rect fill="#16a34a" width="100" height="50"/></svg>'
    )
    const untouched = prepareSvgBlobBytes(explicitSvg, tokens)
    assert.equal(untouched, explicitSvg)
  })

  test('caches last successful document location across unsaved edits and revokes obsolete blob URLs', async () => {
    let locateCalls = 0
    const receivedDocFiles: string[][] = []
    let blobSeq = 0
    const revoked: string[] = []

    const bridge: ImageWorkerBridge = {
      locate: async () => {
        locateCalls++
        if (locateCalls === 1) {
          return { files: ['/repo/docs/guide.mdx'], root: '/repo' }
        }
        // Unsaved edit: fingerprint no longer matches disk
        return { files: [], root: null }
      },
      fetchImage: async (input) => {
        receivedDocFiles.push(input.docFiles ?? [])
        return {
          status: 'data',
          mime: 'image/svg+xml',
          size: 6,
          etag: `etag-${input.src}`,
          offset: 0,
          data: Buffer.from('<svg/>').toString('base64'),
          done: true
        }
      }
    }

    // Minimal DOM stub for Node test environment
    const makeFakeFigure = (src: string) => {
      const badge = { textContent: '' }
      const hint = { textContent: '', hidden: true }
      const fig = {
        dataset: { mdxImage: 'pending', imageSrc: src, imageAlt: 'alt', imageTitle: '', imageKind: 'relative' },
        className: 'mdx-image-placeholder',
        classList: { add() {}, remove() {} },
        querySelector(sel: string) {
          if (sel === '.mdx-image-placeholder-badge') return badge
          if (sel === '.mdx-image-placeholder-hint') return hint
          return null
        },
        children: [] as unknown[],
        replaceChildren(...nodes: unknown[]) {
          this.children = nodes
        },
        append(...nodes: unknown[]) {
          this.children.push(...nodes)
        }
      }
      return fig
    }

    const prevDocument = globalThis.document
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase() })
    }

    try {
      const loader = createDocumentImageLoader({
        bridge,
        createObjectURL: () => `blob:test-${++blobSeq}`,
        revokeObjectURL: (url) => revoked.push(url)
      })

      const fig1 = makeFakeFigure('./a.svg')
      const container1 = { querySelectorAll: () => [fig1] } as unknown as HTMLElement
      await loader.hydrate(container1, '# Saved content')
      assert.deepEqual(loader.lastLocation, { files: ['/repo/docs/guide.mdx'], root: '/repo' })
      assert.deepEqual(receivedDocFiles[0], ['/repo/docs/guide.mdx'])
      assert.equal(fig1.dataset.mdxImage, 'loaded')

      // Unsaved edit replaces ./a.svg with ./b.svg; locate returns [], yet cached lastLocation is kept!
      const fig2 = makeFakeFigure('./b.svg')
      const container2 = { querySelectorAll: () => [fig2] } as unknown as HTMLElement
      await loader.hydrate(container2, '# Unsaved edit content')
      assert.deepEqual(loader.lastLocation, { files: ['/repo/docs/guide.mdx'], root: '/repo' })
      assert.deepEqual(receivedDocFiles[1], ['/repo/docs/guide.mdx'])
      assert.deepEqual(revoked, ['blob:test-1'])

      loader.dispose()
      assert.deepEqual(revoked, ['blob:test-1', 'blob:test-2'])
    } finally {
      ;(globalThis as unknown as { document: unknown }).document = prevDocument
    }
  })

  describe('refreshing an article that stays in the page', () => {
    const themedSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="var(--muted)"/></svg>'

    const deferred = () => {
      let resolve = () => {}
      const promise = new Promise<void>((done) => {
        resolve = done
      })
      return { promise, resolve }
    }

    /** A page of figures, plus a record of which blob URLs exist and what they contain. */
    const setup = (srcs: string[], bridge: Partial<ImageWorkerBridge> = {}) => {
      const blobs = new Map<string, Blob>()
      const revokedWhileShown: string[] = []
      const state = { requests: 0, blobSeq: 0 }
      const figures = srcs.map((src) => ({
        dataset: { mdxImage: 'pending', imageSrc: src, imageAlt: '', imageTitle: '' },
        className: '',
        classList: { add() {} },
        querySelector: () => ({ textContent: '', hidden: true }),
        children: [] as { src: string }[],
        replaceChildren(...nodes: { src: string }[]) {
          this.children = nodes
        }
      }))
      const shownImages = () => figures.flatMap((fig) => fig.children)
      const container = {
        querySelectorAll: (sel: string) => (sel.startsWith('figure') ? figures : shownImages())
      } as unknown as HTMLElement
      const loader = createDocumentImageLoader({
        bridge: {
          locate: async () => ({ files: [], root: null }),
          fetchImage: async (input) => {
            state.requests++
            if (input.etag === `etag-${input.src}`) return { status: 'unchanged', etag: input.etag }
            const isSvg = input.src.endsWith('.svg')
            const body = isSvg ? themedSvg : 'png'
            return {
              status: 'data',
              mime: isSvg ? 'image/svg+xml' : 'image/png',
              size: body.length,
              etag: `etag-${input.src}`,
              offset: 0,
              data: Buffer.from(body).toString('base64'),
              done: true
            }
          },
          ...bridge
        },
        createObjectURL: (blob) => {
          const url = `blob:test-${++state.blobSeq}`
          blobs.set(url, blob)
          return url
        },
        revokeObjectURL: (url) => {
          if (shownImages().some((img) => img.src === url)) revokedWhileShown.push(url)
          blobs.delete(url)
        }
      })
      const schemeOf = async (index: number) =>
        /color-scheme:(\w+)/.exec((await blobs.get(figures[index].children[0].src)?.text()) ?? '')?.[1]
      return { loader, container, figures, blobs, revokedWhileShown, state, schemeOf }
    }

    const withDocument = async (run: (setTheme: (theme: string) => void) => Promise<void>) => {
      const prevDocument = globalThis.document
      const documentElement = { dataset: { theme: 'light' } }
      ;(globalThis as unknown as { document: unknown }).document = {
        documentElement,
        createElement: () => ({})
      }
      try {
        await run((theme) => {
          documentElement.dataset.theme = theme
        })
      } finally {
        ;(globalThis as unknown as { document: unknown }).document = prevDocument
      }
    }

    test('a theme switch recolours shown SVGs without the worker and leaves other images alone', () =>
      withDocument(async (setTheme) => {
        const page = setup(['./a.svg', './b.png', './a.svg'])
        await page.loader.hydrate(page.container, 'doc')
        const pngUrl = page.figures[1].children[0].src
        const requests = page.state.requests
        assert.equal(await page.schemeOf(0), 'light')

        setTheme('dark')
        page.loader.onThemeChanged(page.container)

        assert.equal(await page.schemeOf(0), 'dark')
        assert.equal(await page.schemeOf(2), 'dark')
        assert.equal(page.figures[1].children[0].src, pngUrl)
        assert.ok(page.blobs.has(pngUrl))
        assert.equal(page.state.requests, requests)
        assert.deepEqual(page.revokedWhileShown, [])
        assert.equal(page.blobs.size, 2)
      }))

    test('a theme switch during a running hydrate ends in the new colours and leaks no blob', () =>
      withDocument(async (setTheme) => {
        let started = deferred()
        let answer = deferred()
        let version = 0
        const page = setup(['./a.svg'], {
          // Every answer has a new etag, as if the file changed on disk.
          fetchImage: async () => {
            started.resolve()
            await answer.promise
            return {
              status: 'data',
              mime: 'image/svg+xml',
              size: themedSvg.length,
              etag: `v${++version}`,
              offset: 0,
              data: Buffer.from(themedSvg).toString('base64'),
              done: true
            }
          }
        })

        const firstLoad = page.loader.hydrate(page.container, 'doc')
        await started.promise
        setTheme('dark')
        page.loader.onThemeChanged(page.container)
        answer.resolve()
        await firstLoad
        assert.equal(await page.schemeOf(0), 'dark')

        // Now the running hydrate already holds a cached blob that the switch replaces.
        started = deferred()
        answer = deferred()
        const reload = page.loader.hydrate(page.container, 'doc')
        await started.promise
        setTheme('light')
        page.loader.onThemeChanged(page.container)
        assert.equal(await page.schemeOf(0), 'light')
        answer.resolve()
        await reload
        assert.equal(await page.schemeOf(0), 'light')
        assert.equal(page.blobs.size, 1)
      }))

    test('a settings change keeps loaded images on screen until the worker answers', () =>
      withDocument(async () => {
        const page = setup(['./b.png'])
        await page.loader.hydrate(page.container, 'doc')
        const img = page.figures[0].children[0]

        page.loader.onSettingsChanged()
        const rehydrated = page.loader.hydrate(page.container, 'doc')
        assert.equal(page.figures[0].dataset.mdxImage, 'loaded')
        assert.ok(page.blobs.has(img.src))
        await rehydrated
        assert.equal(page.figures[0].children[0], img)
        assert.deepEqual(page.revokedWhileShown, [])
      }))
  })
})

describe('document location across live updates', () => {
  const guide: DocumentLocation = { files: ['/repo/docs/guide.mdx'], root: '/repo' }
  const other: DocumentLocation = { files: ['/repo/other/page.mdx'], root: '/repo' }
  const nowhere: LocateOutput = { files: [], root: null }
  const unsaved: LocateOutput = { ...nowhere, knownExists: true }
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  const until = async (done: () => boolean): Promise<void> => {
    for (let i = 0; i < 200 && !done(); i++) await sleep(10)
  }

  const setup = (
    answer: (input: LocateInput) => LocateOutput | Promise<LocateOutput>,
    timing: { searchSettleMs?: number; searchMaxWaitMs?: number; searchHoldMs?: number } = {}
  ) => {
    const checks: LocateInput[] = []
    const searches: LocateInput[] = []
    const imageDocFiles: string[][] = []
    let running = 0
    const peak = { searches: 0 }
    const figure = {
      dataset: { imageSrc: './a.png', imageKind: 'relative' } as Record<string, string>,
      classList: { add() {}, remove() {} },
      querySelector: () => null,
      replaceChildren() {},
      append() {}
    }
    const loader = createDocumentImageLoader({
      ...timing,
      createObjectURL: () => 'blob:x',
      revokeObjectURL: () => {},
      bridge: {
        locate: async (input) => {
          if (input.known) {
            checks.push(input)
            return answer(input)
          }
          searches.push(input)
          peak.searches = Math.max(peak.searches, ++running)
          try {
            return await answer(input)
          } finally {
            running--
          }
        },
        fetchImage: async (input) => {
          imageDocFiles.push(input.docFiles ?? [])
          return {
            status: 'data',
            mime: 'image/png',
            size: 3,
            etag: 'v1',
            offset: 0,
            data: Buffer.from('PNG').toString('base64'),
            done: true
          }
        }
      }
    })
    const container = { querySelectorAll: () => [figure] } as unknown as HTMLElement
    return {
      loader,
      checks,
      searches,
      imageDocFiles,
      peak,
      figure,
      update: (text: string) => loader.hydrate(container, text)
    }
  }

  const withFakeDocument = async (run: () => Promise<void>): Promise<void> => {
    const prev = globalThis.document
    const scope = globalThis as unknown as { document: unknown }
    scope.document = {
      createElement: () => ({ setAttribute() {}, append() {}, replaceChildren() {} })
    }
    try {
      await run()
    } finally {
      scope.document = prev
    }
  }

  test('checks the last location on each saved edit instead of searching again', () =>
    withFakeDocument(async () => {
      const s = setup(() => guide)
      for (const text of ['v1', 'v2', 'v3']) await s.update(text)
      assert.equal(s.searches.length, 1)
      assert.deepEqual(s.checks.map((c) => c.known), [guide, guide])
      s.loader.dispose()
    }))

  test('searches once at the start of a burst of unsaved edits and once after it', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (i.known ? unsaved : s.searches.length === 1 ? guide : nowhere), {
        searchSettleMs: 250
      })
      await s.update('saved')
      for (let i = 0; i < 20; i++) await s.update(`unsaved ${i}`)
      assert.equal(s.searches.length, 2)
      assert.equal(s.imageDocFiles.length, 21)
      assert.ok(s.imageDocFiles.every((files) => files[0] === guide.files[0]))

      await until(() => s.searches.length > 2)
      await sleep(20)
      assert.equal(s.searches.length, 3)
      assert.equal(s.searches[2].fingerprint.hash, s.checks[s.checks.length - 1].fingerprint.hash)
      assert.deepEqual(s.loader.lastLocation, guide)
      // Nothing moved, so the images are not requested again
      assert.equal(s.imageDocFiles.length, 21)
      s.loader.dispose()
    }))

  test('searches at once for an unsaved edit that follows a pause or a saved edit', () =>
    withFakeDocument(async () => {
      let onDisk = true
      const s = setup((i) => (onDisk ? guide : i.known ? unsaved : nowhere), { searchSettleMs: 200 })
      await s.update('saved')
      onDisk = false
      await s.update('unsaved')
      assert.equal(s.searches.length, 2)
      onDisk = true
      await s.update('saved again')
      onDisk = false
      await s.update('unsaved again')
      assert.equal(s.searches.length, 3)

      await sleep(250)
      await s.update('unsaved after a pause')
      assert.equal(s.searches.length, 4)
      s.loader.dispose()
    }))

  test('never requests images from the last folder when the text is in a different document', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (i.known ? unsaved : s.searches.length === 1 ? guide : other))
      await s.update('guide')
      await s.update('another document')
      assert.deepEqual(s.imageDocFiles, [guide.files, other.files])
      s.loader.dispose()
    }))

  test('moves images to a document that is found only after the unsaved edits settle', () =>
    withFakeDocument(async () => {
      const s = setup(
        (i) => (i.known ? unsaved : [guide, nowhere, other][s.searches.length - 1] ?? other),
        { searchSettleMs: 100 }
      )
      await s.update('guide')
      await s.update('unsaved')
      await s.update('saved elsewhere')
      assert.deepEqual(s.loader.lastLocation, guide)
      await until(() => s.imageDocFiles.length > 3)
      assert.deepEqual(s.loader.lastLocation, other)
      assert.deepEqual(s.imageDocFiles[3], other.files)
      s.loader.dispose()
    }))

  test('still searches when unsaved edits never pause', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (i.known ? unsaved : s.searches.length === 1 ? guide : nowhere), {
        searchSettleMs: 60_000,
        searchMaxWaitMs: 40
      })
      await s.update('saved')
      for (let i = 0; i < 12; i++) {
        await s.update(`unsaved ${i}`)
        await sleep(10)
      }
      assert.ok(s.searches.length > 2)
      s.loader.dispose()
    }))

  test('a full search that never answers does not block later ones', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (s.searches.length === 1 ? new Promise(() => {}) : guide), {
        searchHoldMs: 20
      })
      void s.update('v1')
      await s.update('v2')
      assert.equal(s.searches.length, 2)
      assert.deepEqual(s.loader.lastLocation, guide)
      assert.equal(s.figure.dataset.mdxImage, 'loaded')
      s.loader.dispose()
    }))

  test('searches in the same update when the last file is gone', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (i.known ? nowhere : s.searches.length === 1 ? guide : other))
      await s.update('v1')
      await s.update('v2')
      assert.equal(s.searches.length, 2)
      assert.deepEqual(s.imageDocFiles[1], other.files)
      s.loader.dispose()
    }))

  test('ignores the last location after a settings change', () =>
    withFakeDocument(async () => {
      const s = setup(() => guide)
      await s.update('v1')
      s.loader.onSettingsChanged()
      await s.update('v1')
      assert.equal(s.checks.length, 0)
      assert.equal(s.searches.length, 2)
      s.loader.dispose()
    }))

  test('runs one full search at a time for a document that is not on disk', () =>
    withFakeDocument(async () => {
      const s = setup(async () => {
        await sleep(30)
        return nowhere
      })
      await Promise.all(Array.from({ length: 20 }, (_, i) => s.update(`draft ${i}`)))
      assert.equal(s.peak.searches, 1)
      assert.equal(s.searches.length, 2)
      // The newest update is the one that completes
      assert.equal(s.imageDocFiles.length, 1)
      assert.equal(s.figure.dataset.mdxImage, 'loaded')
      s.loader.dispose()
    }))

  test('keeps the last location when a check is rejected, and recovers on the next update', () =>
    withFakeDocument(async () => {
      const s = setup((i) => {
        if (i.known && s.checks.length === 1) throw new Error('timeout')
        return guide
      })
      await s.update('v1')
      await s.update('v2')
      assert.deepEqual(s.imageDocFiles[1], guide.files)
      assert.equal(s.figure.dataset.mdxImage, 'loaded')
      await s.update('v3')
      assert.equal(s.checks.length, 2)
      s.loader.dispose()
    }))

  test('does not search after dispose', () =>
    withFakeDocument(async () => {
      const s = setup((i) => (i.known ? unsaved : s.searches.length === 1 ? guide : nowhere), {
        searchSettleMs: 100
      })
      for (const text of ['v1', 'v2', 'v3']) await s.update(text)
      assert.equal(s.searches.length, 2)
      s.loader.dispose()
      await sleep(150)
      assert.equal(s.searches.length, 2)
    }))
})
