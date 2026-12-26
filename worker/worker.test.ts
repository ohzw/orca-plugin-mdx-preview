import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, assert, describe, mockHost, mountWorker, test } from 'orca/testing'
import { computeDocumentFingerprint } from '../shared/fingerprint'
import { CHUNK_BYTES, MAX_IMAGE_BYTES, type ImageRequestOutput } from '../shared/protocol'
import { decodeBase64ChunksToBytes, fetchImageChunked, type ImageWorkerBridge } from '../editor/images'
import * as workerModule from './index'
import { resolveAndReadImage } from './images'
import { RootFileIndexer } from './indexer'
import { locateDocumentByFingerprint } from './locate'
import { MRU_STORAGE_KEY, RecentDirectoriesStore } from './mru'
import { extractOpenTabsFromPayload, locateViaOpenTabs } from './open-tabs'
import {
  defaultHttpTransport,
  RemoteImageFetcher,
  type RemoteFetcherOptions,
  type TransportRequest,
  type TransportResponse
} from './remote'
import { DynamicScopeRegistry, parseExtraFolders, type DiscoveredRoots } from './roots'
import {
  canonicalRealpath,
  computeDocumentScopeRoot,
  hasSensitiveSegment,
  isBlockedIp,
  isPathInsideRoot,
  validateRemoteUrl
} from './security'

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

function makeRoots(opts: {
  focused?: string | null
  extra?: string[]
  other?: string[]
  broadDiscovery?: string[]
}): DiscoveredRoots {
  const focused = opts.focused ? [{ path: opts.focused, tier: 'focused' as const, source: 'focused' as const }] : []
  const extra = (opts.extra ?? []).map((p) => ({ path: p, tier: 'extra' as const, source: 'extra' as const }))
  const other = (opts.other ?? []).map((p) => ({ path: p, tier: 'other' as const, source: 'workspace' as const }))
  const locateOrder = [...focused, ...other, ...extra]
  const suffixOrder = [...focused, ...extra, ...other]
  return {
    locateOrder,
    suffixOrder,
    canonicalPaths: locateOrder.map((r) => r.path),
    focusedRoot: opts.focused ?? null,
    broadDiscoveryRoots: opts.broadDiscovery ?? []
  }
}

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
})

describe('extraFolders parsing', () => {
  test('splits newlines and commas, trims quotes, and expands ~/', () => {
    const parsed = parseExtraFolders(
      '~/Documents/ProjectDocs, "/tmp/quoted-dir"\n  \'~/Notes/MDX\'  \nrelative/ignored',
      '/Users/tester'
    )
    assert.deepEqual(parsed, [
      path.resolve('/Users/tester/Documents/ProjectDocs'),
      path.resolve('/tmp/quoted-dir'),
      path.resolve('/Users/tester/Notes/MDX')
    ])
  })
})

describe('Stage 1: content-fingerprint document locate', () => {
  test('matches exact document, tolerates CRLF and UTF-8 BOM, and prioritizes focused workspace', async () => {
    const focusedDir = await makeTempDir('mdx-focused-')
    const otherDir = await makeTempDir('mdx-other-')

    const lfSource = '# Title\n\nHello **MDX** with 日本語!\n'
    const crlfBomDisk = '\uFEFF' + lfSource.replace(/\n/g, '\r\n')

    const otherDoc = await writeFixture(path.join(otherDir, 'docs', 'guide.mdx'), lfSource)
    const focusedDoc = await writeFixture(path.join(focusedDir, 'notes', 'guide.mdx'), crlfBomDisk)
    // Ignored noisy directories
    await writeFixture(path.join(focusedDir, 'node_modules', 'pkg', 'guide.mdx'), lfSource)
    await writeFixture(path.join(focusedDir, '.git', 'guide.mdx'), lfSource)

    const roots = makeRoots({ focused: focusedDir, other: [otherDir] })
    const indexer = new RootFileIndexer()
    const fp = computeDocumentFingerprint(lfSource)

    const result = await locateDocumentByFingerprint(fp, roots, indexer)
    assert.equal(result.root, focusedDir)
    assert.deepEqual(result.files, [focusedDoc])
    assert.ok(otherDoc.startsWith(otherDir))
  })

  test('returns multiple copies within focused workspace and across non-focused roots in priority order', async () => {
    const focusedEmpty = await makeTempDir('mdx-empty-')
    const rootA = await makeTempDir('mdx-a-')
    const rootB = await makeTempDir('mdx-b-')
    const text = '# Duplicate\n\nSame content everywhere.\n'

    const fileA1 = await writeFixture(path.join(rootA, 'a.mdx'), text)
    const fileA2 = await writeFixture(path.join(rootA, 'copy', 'a.mdx'), text)
    const fileB = await writeFixture(path.join(rootB, 'b.mdx'), text)

    // Multiple copies across non-focused roots when focused workspace has no match
    const rootsAcross = makeRoots({ focused: focusedEmpty, other: [rootA, rootB] })
    const resAcross = await locateDocumentByFingerprint(
      computeDocumentFingerprint(text),
      rootsAcross,
      new RootFileIndexer()
    )
    assert.equal(resAcross.root, rootA)
    assert.deepEqual(resAcross.files, [fileA1, fileA2, fileB])

    // Multiple copies inside focused workspace
    const rootsFocused = makeRoots({ focused: rootA, other: [rootB] })
    const resFocused = await locateDocumentByFingerprint(
      computeDocumentFingerprint(text),
      rootsFocused,
      new RootFileIndexer()
    )
    assert.equal(resFocused.root, rootA)
    assert.deepEqual(resFocused.files, [fileA1, fileA2])
  })
})

describe('Stage 2: local image lookup, Unicode NFC/NFD, security & suffix fallback', () => {
  test('resolves relative, parent ../, workspace-root /, file://, URL-encoded, malformed %, and Japanese NFC/NFD paths', async () => {
    const root = await makeTempDir('mdx-local-')
    const docPath = await writeFixture(path.join(root, 'reports', 'summary.mdx'), '# Report\n')

    const svgBytes = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>.a{fill:#0969da}</style><rect class="a" width="10" height="10"/></svg>',
      'utf8'
    )
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

    // Store Japanese filename using NFD (e.g. macOS decomposed dakuten: が -> か + \u3099)
    const jpDirNfd = '図解'.normalize('NFD')
    const jpFileNfd = '01_サンプル画像_が.svg'.normalize('NFD')
    await writeFixture(path.join(root, 'reports', jpDirNfd, jpFileNfd), svgBytes)
    await writeFixture(path.join(root, 'shared', 'logo.png'), pngBytes)
    await writeFixture(path.join(root, 'assets', 'hero.png'), pngBytes)
    await writeFixture(path.join(root, 'reports', '100% chart.png'), pngBytes)

    const roots = makeRoots({ focused: root })
    const indexer = new RootFileIndexer()
    const remoteFetcher = new RemoteImageFetcher()
    const deps = { roots, indexer, remoteFetcher, loadRemoteImages: true }

    // 1. Relative Japanese NFC request matching NFD file on disk
    const nfcSrc = './図解/01_サンプル画像_が.svg'.normalize('NFC')
    const resJp = await resolveAndReadImage({ src: nfcSrc, docFiles: [docPath], root }, deps)
    assert.equal(resJp.status, 'data')
    if (resJp.status === 'data') {
      assert.equal(resJp.mime, 'image/svg+xml')
      assert.equal(Buffer.from(resJp.data, 'base64').toString('utf8'), svgBytes.toString('utf8'))
    }

    // 2. URL-encoded Japanese path with ?query and #hash
    const encodedSrc = `./${encodeURIComponent('図解')}/${encodeURIComponent('01_サンプル画像_が.svg')}?v=2#fig1`
    const resEncoded = await resolveAndReadImage({ src: encodedSrc, docFiles: [docPath], root }, deps)
    assert.equal(resEncoded.status, 'data')

    // 3. Malformed percent sequence in filename ("100% chart.png")
    const resMalformedPct = await resolveAndReadImage(
      { src: './100% chart.png', docFiles: [docPath], root },
      deps
    )
    assert.equal(resMalformedPct.status, 'data')

    // 4. Parent relative ../shared/logo.png
    const resParent = await resolveAndReadImage(
      { src: '../shared/logo.png', docFiles: [docPath], root },
      deps
    )
    assert.equal(resParent.status, 'data')
    if (resParent.status === 'data') {
      assert.equal(resParent.mime, 'image/png')
    }

    // 5. Workspace-root leading slash /assets/hero.png
    const resRootRel = await resolveAndReadImage(
      { src: '/assets/hero.png', docFiles: [docPath], root },
      deps
    )
    assert.equal(resRootRel.status, 'data')

    // 6. file:// URL inside allowed root
    const fileUrl = `file://${path.join(root, 'assets', 'hero.png')}`
    const resFileUrl = await resolveAndReadImage({ src: fileUrl, docFiles: [docPath], root }, deps)
    assert.equal(resFileUrl.status, 'data')
  })

  test('blocks symlink escape, traversal outside allowed roots, prefix collision, and .git files', async () => {
    const allowedRoot = await makeTempDir('mdx-sec-root-')
    const siblingPrefixRoot = allowedRoot + '-secret'
    await fs.promises.mkdir(siblingPrefixRoot, { recursive: true })
    tempDirs.push(siblingPrefixRoot)

    const outsideDir = await makeTempDir('mdx-outside-')
    const secretOutsideImg = await writeFixture(path.join(outsideDir, 'secret.png'), Buffer.from('PNG'))
    const siblingSecretImg = await writeFixture(path.join(siblingPrefixRoot, 'leak.png'), Buffer.from('PNG'))
    await writeFixture(path.join(allowedRoot, '.git', 'internal.png'), Buffer.from('PNG'))
    const docPath = await writeFixture(path.join(allowedRoot, 'doc.mdx'), '# Sec\n')

    // Create symlinks inside allowedRoot pointing outside and into .git
    await fs.promises.symlink(secretOutsideImg, path.join(allowedRoot, 'escape-link.png'))
    await fs.promises.symlink(
      path.join(allowedRoot, '.git', 'internal.png'),
      path.join(allowedRoot, 'git-link.png')
    )

    const roots = makeRoots({ focused: allowedRoot })
    const deps = {
      roots,
      indexer: new RootFileIndexer(),
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: true
    }

    const resSymlink = await resolveAndReadImage(
      { src: './escape-link.png', docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resSymlink.status, 'missing')

    const resGitDirect = await resolveAndReadImage(
      { src: './.git/internal.png', docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resGitDirect.status, 'missing')

    const resGitLink = await resolveAndReadImage(
      { src: './git-link.png', docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resGitLink.status, 'missing')

    const resTraversal = await resolveAndReadImage(
      { src: `../${path.basename(outsideDir)}/secret.png`, docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resTraversal.status, 'missing')

    const resPrefixCollision = await resolveAndReadImage(
      { src: `file://${siblingSecretImg}`, docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resPrefixCollision.status, 'missing')

    const resNonImage = await resolveAndReadImage(
      { src: './doc.mdx', docFiles: [docPath], root: allowedRoot },
      deps
    )
    assert.equal(resNonImage.status, 'missing')
    if (resNonImage.status === 'missing') {
      assert.equal(resNonImage.reason, 'unsupported')
    }
  })

  test('resolves via suffix-match fallback for unsaved docs with exact directory boundaries and common-folder tie-breaking', async () => {
    const focusedRoot = await makeTempDir('mdx-suffix-focused-')
    const extraRoot = await makeTempDir('mdx-suffix-extra-')

    // Decoy file whose filename ends with "chart.svg" without directory boundary
    await writeFixture(path.join(focusedRoot, 'decoy', 'not-chart.svg'), '<svg id="decoy"/>')

    // Two candidate folders inside extraRoot: archive has only chart.svg, active has chart.svg + companion.svg
    await writeFixture(path.join(extraRoot, 'archive', '図解', 'chart.svg'), '<svg id="archive"/>')
    await writeFixture(path.join(extraRoot, 'deep', 'active', '図解', 'chart.svg'), '<svg id="active"/>')
    await writeFixture(path.join(extraRoot, 'deep', 'active', '図解', 'companion.svg'), '<svg id="companion"/>')

    const roots = makeRoots({ focused: focusedRoot, extra: [extraRoot] })
    const deps = {
      roots,
      indexer: new RootFileIndexer(),
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: true
    }

    // Without hints, shortest path (archive/図解/chart.svg) wins over deep/active/図解/chart.svg
    const resShortest = await resolveAndReadImage({ src: '../../図解/chart.svg', docFiles: [] }, deps)
    assert.equal(resShortest.status, 'data')
    if (resShortest.status === 'data') {
      assert.equal(Buffer.from(resShortest.data, 'base64').toString('utf8'), '<svg id="archive"/>')
    }

    // With sibling hintPaths, common-folder tie-breaker picks deep/active/図解/chart.svg!
    const resWithHints = await resolveAndReadImage(
      {
        src: './図解/chart.svg',
        docFiles: [],
        hintPaths: ['./図解/chart.svg', './図解/companion.svg']
      },
      deps
    )
    assert.equal(resWithHints.status, 'data')
    if (resWithHints.status === 'data') {
      assert.equal(Buffer.from(resWithHints.data, 'base64').toString('utf8'), '<svg id="active"/>')
    }

    // Must not match "not-chart.svg" when asking for "chart.svg" in a root that only has not-chart.svg
    const rootsOnlyDecoy = makeRoots({ focused: focusedRoot })
    const resBoundary = await resolveAndReadImage(
      { src: './chart.svg', docFiles: [] },
      { ...deps, roots: rootsOnlyDecoy }
    )
    assert.equal(resBoundary.status, 'missing')
  })
})

describe('Chunked transfer (>1 MiB image reassembly & etag caching)', () => {
  test('transfers a >1 MiB image in multiple <1 MiB chunks and reassembles byte-for-byte', async () => {
    const root = await makeTempDir('mdx-chunk-')
    const docPath = await writeFixture(path.join(root, 'big.mdx'), '# Big\n')

    // Build a 1.35 MiB deterministic buffer with valid PNG signature
    const totalBytes = 1_415_577 // > 1 MiB, spans 4 chunks of CHUNK_BYTES (384 KiB)
    const original = Buffer.allocUnsafe(totalBytes)
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    for (let i = 0; i < pngSig.length; i++) original[i] = pngSig[i]
    for (let i = pngSig.length; i < totalBytes; i++) {
      original[i] = (i * 31 + 17) & 0xff
    }

    await writeFixture(path.join(root, 'large.png'), original)
    const roots = makeRoots({ focused: root })
    const deps = {
      roots,
      indexer: new RootFileIndexer(),
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: true
    }

    let chunkCalls = 0
    let maxSerializedChunkBytes = 0
    const bridge: ImageWorkerBridge = {
      locate: async () => ({ files: [docPath], root }),
      fetchImage: async (input) => {
        chunkCalls++
        const res: ImageRequestOutput = await resolveAndReadImage(input, deps)
        maxSerializedChunkBytes = Math.max(maxSerializedChunkBytes, JSON.stringify(res).length)
        return res
      }
    }

    const loaded = await fetchImageChunked(bridge, { src: './large.png', docFiles: [docPath], root })
    assert.equal(loaded.status, 'loaded')
    assert.equal(chunkCalls, Math.ceil(totalBytes / CHUNK_BYTES))
    assert.ok(chunkCalls >= 4, `Expected >= 4 chunks, got ${chunkCalls}`)
    assert.ok(
      maxSerializedChunkBytes < 1024 * 1024,
      `Each chunk JSON must stay under 1 MiB, got ${maxSerializedChunkBytes}`
    )

    if (loaded.status === 'loaded') {
      assert.equal(loaded.mime, 'image/png')
      assert.equal(loaded.size, totalBytes)
      assert.equal(Buffer.compare(Buffer.from(loaded.bytes), original), 0)

      // Subsequent request with same etag returns 'unchanged' in 1 call
      const before = chunkCalls
      const unchanged = await fetchImageChunked(
        bridge,
        { src: './large.png', docFiles: [docPath], root },
        loaded.etag
      )
      assert.equal(unchanged.status, 'unchanged')
      assert.equal(chunkCalls, before + 1)
    }
  })

  test('decodeBase64ChunksToBytes rejects mismatched size', () => {
    const b1 = Buffer.from('hello ').toString('base64')
    const b2 = Buffer.from('world').toString('base64')
    const joined = decodeBase64ChunksToBytes([b1, b2], 11)
    assert.equal(Buffer.from(joined).toString('utf8'), 'hello world')
    assert.throws(() => decodeBase64ChunksToBytes([b1, b2], 99))
  })
})

describe('Remote image SSRF guard & caching', () => {
  test('blocks loopback, private, link-local, multicast, IPv6 private, credentials, and non-http schemes', () => {
    const blockedUrls = [
      'http://localhost/img.png',
      'http://api.localhost/img.png',
      'http://printer.local/img.png',
      'http://metadata.internal/img.png',
      'http://127.0.0.1/img.png',
      'http://127.0.1.1:8080/img.png',
      'http://10.0.0.1/img.png',
      'http://172.16.0.1/img.png',
      'http://172.31.255.254/img.png',
      'http://192.168.1.1/img.png',
      'http://169.254.169.254/latest/meta-data',
      'http://100.64.0.1/img.png',
      'http://0.0.0.0/img.png',
      'http://224.0.0.1/img.png',
      'http://[::1]/img.png',
      'http://[::ffff:127.0.0.1]/img.png',
      'http://[::ffff:10.0.0.1]/img.png',
      'http://[fc00::1]/img.png',
      'http://[fd12:3456::1]/img.png',
      'http://[fe80::1]/img.png',
      'https://user:pass@example.com/img.png',
      'https://token@example.com/img.png',
      'ftp://example.com/img.png',
      'file:///etc/passwd'
    ]
    for (const u of blockedUrls) {
      assert.equal(validateRemoteUrl(u).ok, false, `Expected URL to be blocked: ${u}`)
    }

    assert.equal(validateRemoteUrl('https://cdn.example.com/image.png').ok, true)
    assert.equal(isBlockedIp('93.184.216.34'), false)
    assert.equal(isBlockedIp('2606:2800:220:1:248:1893:25c8:1946'), false)
    assert.equal(isBlockedIp('::ffff:7f00:1'), true)
  })

  test('blocks DNS resolving to private IP and blocks redirects to private IP', async () => {
    // 1. DNS returns private IP
    const fetcherPrivateDns = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '10.0.0.8', family: 4 }],
      transport: async () => {
        throw new Error('Transport must not be called for blocked DNS')
      }
    })
    const resDns = await fetcherPrivateDns.fetch('https://rebind.example/a.png')
    assert.equal(resDns.ok, false)
    if (!resDns.ok) assert.equal(resDns.reason, 'blocked')

    // 2. Public initial host redirects to 169.254.169.254
    let calls = 0
    const fetcherRedirectBlocked = new RemoteImageFetcher({
      dnsLookup: async (host) =>
        host === 'public.example'
          ? [{ address: '93.184.216.34', family: 4 }]
          : [{ address: '169.254.169.254', family: 4 }],
      transport: async (req: TransportRequest): Promise<TransportResponse> => {
        calls++
        assert.equal(req.url.hostname, 'public.example')
        return {
          statusCode: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data' },
          body: Buffer.alloc(0)
        }
      }
    })
    const resRedir = await fetcherRedirectBlocked.fetch('https://public.example/img.png')
    assert.equal(resRedir.ok, false)
    if (!resRedir.ok) assert.equal(resRedir.reason, 'blocked')
    assert.equal(calls, 1)
  })

  test('allows mocked valid remote image with redirect, caches across multi-chunk reads, and honors loadRemoteImages=false', async () => {
    const bigRemoteBody = Buffer.alloc(CHUNK_BYTES + 1024, 0x42)
    bigRemoteBody[0] = 0x89
    bigRemoteBody[1] = 0x50
    bigRemoteBody[2] = 0x4e
    bigRemoteBody[3] = 0x47

    let transportCalls = 0
    const fetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: async (req: TransportRequest): Promise<TransportResponse> => {
        transportCalls++
        if (req.url.pathname === '/redirect.png') {
          return {
            statusCode: 302,
            headers: { location: 'https://cdn.example.com/final.png' },
            body: Buffer.alloc(0)
          }
        }
        return {
          statusCode: 200,
          headers: { 'content-type': 'image/png', etag: '"v1"' },
          body: bigRemoteBody
        }
      }
    })

    const roots = makeRoots({})
    const indexer = new RootFileIndexer()

    // loadRemoteImages = false returns remote-disabled without touching network
    const disabledRes = await resolveAndReadImage(
      { src: 'https://example.com/redirect.png' },
      { roots, indexer, remoteFetcher: fetcher, loadRemoteImages: false }
    )
    assert.equal(disabledRes.status, 'missing')
    if (disabledRes.status === 'missing') {
      assert.equal(disabledRes.reason, 'remote-disabled')
    }
    assert.equal(transportCalls, 0)

    // loadRemoteImages = true downloads once (2 transport hops: redirect + final) and serves both chunks from cache!
    const deps = { roots, indexer, remoteFetcher: fetcher, loadRemoteImages: true }
    const bridge: ImageWorkerBridge = {
      locate: async () => ({ files: [], root: null }),
      fetchImage: async (input) => resolveAndReadImage(input, deps)
    }
    const fetched = await fetchImageChunked(bridge, { src: 'https://example.com/redirect.png' })
    assert.equal(fetched.status, 'loaded')
    assert.equal(transportCalls, 2)
    if (fetched.status === 'loaded') {
      assert.equal(fetched.mime, 'image/png')
      assert.equal(Buffer.compare(Buffer.from(fetched.bytes), bigRemoteBody), 0)
    }

    // Rejects >5 redirects
    const loopFetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: async (req: TransportRequest): Promise<TransportResponse> => ({
        statusCode: 302,
        headers: { location: `https://example.com/hop-${req.url.pathname.length}.png` },
        body: Buffer.alloc(0)
      })
    })
    const tooManyRedirects = await loopFetcher.fetch('https://example.com/start.png')
    assert.equal(tooManyRedirects.ok, false)
    if (!tooManyRedirects.ok) assert.equal(tooManyRedirects.reason, 'fetch-error')

    // Rejects non-image Content-Type (text/html)
    const htmlFetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: async () => ({
        statusCode: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
        body: Buffer.from('<html><body>not an image</body></html>')
      })
    })
    const htmlRes = await htmlFetcher.fetch('https://example.com/page.png')
    assert.equal(htmlRes.ok, false)
    if (!htmlRes.ok) assert.equal(htmlRes.reason, 'unsupported')

    // Rejects images over MAX_IMAGE_BYTES
    const oversizedFetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      maxBytes: 128,
      transport: async () => ({
        statusCode: 200,
        headers: { 'content-type': 'image/png' },
        body: Buffer.alloc(256)
      })
    })
    const tooLarge = await oversizedFetcher.fetch('https://example.com/huge.png')
    assert.equal(tooLarge.ok, false)
    if (!tooLarge.ok) assert.equal(tooLarge.reason, 'too-large')
    assert.ok(MAX_IMAGE_BYTES === 24 * 1024 * 1024)
  })
})

describe('Remote image transfers download once within the memory limit', () => {
  const IMAGE_BYTES = 2 * CHUNK_BYTES + 1000 // three chunks

  const urlOf = (name: string): string => `https://example.com/${name}.png`

  /** Each path is served as `IMAGE_BYTES` of a value derived from its name and `version.current`. */
  function setup(options: RemoteFetcherOptions = {}) {
    const requests: string[] = []
    const version = { current: 0 }
    const bodyOf = (pathname: string): Buffer =>
      Buffer.alloc(IMAGE_BYTES, `${pathname}#${version.current}`)
    const fetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: async (req) => {
        requests.push(req.url.pathname)
        const body = bodyOf(req.url.pathname)
        return { statusCode: 200, headers: { 'content-type': 'image/png' }, body }
      },
      maxBytes: IMAGE_BYTES,
      ...options
    })
    const deps = {
      roots: makeRoots({}),
      indexer: new RootFileIndexer(),
      remoteFetcher: fetcher,
      loadRemoteImages: true
    }
    const bridge: ImageWorkerBridge = {
      locate: async () => ({ files: [], root: null }),
      fetchImage: (input) => resolveAndReadImage(input, deps)
    }
    const load = async (name: string): Promise<void> => {
      const expected = bodyOf(`/${name}.png`)
      const res = await fetchImageChunked(bridge, { src: urlOf(name) })
      assert.equal(res.status, 'loaded')
      if (res.status === 'loaded') assert.equal(Buffer.compare(Buffer.from(res.bytes), expected), 0)
    }
    return { fetcher, bridge, requests, version, load }
  }

  test('concurrent images larger than the cache are each downloaded once', async () => {
    const { requests, load } = setup({
      cacheMaxBytes: IMAGE_BYTES / 2,
      memoryMaxBytes: 2 * IMAGE_BYTES
    })
    // "a" is loaded by two previews at once
    await Promise.all(['a', 'a', 'b', 'c', 'd', 'e', 'f'].map(load))
    assert.deepEqual([...requests].sort(), ['/a.png', '/b.png', '/c.png', '/d.png', '/e.png', '/f.png'])
  })

  test('abandoned transfers give their memory back to waiting downloads', async () => {
    const { bridge, requests, load } = setup({
      cacheMaxBytes: IMAGE_BYTES,
      memoryMaxBytes: 2 * IMAGE_BYTES,
      transferIdleMs: 30
    })
    for (const name of ['gone1', 'gone2']) {
      const first = await bridge.fetchImage({ src: urlOf(name) })
      assert.equal(first.status, 'data')
    }
    await Promise.all(['a', 'b', 'c'].map(load))
    assert.deepEqual([...requests].sort(), ['/a.png', '/b.png', '/c.png', '/gone1.png', '/gone2.png'])
  })

  test('expiry or a cache clear mid-transfer keeps the started version; the next transfer refetches', async () => {
    // Negative TTL: every entry has expired by the time its second chunk is requested
    const expired = setup({ cacheTtlMs: -1 })
    await expired.load('a')
    assert.equal(expired.requests.length, 1)
    expired.version.current++
    await expired.load('a')
    assert.equal(expired.requests.length, 2)

    const cleared = setup()
    const clearingBridge: ImageWorkerBridge = {
      ...cleared.bridge,
      fetchImage: async (input) => {
        const chunk = await cleared.bridge.fetchImage(input)
        if (!input.offset) cleared.fetcher.clearCache()
        return chunk
      }
    }
    const res = await fetchImageChunked(clearingBridge, { src: urlOf('a') })
    assert.equal(res.status, 'loaded')
    assert.equal(cleared.requests.length, 1)
    cleared.version.current++
    await cleared.load('a')
    assert.equal(cleared.requests.length, 2)
  })

  test('a transfer restarts on the new version when another preview refetched the image', async () => {
    const { bridge, requests, version, load } = setup({ cacheTtlMs: 20 })
    let interrupted = false
    const res = await fetchImageChunked(
      {
        ...bridge,
        fetchImage: async (input) => {
          if (input.offset && !interrupted) {
            interrupted = true
            await new Promise((resolve) => setTimeout(resolve, 40))
            version.current++
            await load('a')
          }
          return bridge.fetchImage(input)
        }
      },
      { src: urlOf('a') }
    )
    assert.equal(res.status, 'loaded')
    if (res.status === 'loaded') {
      assert.equal(Buffer.compare(Buffer.from(res.bytes), Buffer.alloc(IMAGE_BYTES, '/a.png#1')), 0)
    }
    assert.equal(requests.length, 2)
  })

  test('failed downloads release the memory they reserved', async () => {
    let failing = true
    const { load, fetcher } = setup({
      memoryMaxBytes: IMAGE_BYTES,
      transport: async (req) => {
        await req.reserve(IMAGE_BYTES)
        if (failing) throw new Error('socket hang up')
        return {
          statusCode: 200,
          headers: { 'content-type': 'image/png' },
          body: Buffer.alloc(IMAGE_BYTES, `${req.url.pathname}#0`)
        }
      }
    })
    for (let i = 0; i < 3; i++) {
      const outcome = await fetcher.fetch(urlOf('a'))
      assert.equal(outcome.ok, false)
    }
    failing = false
    await load('a')
  })

  test('the default transport waits for memory before reading a body, without using up its timeout', async () => {
    const server = http.createServer((_req: http.IncomingMessage, res: http.ServerResponse) => {
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': IMAGE_BYTES })
      res.end(Buffer.alloc(IMAGE_BYTES, 1))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const fetcher = new RemoteImageFetcher({
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      transport: (req) =>
        defaultHttpTransport({
          ...req,
          url: new URL(`http://example.com:${port}${req.url.pathname}`),
          resolvedAddress: { address: '127.0.0.1', family: 4 }
        }),
      timeoutMs: 1000,
      maxBytes: IMAGE_BYTES,
      memoryMaxBytes: IMAGE_BYTES
    })
    try {
      const first = await fetcher.fetch(urlOf('first'))
      assert.ok(first.ok)
      let settled = false
      const second = fetcher.fetch(urlOf('second')).finally(() => {
        settled = true
      })
      await new Promise((resolve) => setTimeout(resolve, 1300))
      assert.equal(settled, false)
      if (first.ok) fetcher.endTransfer(first.entry)
      const outcome = await second
      assert.ok(outcome.ok && outcome.entry.bytes.length === IMAGE_BYTES)
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })
})

describe('Worker mount integration via orca/testing', () => {
  test('activates cleanly, locates document via workspace APIs, serves images, and respects settings', async () => {
    const wsDir = await makeTempDir('mdx-ws-')
    const extraDir = await makeTempDir('mdx-extra-')

    const docContent = '# Integration\n\n![Chart](./図解/chart.svg)\n'
    const docPath = await writeFixture(path.join(wsDir, 'docs', 'post.mdx'), docContent)
    const svgContent = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>'
    await writeFixture(path.join(wsDir, 'docs', '図解', 'chart.svg'), svgContent)
    await writeFixture(path.join(extraDir, 'external-diagram.svg'), '<svg id="extra"/>')

    const host = mockHost({
      capabilities: ['workspace:read', 'settings:own', 'storage:own'],
      settings: {
        extraFolders: extraDir,
        loadRemoteImages: false
      },
      results: {
        'workspace.readContext': {
          workspaceId: 'ws-1',
          branch: 'main',
          displayName: 'demo',
          terminals: []
        },
        'workspace.list': {
          workspaces: [
            {
              id: 'ws-1',
              kind: 'worktree',
              name: 'demo',
              path: wsDir,
              branch: 'main',
              hostId: 'local'
            },
            {
              id: 'ws-remote',
              kind: 'worktree',
              name: 'remote',
              path: '/srv/remote',
              branch: 'main',
              hostId: 'ssh:prod'
            }
          ],
          truncated: false
        },
        'project.list': {
          projects: [],
          truncated: false
        }
      }
    })

    const worker = await mountWorker(workerModule, { host })
    try {
      const located = await worker.request('mdx.locate', {
        fingerprint: computeDocumentFingerprint(docContent)
      })
      assert.deepEqual(located, { files: [docPath], root: wsDir })

      // Local relative Japanese SVG
      const imgRes = await worker.request('mdx.image', {
        src: './図解/chart.svg',
        docFiles: located.files,
        root: located.root
      })
      assert.equal(imgRes.status, 'data')
      if (imgRes.status === 'data') {
        assert.equal(imgRes.mime, 'image/svg+xml')
        assert.equal(Buffer.from(imgRes.data, 'base64').toString('utf8'), svgContent)
      }

      // Suffix fallback into extraFolders
      const extraImg = await worker.request('mdx.image', {
        src: './external-diagram.svg',
        docFiles: []
      })
      assert.equal(extraImg.status, 'data')
      if (extraImg.status === 'data') {
        assert.equal(Buffer.from(extraImg.data, 'base64').toString('utf8'), '<svg id="extra"/>')
      }

      // Remote image disabled by setting
      const remoteDisabled = await worker.request('mdx.image', {
        src: 'https://example.com/pic.png'
      })
      assert.equal(remoteDisabled.status, 'missing')
      if (remoteDisabled.status === 'missing') {
        assert.equal(remoteDisabled.reason, 'remote-disabled')
      }

      assert.deepEqual(worker.refusals, [])
    } finally {
      await worker.deactivate()
    }
  })
})

describe('Cross-platform Windows/POSIX paths, dynamic scope boundaries, Stage 0 & MRU', () => {
  test('handles Windows drive paths, backslashes, CRLF, and case-insensitive containment', () => {
    // Windows parseExtraFolders
    const parsedWin = parseExtraFolders(
      '~\\Documents\\ProjectDocs, "C:\\Projects\\Docs"\r\nD:\\Notes\\MDX',
      'C:\\Users\\alice',
      path.win32
    )
    assert.deepEqual(parsedWin, [
      'C:\\Users\\alice\\Documents\\ProjectDocs',
      'C:\\Projects\\Docs',
      'D:\\Notes\\MDX'
    ])

    // Windows containment (case-insensitive & separator-normalized, prefix collision blocked)
    assert.equal(
      isPathInsideRoot(
        'c:\\Users\\Alice\\Documents\\ProjectDocs\\図解\\a.svg',
        'C:\\Users\\alice\\Documents\\ProjectDocs',
        true
      ),
      true
    )
    assert.equal(
      isPathInsideRoot(
        'C:\\Users\\alice\\Documents\\ProjectDocs-secret\\a.svg',
        'C:\\Users\\alice\\Documents\\ProjectDocs',
        true
      ),
      false
    )

    // Sensitive directory segments blocked on both POSIX and Windows
    assert.equal(hasSensitiveSegment('C:\\Users\\alice\\.ssh\\id_rsa.png'), true)
    assert.equal(hasSensitiveSegment('/Users/alice/.aws/creds.png'), true)
    assert.equal(hasSensitiveSegment('/Users/alice/.gnupg/key.svg'), true)
    assert.equal(hasSensitiveSegment('/Users/alice/repo/.git/logo.png'), true)
    assert.equal(hasSensitiveSegment('/Users/alice/Documents/ProjectDocs/図解/a.svg'), false)

    // Bounded computeDocumentScopeRoot (Windows & POSIX): never climbs into ~/Documents, ~/, or fsRoot
    assert.equal(
      computeDocumentScopeRoot(
        'C:\\Users\\alice\\Documents\\ProjectDocs\\03_docs\\guide.mdx',
        { homedir: 'C:\\Users\\alice', tmpdir: 'C:\\Temp', pathApi: path.win32, caseInsensitive: true }
      ),
      'C:\\Users\\alice\\Documents\\ProjectDocs'
    )
    assert.equal(
      computeDocumentScopeRoot(
        '/Users/alice/Documents/ProjectDocs/03_notes/guide.mdx',
        { homedir: '/Users/alice', tmpdir: '/tmp', pathApi: path.posix, caseInsensitive: false }
      ),
      '/Users/alice/Documents/ProjectDocs'
    )
    // Max 3 parent levels above docDir
    assert.equal(
      computeDocumentScopeRoot(
        '/Users/alice/Documents/ProjectDocs/a/b/c/d/deep.mdx',
        { homedir: '/Users/alice', tmpdir: '/tmp', pathApi: path.posix, caseInsensitive: false }
      ),
      '/Users/alice/Documents/ProjectDocs/a'
    )
    // Refuses homedir root and filesystem root
    assert.equal(
      computeDocumentScopeRoot('/Users/alice/root.mdx', {
        homedir: '/Users/alice',
        tmpdir: '/tmp',
        pathApi: path.posix,
        caseInsensitive: false
      }),
      null
    )
    assert.equal(
      computeDocumentScopeRoot('C:\\root.mdx', {
        homedir: 'C:\\Users\\alice',
        tmpdir: 'C:\\Temp',
        pathApi: path.win32,
        caseInsensitive: true
      }),
      null
    )
  })

  test('resolves backslash relative image paths (..\\img.png, 図解\\a.svg) cross-platform', async () => {
    const root = await makeTempDir('mdx-winrel-')
    const docPath = await writeFixture(path.join(root, 'sub', 'guide.mdx'), '# Win\n')
    await writeFixture(path.join(root, 'sub', '図解', 'a.svg'), '<svg id="sub"/>')
    await writeFixture(path.join(root, 'img.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))

    const roots = makeRoots({ focused: root })
    const deps = {
      roots,
      indexer: new RootFileIndexer(),
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: true
    }

    const resSub = await resolveAndReadImage({ src: '図解\\a.svg', docFiles: [docPath], root }, deps)
    assert.equal(resSub.status, 'data')
    const resUp = await resolveAndReadImage({ src: '..\\img.png', docFiles: [docPath], root }, deps)
    assert.equal(resUp.status, 'data')
  })

  test('Stage 0 verifies open tabs (isActive priority), authorizes bounded scope, and falls back silently when unavailable', async () => {
    const fakeHome = await makeTempDir('mdx-s0-home-')
    const notesDir = path.join(fakeHome, 'Documents', 'ProjectDocs', '03_docs')
    const otherDir = path.join(fakeHome, 'Documents', 'OtherProj')

    const content = '# Unregistered Doc\n\n![Chart](./図解/chart.svg)\n'
    const notesDoc = await writeFixture(path.join(notesDir, 'guide.mdx'), content)
    const otherDoc = await writeFixture(path.join(otherDir, 'copy.mdx'), content)
    await writeFixture(path.join(notesDir, '図解', 'chart.svg'), '<svg id="notes"/>')
    // Secret outside ProjectDocs (in Documents/Secret) must remain blocked!
    await writeFixture(path.join(fakeHome, 'Documents', 'Secret', 'leak.png'), Buffer.from('PNG'))

    // Payload parser puts isActive first and ignores non-doc paths
    const extracted = extractOpenTabsFromPayload({
      tabs: [
        { filePath: otherDoc, isActive: false },
        { filePath: path.join(notesDir, '図解', 'chart.svg'), isActive: true },
        { filePath: notesDoc, isActive: true }
      ]
    })
    assert.equal(extracted.length, 2)
    assert.equal(extracted[0].filePath, notesDoc)
    assert.equal(extracted[0].isActive, true)

    // Mock host exposing session.tabs.listAll
    const mockTabHost = {
      host: {
        has: (m: string) => m === 'session.tabs.listAll',
        call: async () => ({
          tabs: [
            { filePath: otherDoc, isActive: false },
            { filePath: notesDoc, isActive: true }
          ]
        })
      }
    } as unknown as Parameters<typeof locateViaOpenTabs>[1]

    const fp = computeDocumentFingerprint(content)
    const dynamicScopes = new DynamicScopeRegistry()
    const memStorage = new Map<string, unknown>()
    const mruStore = new RecentDirectoriesStore({
      get: async (k) => (memStorage.get(k) ?? null) as never,
      set: async (k, v) => {
        memStorage.set(k, v)
      }
    })

    const emptyRoots = makeRoots({})
    const located = await locateDocumentByFingerprint(fp, emptyRoots, new RootFileIndexer(), {
      orca: mockTabHost,
      mruStore,
      dynamicScopes,
      homedir: fakeHome,
      enableBroadDiscovery: false
    })

    const expectedScope = path.join(fakeHome, 'Documents', 'ProjectDocs')
    assert.equal(located.files[0], notesDoc)
    assert.equal(located.root, expectedScope)
    assert.ok(dynamicScopes.list().includes(expectedScope))
    assert.ok(Array.isArray(memStorage.get(MRU_STORAGE_KEY)))

    // Image inside ProjectDocs resolves automatically with Extra folders empty!
    const deps = {
      roots: emptyRoots,
      indexer: new RootFileIndexer(),
      remoteFetcher: new RemoteImageFetcher(),
      loadRemoteImages: true,
      dynamicScopes: dynamicScopes.list(),
      mruEntries: await mruStore.list(),
      homedir: fakeHome
    }
    const okSvg = await resolveAndReadImage(
      { src: './図解/chart.svg', docFiles: located.files, root: located.root },
      deps
    )
    assert.equal(okSvg.status, 'data')

    // Traversal into sibling Documents/Secret is strictly blocked by bounded scope!
    const blockedSibling = await resolveAndReadImage(
      { src: '../../Secret/leak.png', docFiles: located.files, root: located.root },
      deps
    )
    assert.equal(blockedSibling.status, 'missing')

    // Fallback safety: host throwing / missing session.tabs.listAll never throws
    const brokenHost = {
      host: {
        has: () => true,
        call: async () => {
          throw new Error('not_permitted')
        }
      }
    } as unknown as Parameters<typeof locateViaOpenTabs>[1]
    const fallbackRes = await locateViaOpenTabs(fp, brokenHost, { homedir: fakeHome })
    assert.deepEqual(fallbackRes.matches, [])
  })

  test('Stage 1d broad discovery locates unregistered folder without Extra folders and MRU enables attachment-copy fallback', async () => {
    const fakeHome = await makeTempDir('mdx-broad-home-')
    const docsRoot = path.join(fakeHome, 'Documents')
    const notesDir = path.join(docsRoot, 'ProjectDocs', '03_ドキュメント')

    const content = '# Sample Report\n\n![Graph](./図解/01_サンプル図解.svg)\n'
    const notesDoc = await writeFixture(path.join(notesDir, '01_overview.mdx'), content)
    const svgText = '<svg xmlns="http://www.w3.org/2000/svg"><text>OK</text></svg>'
    await writeFixture(path.join(notesDir, '図解', '01_サンプル図解.svg'), svgText)

    const memStorage = new Map<string, unknown>()
    const storageApi = {
      get: async (k: string) => (memStorage.get(k) ?? null) as never,
      set: async (k: string, v: unknown) => {
        memStorage.set(k, v)
      }
    }
    const mruStore = new RecentDirectoriesStore(storageApi)
    const dynamicScopes = new DynamicScopeRegistry()
    const roots = makeRoots({ broadDiscovery: [docsRoot] })

    // 1. First open: Extra folders is empty, project is unregistered -> Stage 1d finds it!
    const located = await locateDocumentByFingerprint(
      computeDocumentFingerprint(content),
      roots,
      new RootFileIndexer({ homedir: fakeHome }),
      { mruStore, dynamicScopes, homedir: fakeHome }
    )
    assert.deepEqual(located.files, [notesDoc])
    assert.equal(located.root, path.join(docsRoot, 'ProjectDocs'))

    // 2. Simulate restart: fresh MRU store reads persisted storage:own; attachment copy has no docFiles!
    const restartedMru = new RecentDirectoriesStore(storageApi)
    const mruEntries = await restartedMru.list()
    assert.equal(mruEntries.length, 1)
    assert.equal(mruEntries[0].dir, notesDir)

    const attachmentImg = await resolveAndReadImage(
      { src: './図解/01_サンプル図解.svg', docFiles: [] },
      {
        roots: makeRoots({}),
        indexer: new RootFileIndexer({ homedir: fakeHome }),
        remoteFetcher: new RemoteImageFetcher(),
        loadRemoteImages: true,
        mruEntries,
        homedir: fakeHome
      }
    )
    assert.equal(attachmentImg.status, 'data')
    if (attachmentImg.status === 'data') {
      assert.equal(Buffer.from(attachmentImg.data, 'base64').toString('utf8'), svgText)
    }
  })
})
