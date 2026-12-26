import fs from 'node:fs'
import type { OrcaWorkerApi } from 'orca/worker'
import { canonicalRealpath, hasSensitiveSegment, isAbsoluteCrossPlatform } from './security'

export const MRU_STORAGE_KEY = 'mdx.recentDirs.v1'
export const MAX_MRU_ENTRIES = 20
/** How long list() reuses a folder check. Served files are still resolved and contained one by one. */
export const MRU_CHECK_TTL_MS = 5_000

export interface MruDirectoryEntry {
  /** Directory directly containing a previously located .mdx/.md file. */
  dir: string
  /** Bounded scope root computed for that directory (for relative `../` sibling lookups). */
  scopeRoot: string
  updatedAt: number
}

type VerifiedPaths = Pick<MruDirectoryEntry, 'dir' | 'scopeRoot'>

/** record() always stores a new object, so a check of an older one can never prune a newer record. */
interface StoredEntry extends MruDirectoryEntry {
  /** Latest folder check; `checkedAt` is null while it is still running. */
  check?: { paths: Promise<VerifiedPaths | null>; checkedAt: number | null }
}

function parseStoredEntries(raw: unknown): MruDirectoryEntry[] {
  if (!Array.isArray(raw)) return []
  const out: MruDirectoryEntry[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (
      typeof rec.dir !== 'string' ||
      typeof rec.scopeRoot !== 'string' ||
      !isAbsoluteCrossPlatform(rec.dir) ||
      !isAbsoluteCrossPlatform(rec.scopeRoot)
    ) {
      continue
    }
    if (hasSensitiveSegment(rec.dir) || hasSensitiveSegment(rec.scopeRoot)) continue
    if (seen.has(rec.dir)) continue
    seen.add(rec.dir)
    out.push({
      dir: rec.dir,
      scopeRoot: rec.scopeRoot,
      updatedAt: typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0
    })
    if (out.length >= MAX_MRU_ENTRIES) break
  }
  return out
}

async function isExistingDirectory(dirPath: string): Promise<string | null> {
  if (!dirPath || hasSensitiveSegment(dirPath)) return null
  const real = await canonicalRealpath(dirPath)
  if (!real || hasSensitiveSegment(real)) return null
  try {
    const st = await fs.promises.stat(real)
    return st.isDirectory() ? real : null
  } catch {
    return null
  }
}

async function verifyPaths(dir: string, scopeRoot: string): Promise<VerifiedPaths | null> {
  const dirCheck = isExistingDirectory(dir)
  const [realDir, realScope] = await Promise.all([
    dirCheck,
    scopeRoot === dir ? dirCheck : isExistingDirectory(scopeRoot)
  ])
  return realDir && realScope ? { dir: realDir, scopeRoot: realScope } : null
}

/** Joins a running check, reuses a recent one, or starts a new one. */
function verifyEntry(entry: StoredEntry): Promise<VerifiedPaths | null> {
  if (entry.check) {
    const { paths, checkedAt } = entry.check
    if (checkedAt === null) return paths
    const age = Date.now() - checkedAt
    // A negative age means the clock went backwards: check again
    if (age >= 0 && age < MRU_CHECK_TTL_MS) return paths
  }
  const check: NonNullable<StoredEntry['check']> = {
    paths: verifyPaths(entry.dir, entry.scopeRoot).then((paths) => {
      check.checkedAt = Date.now()
      return paths
    }),
    checkedAt: null
  }
  entry.check = check
  return check.paths
}

export class RecentDirectoriesStore {
  private entries: StoredEntry[] = []
  private loading: Promise<void> | null = null
  private readonly storage: Pick<OrcaWorkerApi['storage'], 'get' | 'set'> | null
  private readonly maxEntries: number

  constructor(
    storage: Pick<OrcaWorkerApi['storage'], 'get' | 'set'> | null = null,
    maxEntries: number = MAX_MRU_ENTRIES
  ) {
    this.storage = storage
    this.maxEntries = maxEntries
  }

  private ensureLoaded(): Promise<void> {
    return (this.loading ??= this.load())
  }

  private async load(): Promise<void> {
    if (!this.storage) return
    try {
      const stored = await this.storage.get(MRU_STORAGE_KEY)
      this.entries = parseStoredEntries(stored)
    } catch {
      this.entries = []
    }
  }

  private async persist(): Promise<void> {
    if (!this.storage) return
    try {
      await this.storage.set(
        MRU_STORAGE_KEY,
        this.entries.map((e) => ({
          dir: e.dir,
          scopeRoot: e.scopeRoot,
          updatedAt: e.updatedAt
        }))
      )
    } catch {
      // Fall back silently to in-memory MRU if storage:own is unavailable
    }
  }

  /** Returns verified existing MRU directories (most recently used first). */
  async list(): Promise<MruDirectoryEntry[]> {
    await this.ensureLoaded()
    // Copy: record() may reorder this.entries while the checks run
    const entries = [...this.entries]
    const verified = await Promise.all(entries.map(verifyEntry))

    const valid: MruDirectoryEntry[] = []
    const missing = new Set<StoredEntry>()
    entries.forEach((entry, i) => {
      const paths = verified[i]
      if (paths) valid.push({ ...paths, updatedAt: entry.updatedAt })
      else missing.add(entry)
    })

    if (this.entries.some((e) => missing.has(e))) {
      this.entries = this.entries.filter((e) => !missing.has(e))
      void this.persist()
    }
    return valid
  }

  /** Records one or more verified directories at the top of the MRU list. */
  async record(items: readonly { dir: string; scopeRoot: string }[]): Promise<void> {
    if (items.length === 0) return
    await this.ensureLoaded()

    let changed = false
    const now = Date.now()
    for (const item of items) {
      const paths = await verifyPaths(item.dir, item.scopeRoot)
      if (!paths) continue

      const entry: StoredEntry = {
        ...paths,
        updatedAt: now,
        check: { paths: Promise.resolve(paths), checkedAt: now }
      }
      const existingIdx = this.entries.findIndex((e) => e.dir === paths.dir)
      if (existingIdx === 0 && this.entries[0].scopeRoot === paths.scopeRoot) {
        this.entries[0] = entry
        continue
      }
      if (existingIdx >= 0) {
        this.entries.splice(existingIdx, 1)
      }
      this.entries.unshift(entry)
      changed = true
    }

    if (this.entries.length > this.maxEntries) {
      this.entries.length = this.maxEntries
      changed = true
    }

    if (changed) {
      await this.persist()
    }
  }
}
