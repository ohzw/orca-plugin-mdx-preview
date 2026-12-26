import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import {
  computeDocumentFingerprint,
  couldFileSizeMatchFingerprint,
  fingerprintsMatch
} from '../shared/fingerprint'
import type { DocumentFingerprint, DocumentLocation, LocateOutput } from '../shared/protocol'
import { findDocumentInBroadRoots, isBroadOrHomeRoot, type RootFileIndexer } from './indexer'
import type { RecentDirectoriesStore } from './mru'
import { locateViaOpenTabs } from './open-tabs'
import type { DiscoveredRoots, DynamicScopeRegistry } from './roots'
import {
  computeDocumentScopeRoot,
  isDocumentPath,
  isPathInsideRoot,
  validateContainedFile
} from './security'

export const MAX_LOCATE_MATCHES = 8
export const MAX_LOCATE_FILE_BYTES = 16 * 1024 * 1024
const MAX_KNOWN_PATH_LENGTH = 4096

export interface LocateOptions {
  orca?: Pick<OrcaWorkerApi, 'host'>
  mruStore?: RecentDirectoriesStore
  dynamicScopes?: DynamicScopeRegistry
  homedir?: string
  tmpdir?: string
  /** Disable Stage 1d broad user-directory fallback (useful in isolated unit tests). */
  enableBroadDiscovery?: boolean
}

export function isValidFingerprint(fp: unknown): fp is DocumentFingerprint {
  if (!fp || typeof fp !== 'object') return false
  const obj = fp as Record<string, unknown>
  return (
    typeof obj.hash === 'string' &&
    obj.hash.length >= 16 &&
    typeof obj.length === 'number' &&
    Number.isFinite(obj.length) &&
    obj.length >= 0 &&
    typeof obj.bytes === 'number' &&
    Number.isFinite(obj.bytes) &&
    obj.bytes >= 0 &&
    typeof obj.lines === 'number' &&
    Number.isFinite(obj.lines) &&
    obj.lines >= 1
  )
}

async function fileMatchesFingerprint(
  filePath: string,
  fingerprint: DocumentFingerprint
): Promise<boolean> {
  try {
    const st = await fs.promises.stat(filePath)
    if (!st.isFile() || !couldFileSizeMatchFingerprint(st.size, fingerprint)) return false
    const content = await fs.promises.readFile(filePath, 'utf8')
    return fingerprintsMatch(computeDocumentFingerprint(content), fingerprint)
  } catch {
    return false
  }
}

async function findMatchesInRoot(
  rootPath: string,
  fingerprint: DocumentFingerprint,
  canonicalRoots: readonly string[],
  indexer: RootFileIndexer,
  limit: number
): Promise<string[]> {
  const index = await indexer.getIndex(rootPath)
  const matches: string[] = []
  const seen = new Set<string>()

  for (const candidate of index.docs) {
    if (matches.length >= limit) break

    if (!(await fileMatchesFingerprint(candidate, fingerprint))) continue

    const contained = await validateContainedFile(candidate, canonicalRoots)
    if (!contained || seen.has(contained.realPath)) continue

    seen.add(contained.realPath)
    matches.push(contained.realPath)
  }

  return matches
}

async function recordMatchedDirectories(
  files: readonly string[],
  fallbackRoot: string | null,
  options: LocateOptions
): Promise<string | null> {
  const toRecord: { dir: string; scopeRoot: string }[] = []
  let firstScope: string | null = fallbackRoot

  for (const realPath of files) {
    const docDir = path.dirname(realPath)
    const computedScope = computeDocumentScopeRoot(realPath, {
      homedir: options.homedir,
      tmpdir: options.tmpdir
    })
    const effectiveScope = fallbackRoot ?? computedScope
    if (computedScope) {
      options.dynamicScopes?.authorize(computedScope)
    }
    if (effectiveScope) {
      if (firstScope === null) firstScope = effectiveScope
      toRecord.push({ dir: docDir, scopeRoot: effectiveScope })
    }
  }

  if (toRecord.length > 0 && options.mruStore) {
    await options.mruStore.record(toRecord)
  }
  return firstScope
}

function parseKnownLocation(known: unknown): { files: string[]; root: string } | null {
  if (!known || typeof known !== 'object') return null
  const { files, root } = known as Record<string, unknown>
  if (typeof root !== 'string' || !Array.isArray(files)) return null
  if (files.length === 0 || files.length > MAX_LOCATE_MATCHES) return null
  const valid = files.every(
    (f) =>
      typeof f === 'string' &&
      f.length <= MAX_KNOWN_PATH_LENGTH &&
      path.resolve(f) === f &&
      isDocumentPath(f)
  )
  return valid ? { files, root } : null
}

/**
 * Checks the location the frame was last given, without scanning any directory. The frame is
 * untrusted: `known` only counts inside roots the worker allows already, and a match authorizes no new one.
 */
export async function verifyKnownLocation(
  fingerprint: DocumentFingerprint,
  known: DocumentLocation,
  roots: DiscoveredRoots,
  options: LocateOptions = {}
): Promise<LocateOutput> {
  const notFound: LocateOutput = { files: [], root: null }
  const parsed = parseKnownLocation(known)
  if (!parsed || !isValidFingerprint(fingerprint) || fingerprint.bytes > MAX_LOCATE_FILE_BYTES) {
    return notFound
  }

  const scopes = options.dynamicScopes?.list() ?? []
  const allowedRoots = [...roots.canonicalPaths, ...scopes]
  const { root } = parsed
  if (!allowedRoots.includes(root)) return notFound

  const matches: string[] = []
  let existing: string | null = null
  for (const file of parsed.files) {
    // Compare the path text first, so a made-up path outside every root never reaches the disk
    if (!allowedRoots.some((r) => isPathInsideRoot(file, r))) continue
    const contained = await validateContainedFile(file, allowedRoots)
    if (!contained || !isDocumentPath(contained.realPath)) continue
    existing ??= contained.realPath
    if (matches.includes(contained.realPath)) continue
    if (await fileMatchesFingerprint(contained.realPath, fingerprint)) {
      matches.push(contained.realPath)
    }
  }

  if (matches.length > 0) {
    const scope = computeDocumentScopeRoot(matches[0], {
      homedir: options.homedir,
      tmpdir: options.tmpdir
    })
    const authorized = [scope, root].find((s) => s !== null && scopes.includes(s))
    // After a worker restart no scope is authorized yet; only a full search may authorize one
    if (scope && !authorized) return notFound
    // Keeps the scope of a document in use from being evicted
    options.dynamicScopes?.authorize(authorized)
    await options.mruStore?.record(
      matches.map((file) => ({ dir: path.dirname(file), scopeRoot: root }))
    )
    return { files: matches, root }
  }

  if (!existing) return notFound

  // The same document in another worktree of the repository has the same relative path. Checking it
  // here keeps edits to that copy from waiting for the next full search.
  if (isPathInsideRoot(existing, root)) {
    const relative = path.relative(root, existing)
    const homedir = options.homedir ?? os.homedir()
    const copies = await Promise.all(
      roots.locateOrder.map(async (r) => {
        if (r.path === root || r.tier === 'broad-home' || isBroadOrHomeRoot(r.path, homedir)) return null
        const candidate = path.join(r.path, relative)
        if (!(await fileMatchesFingerprint(candidate, fingerprint))) return null
        const contained = await validateContainedFile(candidate, roots.canonicalPaths)
        return contained && { file: contained.realPath, root: r.path }
      })
    )
    const copy = copies.find((c) => c !== null)
    if (copy) {
      await recordMatchedDirectories([copy.file], copy.root, options)
      return { files: [copy.file], root: copy.root }
    }
  }

  return { ...notFound, knownExists: true }
}

export async function locateDocumentByFingerprint(
  fingerprint: DocumentFingerprint,
  roots: DiscoveredRoots,
  indexer: RootFileIndexer,
  options: LocateOptions = {}
): Promise<LocateOutput> {
  if (!isValidFingerprint(fingerprint) || fingerprint.bytes > MAX_LOCATE_FILE_BYTES) {
    return { files: [], root: null }
  }

  const homedir = options.homedir ?? os.homedir()

  // --------------------------------------------------------------------------
  // Stage 0: Open tabs direct path verification via Orca host (if exposed)
  // --------------------------------------------------------------------------
  if (options.orca) {
    const stage0 = await locateViaOpenTabs(fingerprint, options.orca, {
      homedir,
      tmpdir: options.tmpdir,
      maxMatches: MAX_LOCATE_MATCHES
    })

    // Remember verified parent directories of other open .mdx/.md tabs for MRU & suffix fallback
    if (stage0.otherTabDirs.length > 0) {
      for (const item of stage0.otherTabDirs) {
        options.dynamicScopes?.authorize(item.scopeRoot)
      }
      if (options.mruStore) {
        await options.mruStore.record(stage0.otherTabDirs)
      }
    }

    if (stage0.matches.length > 0) {
      const files = stage0.matches.map((m) => m.realPath)
      let firstRoot: string | null = null
      const toRecord: { dir: string; scopeRoot: string }[] = []
      for (const m of stage0.matches) {
        if (m.scopeRoot) {
          options.dynamicScopes?.authorize(m.scopeRoot)
          toRecord.push({ dir: m.docDir, scopeRoot: m.scopeRoot })
          if (firstRoot === null) firstRoot = m.scopeRoot
        }
      }
      if (toRecord.length > 0 && options.mruStore) {
        await options.mruStore.record(toRecord)
      }
      return { files, root: firstRoot }
    }
  }

  const orderedRoots = roots.locateOrder
  const normalRoots = orderedRoots.filter(
    (r) => r.tier !== 'broad-home' && !isBroadOrHomeRoot(r.path, homedir)
  )

  // --------------------------------------------------------------------------
  // Stage 1a + 1b: Check focused workspace and MRU directories in parallel
  // (prioritizing focused workspace if both match) so repeat opens outside the
  // focused workspace still resolve in <5ms without waiting on a large repo scan.
  // --------------------------------------------------------------------------
  const firstFocused = normalRoots[0]?.tier === 'focused' ? normalRoots[0] : null
  const focusedPromise = firstFocused
    ? findMatchesInRoot(
        firstFocused.path,
        fingerprint,
        roots.canonicalPaths,
        indexer,
        MAX_LOCATE_MATCHES
      )
    : Promise.resolve<string[]>([])

  const mruPromise = (async (): Promise<{ files: string[]; scopeRoot: string; dir: string } | null> => {
    if (!options.mruStore) return null
    const mruEntries = await options.mruStore.list()
    for (const entry of mruEntries) {
      const mruMatches = await findMatchesInRoot(
        entry.dir,
        fingerprint,
        [entry.scopeRoot, entry.dir, ...roots.canonicalPaths],
        indexer,
        MAX_LOCATE_MATCHES
      )
      if (mruMatches.length > 0) {
        return { files: mruMatches, scopeRoot: entry.scopeRoot, dir: entry.dir }
      }
    }
    return null
  })()

  const [focusedMatches, mruHit] = await Promise.all([focusedPromise, mruPromise])

  if (firstFocused && focusedMatches.length > 0) {
    await recordMatchedDirectories(focusedMatches, firstFocused.path, options)
    return {
      files: focusedMatches,
      root: firstFocused.path
    }
  }

  if (mruHit) {
    options.dynamicScopes?.authorize(mruHit.scopeRoot)
    await options.mruStore?.record([{ dir: mruHit.dir, scopeRoot: mruHit.scopeRoot }])
    return {
      files: mruHit.files,
      root: mruHit.scopeRoot
    }
  }

  // --------------------------------------------------------------------------
  // Stage 1c: Remaining registered workspaces, folder workspaces, projects, and extraFolders
  // --------------------------------------------------------------------------
  const remainingNormalRoots = firstFocused ? normalRoots.slice(1) : normalRoots
  const matchedFiles: string[] = []
  const seenRealPaths = new Set<string>()
  let firstMatchedRoot: string | null = null

  const BATCH_SIZE = 8
  for (
    let i = 0;
    i < remainingNormalRoots.length && matchedFiles.length < MAX_LOCATE_MATCHES;
    i += BATCH_SIZE
  ) {
    const batch = remainingNormalRoots.slice(i, i + BATCH_SIZE)
    const batchResults = await Promise.all(
      batch.map((r) =>
        findMatchesInRoot(r.path, fingerprint, roots.canonicalPaths, indexer, MAX_LOCATE_MATCHES)
      )
    )

    for (let j = 0; j < batch.length; j++) {
      const matches = batchResults[j]
      for (const realPath of matches) {
        if (matchedFiles.length >= MAX_LOCATE_MATCHES) break
        if (seenRealPaths.has(realPath)) continue
        seenRealPaths.add(realPath)
        matchedFiles.push(realPath)
        if (firstMatchedRoot === null) {
          firstMatchedRoot = batch[j].path
        }
      }
    }
  }

  if (matchedFiles.length > 0) {
    await recordMatchedDirectories(matchedFiles, firstMatchedRoot, options)
    return {
      files: matchedFiles,
      root: firstMatchedRoot
    }
  }

  // --------------------------------------------------------------------------
  // Stage 1d: Cross-platform broad user-document discovery (locate-only!)
  // Finds .mdx files outside registered projects (e.g. ~/Documents/my-notes)
  // and dynamically authorizes ONLY a bounded document scope root.
  // --------------------------------------------------------------------------
  const enableBroad = options.enableBroadDiscovery ?? true
  if (enableBroad && roots.broadDiscoveryRoots.length > 0) {
    const alreadyScanned = new Set<string>(normalRoots.map((r) => r.path))
    const broadMatches = await findDocumentInBroadRoots(fingerprint, roots.broadDiscoveryRoots, {
      excludeDirs: alreadyScanned,
      maxMatches: MAX_LOCATE_MATCHES
    })

    if (broadMatches.length > 0) {
      const scopeRoot = await recordMatchedDirectories(broadMatches, null, options)
      return {
        files: broadMatches,
        root: scopeRoot
      }
    }
  }

  return { files: [], root: null }
}
