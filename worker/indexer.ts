import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  computeDocumentFingerprint,
  couldFileSizeMatchFingerprint,
  fingerprintsMatch
} from '../shared/fingerprint'
import type { DocumentFingerprint } from '../shared/protocol'
import {
  canonicalRealpath,
  hasSensitiveSegment,
  isAllowedImagePath,
  isDocumentPath
} from './security'

export const SKIPPED_DIR_NAMES = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '.venv',
  'venv',
  '__pycache__',
  '.cache',
  '.next',
  '.nuxt',
  '.turbo',
  '.orca',
  '.worktrees',
  'dist',
  'build',
  'target',
  'vendor',
  'Pods',
  'DerivedData',
  'coverage',
  '.Trash',
  'Trash'
])

/** Additional OS/media directories skipped when scanning broad/home roots (cross-platform). */
export const BROAD_SKIPPED_DIR_NAMES = new Set([
  ...SKIPPED_DIR_NAMES,
  'Library',
  'Applications',
  'Movies',
  'Music',
  'Pictures',
  'Public',
  'AppData',
  'Application Data',
  'Local Settings',
  'System',
  'Windows',
  'Program Files',
  'Program Files (x86)',
  'ProgramData',
  '$Recycle.Bin',
  'System Volume Information'
])

export const DEFAULT_INDEX_TTL_MS = 10_000
/** Longest pause before all roots are searched again for an image that none of them holds. */
export const MAX_SEARCH_PAUSE_MS = 60_000
export const MAX_FAILED_SEARCHES = 2_000
export const DEFAULT_MAX_INDEX_ENTRIES = 60_000
export const DEFAULT_BROAD_MAX_DEPTH = 6
export const DEFAULT_BROAD_MAX_ENTRIES = 35_000

export interface IndexedImageFile {
  absPath: string
  root: string
  /** Relative path from root using `/` separators, Unicode NFC normalized. */
  relPosixNfc: string
  /** Lowercased NFC relative path for case-insensitive fallback tie-breaking. */
  relPosixNfcLower: string
}

export interface RootIndex {
  root: string
  docs: string[]
  images: IndexedImageFile[]
  builtAt: number
  truncated: boolean
}

export interface IndexerOptions {
  ttlMs?: number
  maxEntries?: number
  homedir?: string
}

export interface ScanRootOptions {
  maxEntries?: number
  maxDepth?: number
  skipHiddenDirs?: boolean
  broadMode?: boolean
  excludeDirs?: ReadonlySet<string>
}

function toPosixRelativeNfc(root: string, absPath: string): string {
  const rel = path.relative(root, absPath).replace(/\\/g, '/')
  return rel.normalize('NFC')
}

export function isBroadOrHomeRoot(rootPath: string, homedir: string = os.homedir()): boolean {
  const normRoot = path.resolve(rootPath)
  const fsRoot = path.parse(normRoot).root
  if (normRoot === fsRoot) return true
  if (homedir && normRoot === path.resolve(homedir)) return true
  return false
}

export async function scanRootBreadthFirst(
  root: string,
  options: number | ScanRootOptions = DEFAULT_MAX_INDEX_ENTRIES
): Promise<RootIndex> {
  const opts: ScanRootOptions = typeof options === 'number' ? { maxEntries: options } : options
  const maxEntries = opts.maxEntries ?? DEFAULT_MAX_INDEX_ENTRIES
  const maxDepth = opts.maxDepth ?? Number.POSITIVE_INFINITY
  const broadMode = opts.broadMode ?? false
  const skipHiddenDirs = opts.skipHiddenDirs ?? broadMode
  const skipSet = broadMode ? BROAD_SKIPPED_DIR_NAMES : SKIPPED_DIR_NAMES
  const excludeDirs = opts.excludeDirs

  const docs: string[] = []
  const images: IndexedImageFile[] = []
  const queue: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }]
  let visited = 0
  let truncated = false

  while (queue.length > 0) {
    const { dir, depth } = queue.shift()!
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      visited++
      if (visited > maxEntries) {
        truncated = true
        break
      }

      const name = entry.name
      if (entry.isDirectory()) {
        if (skipSet.has(name)) continue
        if (skipHiddenDirs && name.startsWith('.')) continue
        if (hasSensitiveSegment(name)) continue
        if (depth >= maxDepth) continue
        const childDir = path.join(dir, name)
        if (excludeDirs && excludeDirs.has(childDir)) continue
        queue.push({ dir: childDir, depth: depth + 1 })
        continue
      }

      // Skip directory symlinks to prevent traversal cycles; index regular files and file symlinks
      // (symlink targets are strictly validated via realpath containment before serving).
      if (entry.isFile() || entry.isSymbolicLink()) {
        const absPath = path.join(dir, name)
        if (isDocumentPath(name)) {
          docs.push(absPath)
        } else if (isAllowedImagePath(name)) {
          const relPosixNfc = toPosixRelativeNfc(root, absPath)
          images.push({
            absPath,
            root,
            relPosixNfc,
            relPosixNfcLower: relPosixNfc.toLowerCase()
          })
        }
      }
    }

    if (truncated) break
  }

  return {
    root,
    docs,
    images,
    builtAt: Date.now(),
    truncated
  }
}

/**
 * Early-exit breadth-first locate across broad user document roots (e.g. `~/Documents`, `~/Desktop`, `~/Downloads`).
 * Checks `stat.size` + SHA-256 fingerprint on the fly so shallow matches (like `~/Documents/my-notes/...`)
 * return immediately without indexing the entire filesystem.
 */
export async function findDocumentInBroadRoots(
  fingerprint: DocumentFingerprint,
  broadRoots: readonly string[],
  options: {
    excludeDirs?: ReadonlySet<string>
    maxDepth?: number
    maxEntriesPerRoot?: number
    maxMatches?: number
  } = {}
): Promise<string[]> {
  const maxDepth = options.maxDepth ?? DEFAULT_BROAD_MAX_DEPTH
  const maxEntriesPerRoot = options.maxEntriesPerRoot ?? DEFAULT_BROAD_MAX_ENTRIES
  const maxMatches = options.maxMatches ?? 4
  const excludeDirs = options.excludeDirs

  const matches: string[] = []
  const seenRealPaths = new Set<string>()

  for (const root of broadRoots) {
    if (matches.length >= maxMatches) break

    const queue: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }]
    let visited = 0

    while (queue.length > 0 && visited < maxEntriesPerRoot && matches.length < maxMatches) {
      const { dir, depth } = queue.shift()!
      let entries: fs.Dirent[]
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true })
      } catch {
        continue
      }

      for (const entry of entries) {
        visited++
        if (visited > maxEntriesPerRoot) break

        const name = entry.name
        if (name.startsWith('.')) continue

        if (entry.isDirectory()) {
          if (BROAD_SKIPPED_DIR_NAMES.has(name) || hasSensitiveSegment(name)) continue
          if (depth >= maxDepth) continue
          const childDir = path.join(dir, name)
          if (excludeDirs && excludeDirs.has(childDir)) continue
          queue.push({ dir: childDir, depth: depth + 1 })
          continue
        }

        if (!entry.isFile() || !isDocumentPath(name)) continue
        const absPath = path.join(dir, name)

        let st: fs.Stats
        try {
          st = await fs.promises.stat(absPath)
        } catch {
          continue
        }
        if (!st.isFile() || !couldFileSizeMatchFingerprint(st.size, fingerprint)) continue

        let content: string
        try {
          content = await fs.promises.readFile(absPath, 'utf8')
        } catch {
          continue
        }

        const candidateFp = computeDocumentFingerprint(content)
        if (!fingerprintsMatch(candidateFp, fingerprint)) continue

        const realPath = await canonicalRealpath(absPath)
        if (!realPath || hasSensitiveSegment(realPath) || seenRealPaths.has(realPath)) continue

        seenRealPaths.add(realPath)
        matches.push(realPath)
        if (matches.length >= maxMatches) break
      }
    }

    // Stop searching remaining broad roots as soon as we found an exact fingerprint match
    if (matches.length > 0) break
  }

  return matches
}

export class RootFileIndexer {
  private readonly cache = new Map<string, RootIndex>()
  private readonly inflight = new Map<string, Promise<RootIndex>>()
  private readonly failedSearches = new Map<string, { retryAt: number; pauseMs: number }>()
  private readonly ttlMs: number
  private readonly maxEntries: number
  private readonly homedir: string

  constructor(options: IndexerOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_INDEX_TTL_MS
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_INDEX_ENTRIES
    this.homedir = options.homedir ?? os.homedir()
  }

  invalidate(root?: string): void {
    this.failedSearches.clear()
    if (root) {
      this.cache.delete(root)
    } else {
      this.cache.clear()
    }
  }

  /** True while a search that found nothing is too recent to repeat across all roots. */
  isSearchOnHold(key: string): boolean {
    const failed = this.failedSearches.get(key)
    return failed !== undefined && Date.now() < failed.retryAt
  }

  /** Remembers a search without result; each further failure doubles the pause before the next one. */
  recordSearch(key: string, found: boolean): void {
    if (found) {
      this.failedSearches.delete(key)
      return
    }
    // A parallel request for the same image has already recorded this failure
    if (this.isSearchOnHold(key)) return
    const previous = this.failedSearches.get(key)
    const pauseMs = previous ? Math.min(previous.pauseMs * 2, MAX_SEARCH_PAUSE_MS) : this.ttlMs
    // End on a multiple of the pause, so links that failed at different times share one scan
    const retryAt = (Math.floor(Date.now() / pauseMs) + 1) * pauseMs
    this.failedSearches.delete(key)
    this.failedSearches.set(key, { retryAt, pauseMs })
    if (this.failedSearches.size > MAX_FAILED_SEARCHES) {
      const oldest = this.failedSearches.keys().next().value
      if (oldest !== undefined) this.failedSearches.delete(oldest)
    }
  }

  async getIndex(root: string, scanOpts?: ScanRootOptions): Promise<RootIndex> {
    const existing = this.cache.get(root)
    if (existing && Date.now() - existing.builtAt < this.ttlMs) {
      return existing
    }

    const pending = this.inflight.get(root)
    if (pending) return pending

    const isBroad = isBroadOrHomeRoot(root, this.homedir)
    const effectiveOpts: ScanRootOptions = {
      maxEntries: isBroad ? Math.min(this.maxEntries, DEFAULT_BROAD_MAX_ENTRIES) : this.maxEntries,
      maxDepth: isBroad ? DEFAULT_BROAD_MAX_DEPTH : undefined,
      broadMode: isBroad,
      skipHiddenDirs: isBroad,
      ...scanOpts
    }

    const task = scanRootBreadthFirst(root, effectiveOpts)
      .then((index) => {
        this.cache.set(root, index)
        return index
      })
      .finally(() => {
        this.inflight.delete(root)
      })

    this.inflight.set(root, task)
    return task
  }
}
