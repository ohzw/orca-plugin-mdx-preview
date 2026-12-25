import fs from 'node:fs'
import type { OrcaWorkerApi } from 'orca/worker'
import { canonicalRealpath, hasSensitiveSegment, isAbsoluteCrossPlatform } from './security'

export const MRU_STORAGE_KEY = 'mdx.recentDirs.v1'
export const MAX_MRU_ENTRIES = 20

export interface MruDirectoryEntry {
  /** Directory directly containing a previously located .mdx/.md file. */
  dir: string
  /** Bounded scope root computed for that directory (for relative `../` sibling lookups). */
  scopeRoot: string
  updatedAt: number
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

export class RecentDirectoriesStore {
  private entries: MruDirectoryEntry[] = []
  private loaded = false
  private readonly storage: Pick<OrcaWorkerApi['storage'], 'get' | 'set'> | null
  private readonly maxEntries: number

  constructor(
    storage: Pick<OrcaWorkerApi['storage'], 'get' | 'set'> | null = null,
    maxEntries: number = MAX_MRU_ENTRIES
  ) {
    this.storage = storage
    this.maxEntries = maxEntries
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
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
    if (this.entries.length === 0) return []

    const valid: MruDirectoryEntry[] = []
    let pruned = false
    for (const entry of this.entries) {
      const realDir = await isExistingDirectory(entry.dir)
      const realScope = await isExistingDirectory(entry.scopeRoot)
      if (!realDir || !realScope) {
        pruned = true
        continue
      }
      valid.push({ dir: realDir, scopeRoot: realScope, updatedAt: entry.updatedAt })
    }

    if (pruned) {
      this.entries = valid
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
      const realDir = await isExistingDirectory(item.dir)
      const realScope = await isExistingDirectory(item.scopeRoot)
      if (!realDir || !realScope) continue

      const existingIdx = this.entries.findIndex((e) => e.dir === realDir)
      if (existingIdx === 0 && this.entries[0].scopeRoot === realScope) {
        this.entries[0].updatedAt = now
        continue
      }
      if (existingIdx >= 0) {
        this.entries.splice(existingIdx, 1)
      }
      this.entries.unshift({ dir: realDir, scopeRoot: realScope, updatedAt: now })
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
