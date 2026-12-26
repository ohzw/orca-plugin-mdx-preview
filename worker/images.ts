import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CHUNK_BYTES,
  MAX_IMAGE_BYTES,
  type ImageRequestInput,
  type ImageRequestOutput
} from '../shared/protocol'
import {
  isBroadOrHomeRoot,
  type IndexedImageFile,
  type RootFileIndexer,
  type RootIndex
} from './indexer'
import type { MruDirectoryEntry } from './mru'
import type { RemoteImageFetcher } from './remote'
import type { AllowedRoot, DiscoveredRoots } from './roots'
import {
  getImageMimeForPath,
  isAbsoluteCrossPlatform,
  isAllowedImagePath,
  isWindowsDrivePath,
  resolvePathWithUnicodeFallback,
  stripQueryHashAndDecode,
  validateContainedFile
} from './security'

export interface ResolveImageDeps {
  roots: DiscoveredRoots
  indexer: RootFileIndexer
  remoteFetcher: RemoteImageFetcher
  loadRemoteImages: boolean
  /** Worker-verified dynamic scope roots from Stage 0 / Stage 1d. */
  dynamicScopes?: readonly string[]
  /** Worker-verified MRU recent directories from `storage:own`. */
  mruEntries?: readonly MruDirectoryEntry[]
  homedir?: string
}

function normalizeOffset(rawOffset: unknown): number {
  if (typeof rawOffset !== 'number' || !Number.isFinite(rawOffset) || rawOffset < 0) {
    return 0
  }
  return Math.floor(rawOffset)
}

function normalizeSuffixNfc(rawPath: string): string {
  const cleaned = stripQueryHashAndDecode(rawPath)
  const segments = cleaned
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s.length > 0 && s !== '.' && s !== '..')
  return segments.join('/').normalize('NFC')
}

function parseFileUrlToLocalPath(rawSrc: string): string | null {
  try {
    const parsed = new URL(rawSrc)
    if (parsed.protocol !== 'file:') return null
    const host = parsed.hostname.toLowerCase()
    if (host && host !== 'localhost') return null
    return fileURLToPath(parsed)
  } catch {
    const stripped = rawSrc.replace(/^file:\/\//i, '')
    const withoutHost = stripped.startsWith('localhost/')
      ? stripped.slice('localhost'.length)
      : stripped
    if (!withoutHost.startsWith('/') && !isWindowsDrivePath(withoutHost)) return null
    return stripQueryHashAndDecode(withoutHost)
  }
}

function matchesDirectoryBoundarySuffix(relPosix: string, suffix: string): boolean {
  return relPosix === suffix || relPosix.endsWith('/' + suffix)
}

function computeCommonFolderScore(
  candidate: IndexedImageFile,
  suffixNfc: string,
  hintSuffixes: string[],
  rootImageSet: Set<string>
): number {
  if (hintSuffixes.length === 0) return 0
  const basePrefixLen = candidate.relPosixNfc.length - suffixNfc.length
  const basePrefix =
    basePrefixLen > 0 ? candidate.relPosixNfc.slice(0, basePrefixLen).replace(/\/+$/, '') : ''

  let score = 0
  for (const hint of hintSuffixes) {
    if (!hint || hint === suffixNfc) continue
    const expected = basePrefix ? `${basePrefix}/${hint}` : hint
    if (rootImageSet.has(expected)) {
      score += 2
    } else if (basePrefix) {
      const parentDir = path.posix.dirname(candidate.relPosixNfc)
      const hintBase = path.posix.basename(hint)
      if (parentDir !== '.' && rootImageSet.has(`${parentDir}/${hintBase}`)) {
        score += 1
      }
    }
  }
  return score
}

function collectAllowedCanonicalRoots(deps: ResolveImageDeps): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (p: string | null | undefined): void => {
    if (!p || seen.has(p)) return
    seen.add(p)
    out.push(p)
  }

  for (const p of deps.roots.canonicalPaths) add(p)
  for (const p of deps.dynamicScopes ?? []) add(p)
  for (const m of deps.mruEntries ?? []) {
    add(m.scopeRoot)
    add(m.dir)
  }
  return out
}

async function resolveBySuffixFallback(
  decodedPath: string,
  locatedRoot: string | null,
  input: ImageRequestInput,
  deps: ResolveImageDeps,
  allowedCanonicalRoots: readonly string[]
): Promise<{ realPath: string; root: string } | null> {
  const suffixNfc = normalizeSuffixNfc(decodedPath)
  if (!suffixNfc) return null
  const suffixNfcLower = suffixNfc.toLowerCase()
  const homedir = deps.homedir ?? os.homedir()

  const hintSuffixes = (input.hintPaths ?? [])
    .filter((h) => typeof h === 'string' && !/^https?:\/\//i.test(h))
    .map((h) => normalizeSuffixNfc(h))
    .filter((h) => h.length > 0)

  const highTierPaths: string[] = []
  const lowTierPaths: string[] = []
  const seen = new Set<string>()

  const pushUnique = (target: string[], p: string | null | undefined): void => {
    if (!p || seen.has(p) || isBroadOrHomeRoot(p, homedir)) return
    seen.add(p)
    target.push(p)
  }

  // High-priority suffix fallback tier: locatedRoot -> focused -> extraFolders -> dynamicScopes -> MRU dirs
  pushUnique(highTierPaths, locatedRoot)
  for (const r of deps.roots.suffixOrder) {
    if (r.tier === 'focused' || r.tier === 'extra') {
      pushUnique(highTierPaths, r.path)
    }
  }
  // Registered roots that the document or the user points at. A failed search does not delay finding files in
  // these. The scope of an unregistered document is left out: it can be the parent of every project.
  const nearPaths = highTierPaths.filter((p) => deps.roots.canonicalPaths.includes(p))
  for (const s of deps.dynamicScopes ?? []) {
    pushUnique(highTierPaths, s)
  }
  for (const m of deps.mruEntries ?? []) {
    pushUnique(highTierPaths, m.dir)
    pushUnique(highTierPaths, m.scopeRoot)
  }

  // Low-priority tier: other registered non-home workspaces/projects
  for (const r of deps.roots.suffixOrder) {
    if (r.tier === 'other') {
      pushUnique(lowTierPaths, r.path)
    }
  }

  const searchTier = async (tierRoots: readonly string[]): Promise<{ realPath: string; root: string } | null> => {
    if (tierRoots.length === 0) return null

    const exactCandidates: { img: IndexedImageFile; index: RootIndex; priorityRank: number }[] = []
    const ciCandidates: { img: IndexedImageFile; index: RootIndex; priorityRank: number }[] = []

    for (let rank = 0; rank < tierRoots.length; rank++) {
      const rootDir = tierRoots[rank]
      const idx = await deps.indexer.getIndex(rootDir)
      for (const img of idx.images) {
        if (matchesDirectoryBoundarySuffix(img.relPosixNfc, suffixNfc)) {
          exactCandidates.push({ img, index: idx, priorityRank: rank })
        } else if (matchesDirectoryBoundarySuffix(img.relPosixNfcLower, suffixNfcLower)) {
          ciCandidates.push({ img, index: idx, priorityRank: rank })
        }
      }
    }

    const pool = exactCandidates.length > 0 ? exactCandidates : ciCandidates
    if (pool.length === 0) return null

    const rootSets = new Map<string, Set<string>>()
    if (hintSuffixes.length > 0 && pool.length > 1) {
      for (const item of pool) {
        if (!rootSets.has(item.index.root)) {
          rootSets.set(item.index.root, new Set(item.index.images.map((i) => i.relPosixNfc)))
        }
      }
    }

    const scored = pool.map((item) => {
      const rootSet = rootSets.get(item.index.root)
      const folderScore = rootSet
        ? computeCommonFolderScore(item.img, suffixNfc, hintSuffixes, rootSet)
        : 0
      return { ...item, folderScore }
    })

    scored.sort((a, b) => {
      if (b.folderScore !== a.folderScore) return b.folderScore - a.folderScore
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank
      if (a.img.relPosixNfc.length !== b.img.relPosixNfc.length) {
        return a.img.relPosixNfc.length - b.img.relPosixNfc.length
      }
      return a.img.relPosixNfc.localeCompare(b.img.relPosixNfc)
    })

    for (const item of scored) {
      const contained = await validateContainedFile(item.img.absPath, allowedCanonicalRoots)
      if (contained) return contained
    }
    return null
  }

  const nearPathsHoldFile = async (): Promise<boolean> => {
    for (const rootDir of nearPaths) {
      const { images } = await deps.indexer.getIndex(rootDir)
      for (const img of images) {
        if (
          matchesDirectoryBoundarySuffix(img.relPosixNfcLower, suffixNfcLower) &&
          (await validateContainedFile(img.absPath, allowedCanonicalRoots))
        ) {
          return true
        }
      }
    }
    return false
  }

  // Everything a failed search depends on, so a new root or a moved document is searched at once.
  // Hashed because the frame controls the length of the link and of the paths.
  const searchKey = createHash('sha256')
    .update(
      JSON.stringify([suffixNfc, locatedRoot, input.docFiles, [...allowedCanonicalRoots].sort()])
    )
    .digest('base64')
  if (deps.indexer.isSearchOnHold(searchKey) && !(await nearPathsHoldFile())) return null

  const found = (await searchTier(highTierPaths)) ?? (await searchTier(lowTierPaths))
  deps.indexer.recordSearch(searchKey, found !== null)
  return found
}

async function resolveLocalImageFile(
  rawSrc: string,
  input: ImageRequestInput,
  deps: ResolveImageDeps
): Promise<{ ok: true; realPath: string; mime: string } | { ok: false; reason: 'not-found' | 'unsupported' }> {
  const trimmed = rawSrc.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  if (!trimmed) return { ok: false, reason: 'not-found' }

  const allowedCanonicalRoots = collectAllowedCanonicalRoots(deps)

  // 1. Handle file:// URLs
  if (/^file:\/\//i.test(trimmed)) {
    const filePath = parseFileUrlToLocalPath(trimmed)
    if (!filePath) return { ok: false, reason: 'not-found' }
    if (!isAllowedImagePath(filePath)) return { ok: false, reason: 'unsupported' }

    const resolved = await resolvePathWithUnicodeFallback(path.parse(filePath).root, filePath)
    if (resolved) {
      const contained = await validateContainedFile(resolved, allowedCanonicalRoots)
      if (contained) {
        const mime = getImageMimeForPath(contained.realPath)
        if (mime) return { ok: true, realPath: contained.realPath, mime }
      }
    }
    return { ok: false, reason: 'not-found' }
  }

  const decodedPath = stripQueryHashAndDecode(trimmed)
  if (!decodedPath) return { ok: false, reason: 'not-found' }
  if (!isAllowedImagePath(decodedPath)) return { ok: false, reason: 'unsupported' }

  const validLocatedRoot =
    typeof input.root === 'string' && allowedCanonicalRoots.includes(input.root) ? input.root : null

  // 2. If absolute filesystem path directly inside an allowed root (POSIX or Windows)
  if (isAbsoluteCrossPlatform(decodedPath)) {
    for (const root of allowedCanonicalRoots) {
      const rel = path.relative(root, decodedPath)
      if (!rel.startsWith('..') && !isAbsoluteCrossPlatform(rel)) {
        const resolved = await resolvePathWithUnicodeFallback(root, rel)
        if (resolved) {
          const contained = await validateContainedFile(resolved, allowedCanonicalRoots)
          if (contained) {
            const mime = getImageMimeForPath(contained.realPath)
            if (mime) return { ok: true, realPath: contained.realPath, mime }
          }
        }
      }
    }
  }

  // 3. Relative to each located document file (for non-leading-slash and non-Windows-drive paths)
  const isLeadingSlash = decodedPath.startsWith('/') && !isWindowsDrivePath(decodedPath)
  if (!isLeadingSlash && !isWindowsDrivePath(decodedPath) && Array.isArray(input.docFiles)) {
    for (const docFile of input.docFiles) {
      if (typeof docFile !== 'string' || !docFile) continue
      const validDoc = await validateContainedFile(docFile, allowedCanonicalRoots)
      if (!validDoc) continue

      const candidate = await resolvePathWithUnicodeFallback(path.dirname(validDoc.realPath), decodedPath)
      if (!candidate) continue

      const contained = await validateContainedFile(candidate, allowedCanonicalRoots)
      if (contained) {
        const mime = getImageMimeForPath(contained.realPath)
        if (mime) return { ok: true, realPath: contained.realPath, mime }
      }
    }
  }

  // 4. For leading `/` workspace-root paths, resolve against located root / focused / dynamic / other roots
  if (isLeadingSlash) {
    const relFromRoot = decodedPath.replace(/^\/+/, '')
    const rootCandidates: string[] = []
    const pushRoot = (p: string | null | undefined): void => {
      if (!p || rootCandidates.includes(p)) return
      rootCandidates.push(p)
    }
    pushRoot(validLocatedRoot)
    pushRoot(deps.roots.focusedRoot)
    for (const s of deps.dynamicScopes ?? []) pushRoot(s)
    for (const r of deps.roots.suffixOrder) pushRoot(r.path)

    for (const rootDir of rootCandidates) {
      const candidate = await resolvePathWithUnicodeFallback(rootDir, relFromRoot)
      if (!candidate) continue
      const contained = await validateContainedFile(candidate, allowedCanonicalRoots)
      if (contained) {
        const mime = getImageMimeForPath(contained.realPath)
        if (mime) return { ok: true, realPath: contained.realPath, mime }
      }
    }
  }

  // 5. Suffix-match fallback across indexed image files (including MRU dirs for unsaved/attached copies)
  const fallback = await resolveBySuffixFallback(
    decodedPath,
    validLocatedRoot,
    input,
    deps,
    allowedCanonicalRoots
  )
  if (fallback) {
    const mime = getImageMimeForPath(fallback.realPath)
    if (mime) return { ok: true, realPath: fallback.realPath, mime }
  }

  return { ok: false, reason: 'not-found' }
}

function serveBufferChunk(
  bytes: Buffer,
  mime: string,
  etag: string,
  offset: number,
  requestEtag?: string
): ImageRequestOutput {
  if (offset === 0 && requestEtag && requestEtag === etag) {
    return { status: 'unchanged', etag }
  }
  if (offset > bytes.length) {
    return { status: 'missing', reason: 'not-found' }
  }
  const end = Math.min(bytes.length, offset + CHUNK_BYTES)
  const slice = bytes.subarray(offset, end)
  return {
    status: 'data',
    mime,
    size: bytes.length,
    etag,
    offset,
    data: slice.toString('base64'),
    done: end >= bytes.length
  }
}

async function readLocalFileChunk(
  realPath: string,
  mime: string,
  offset: number,
  requestEtag?: string
): Promise<ImageRequestOutput> {
  let st: fs.Stats
  try {
    st = await fs.promises.stat(realPath)
  } catch {
    return { status: 'missing', reason: 'not-found' }
  }

  if (!st.isFile()) {
    return { status: 'missing', reason: 'not-found' }
  }
  if (st.size > MAX_IMAGE_BYTES) {
    return {
      status: 'missing',
      reason: 'too-large',
      message: `Image exceeds ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MiB limit`
    }
  }

  const etag = `${Math.trunc(st.mtimeMs)}-${st.size}`
  if (offset === 0 && requestEtag && requestEtag === etag) {
    return { status: 'unchanged', etag }
  }
  if (offset > st.size) {
    return { status: 'missing', reason: 'not-found' }
  }

  const bytesToRead = Math.min(CHUNK_BYTES, st.size - offset)
  if (bytesToRead === 0) {
    return {
      status: 'data',
      mime,
      size: st.size,
      etag,
      offset,
      data: '',
      done: true
    }
  }

  const handle = await fs.promises.open(realPath, 'r')
  try {
    const buffer = Buffer.allocUnsafe(bytesToRead)
    const { bytesRead } = await handle.read(buffer, 0, bytesToRead, offset)
    return {
      status: 'data',
      mime,
      size: st.size,
      etag,
      offset,
      data: buffer.subarray(0, bytesRead).toString('base64'),
      done: offset + bytesRead >= st.size
    }
  } finally {
    await handle.close()
  }
}

export async function resolveAndReadImage(
  input: ImageRequestInput,
  deps: ResolveImageDeps
): Promise<ImageRequestOutput> {
  if (!input || typeof input.src !== 'string' || !input.src.trim()) {
    return { status: 'missing', reason: 'not-found' }
  }

  const src = input.src.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  const offset = normalizeOffset(input.offset)
  const requestEtag = typeof input.etag === 'string' && input.etag ? input.etag : undefined

  // Remote HTTP(S) image pipeline
  if (/^https?:\/\//i.test(src)) {
    if (!deps.loadRemoteImages) {
      return { status: 'missing', reason: 'remote-disabled' }
    }
    const outcome = await deps.remoteFetcher.fetch(src)
    if (!outcome.ok) {
      return {
        status: 'missing',
        reason: outcome.reason,
        message: outcome.message
      }
    }
    return serveBufferChunk(
      outcome.entry.bytes,
      outcome.entry.mime,
      outcome.entry.etag,
      offset,
      requestEtag
    )
  }

  // Reject non-file URI schemes (javascript:, data:, ftp:, etc.) — while preserving Windows drive paths like `C:\...`
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(src)
  if (
    schemeMatch &&
    schemeMatch[1].toLowerCase() !== 'file' &&
    !isWindowsDrivePath(src)
  ) {
    return { status: 'missing', reason: 'blocked', message: `Blocked scheme: ${schemeMatch[1]}:` }
  }

  // Local image pipeline
  const located = await resolveLocalImageFile(src, input, deps)
  if (!located.ok) {
    return { status: 'missing', reason: located.reason }
  }

  return readLocalFileChunk(located.realPath, located.mime, offset, requestEtag)
}
