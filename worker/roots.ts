import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { isBroadOrHomeRoot } from './indexer'
import { canonicalRealpath, hasSensitiveSegment, isAbsoluteCrossPlatform } from './security'

export type RootTier = 'focused' | 'extra' | 'mru' | 'other' | 'broad-home'
export type RootSource = 'focused' | 'workspace' | 'project' | 'extra' | 'mru'

export interface AllowedRoot {
  path: string
  tier: RootTier
  source: RootSource
}

export interface DiscoveredRoots {
  /** Deduplicated canonical roots in locate priority order (focused -> workspaces/projects -> extra -> registered home). */
  locateOrder: AllowedRoot[]
  /** Same roots ordered for suffix fallback (focused -> extra -> other workspaces/projects). */
  suffixOrder: AllowedRoot[]
  /** Canonical path strings for containment validation. */
  canonicalPaths: string[]
  /** Focused workspace canonical path, if available. */
  focusedRoot: string | null
  /**
   * Standard cross-platform user document directories (`~/Documents`, `~/OneDrive/Documents`, `~/Desktop`,
   * `~/Downloads`, plus sibling project parents) used strictly for Stage 1d locate-only fingerprint discovery.
   */
  broadDiscoveryRoots: string[]
}

function isLocalHostId(hostId: string | null | undefined): boolean {
  return !hostId || hostId === 'local'
}

/**
 * Parses the `extraFolders` setting string (newline or comma-separated paths, optional quotes, `~/` & `~\` expansion).
 * Works identically on POSIX and Windows (drive letters like `C:\...` are preserved).
 */
export function parseExtraFolders(
  raw: unknown,
  homedir: string = os.homedir(),
  pathApi: typeof path.posix | typeof path.win32 = path
): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  const parts = raw.split(/[\r\n,]+/)
  const out: string[] = []
  for (const part of parts) {
    let trimmed = part.trim()
    if (!trimmed) continue
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
    ) {
      trimmed = trimmed.slice(1, -1).trim()
    }
    if (!trimmed) continue
    if (trimmed === '~') {
      trimmed = homedir
    } else if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
      trimmed = pathApi.join(homedir, trimmed.slice(2))
    }
    if (!isAbsoluteCrossPlatform(trimmed)) continue
    out.push(pathApi.resolve(trimmed))
  }
  return out
}

async function resolveDirectoryRoot(dirPath: string): Promise<string | null> {
  if (!dirPath || !isAbsoluteCrossPlatform(dirPath) || hasSensitiveSegment(dirPath)) return null
  const real = await canonicalRealpath(dirPath)
  if (!real || hasSensitiveSegment(real)) return null
  try {
    const st = await fs.promises.stat(real)
    return st.isDirectory() ? real : null
  } catch {
    return null
  }
}

async function collectBroadDiscoveryRoots(
  homedir: string,
  registeredPaths: readonly string[]
): Promise<string[]> {
  const candidates: string[] = []
  const resolvedHome = path.resolve(homedir)
  const homeRoot = path.parse(resolvedHome).root

  // Standard cross-platform user document directories (macOS / Windows / Linux)
  candidates.push(
    path.join(resolvedHome, 'Documents'),
    path.join(resolvedHome, 'OneDrive', 'Documents'),
    path.join(resolvedHome, 'Desktop'),
    path.join(resolvedHome, 'Downloads')
  )

  // Parent directories of registered projects/workspaces (when strictly deeper than homedir and filesystem root),
  // so multi-project folders on e.g. `D:\Projects` or `~/work` are discovered automatically on any OS.
  for (const p of registeredPaths) {
    const parent = path.dirname(p)
    if (!parent || parent === p || parent === resolvedHome || parent === homeRoot) continue
    const parentOfHome = path.dirname(resolvedHome)
    if (parent === parentOfHome) continue
    candidates.push(parent)
  }

  const resolved = await Promise.all(candidates.map((cand) => resolveDirectoryRoot(cand)))
  const out: string[] = []
  const seen = new Set<string>()
  for (const r of resolved) {
    if (!r || seen.has(r)) continue
    seen.add(r)
    out.push(r)
  }
  return out
}

export async function discoverAllowedRoots(
  orca: Pick<OrcaWorkerApi, 'host' | 'settings'>,
  homedir: string = os.homedir()
): Promise<DiscoveredRoots> {
  let focusedContext: { workspaceId?: string; branch: string; displayName: string } | null = null
  if (orca.host.has('workspace.readContext')) {
    try {
      focusedContext = await orca.host.call('workspace.readContext')
    } catch {
      focusedContext = null
    }
  }

  let workspaces: Array<{
    id: string
    kind?: 'worktree' | 'folder'
    name: string
    path: string
    branch: string | null
    hostId: string | null
  }> = []
  if (orca.host.has('workspace.list')) {
    try {
      const res = await orca.host.call('workspace.list')
      workspaces = Array.isArray(res?.workspaces) ? res.workspaces : []
    } catch {
      workspaces = []
    }
  }

  let projects: Array<{
    id: string
    name: string
    kind?: 'git' | 'folder'
    path: string
    hostId: string | null
  }> = []
  if (orca.host.has('project.list')) {
    try {
      const res = await orca.host.call('project.list')
      projects = Array.isArray(res?.projects) ? res.projects : []
    } catch {
      projects = []
    }
  }

  let extraFoldersRaw: unknown = ''
  try {
    extraFoldersRaw = await orca.settings.get('extraFolders')
  } catch {
    extraFoldersRaw = ''
  }

  const localWorkspaces = workspaces.filter(
    (w) => isLocalHostId(w.hostId) && typeof w.path === 'string' && isAbsoluteCrossPlatform(w.path)
  )
  const localProjects = projects.filter(
    (p) => isLocalHostId(p.hostId) && typeof p.path === 'string' && isAbsoluteCrossPlatform(p.path)
  )

  let focusedWorkspacePath: string | null = null
  if (focusedContext) {
    const byId = focusedContext.workspaceId
      ? localWorkspaces.find((w) => w.id === focusedContext.workspaceId)
      : undefined
    const byMeta =
      byId ??
      localWorkspaces.find(
        (w) =>
          w.name === focusedContext.displayName &&
          (w.branch ?? '') === (focusedContext.branch ?? '')
      )
    if (byMeta) {
      focusedWorkspacePath = byMeta.path
    }
  }

  const rawEntries: { rawPath: string; tier: RootTier; source: RootSource }[] = []
  if (focusedWorkspacePath) {
    rawEntries.push({ rawPath: focusedWorkspacePath, tier: 'focused', source: 'focused' })
  }
  for (const w of localWorkspaces) {
    rawEntries.push({ rawPath: w.path, tier: 'other', source: 'workspace' })
  }
  for (const p of localProjects) {
    rawEntries.push({ rawPath: p.path, tier: 'other', source: 'project' })
  }
  for (const extraPath of parseExtraFolders(extraFoldersRaw, homedir)) {
    rawEntries.push({ rawPath: extraPath, tier: 'extra', source: 'extra' })
  }

  const resolvedEntries = await Promise.all(
    rawEntries.map(async (item) => ({
      ...item,
      canonical: await resolveDirectoryRoot(item.rawPath)
    }))
  )

  const seen = new Map<string, AllowedRoot>()
  let focusedRoot: string | null = null
  for (const item of resolvedEntries) {
    const canonical = item.canonical
    if (!canonical) continue
    if (item.tier === 'focused' && focusedRoot === null) {
      focusedRoot = canonical
    }
    const effectiveTier: RootTier =
      item.tier === 'other' && isBroadOrHomeRoot(canonical, homedir) ? 'broad-home' : item.tier
    const existing = seen.get(canonical)
    if (!existing) {
      seen.set(canonical, { path: canonical, tier: effectiveTier, source: item.source })
    } else if (effectiveTier === 'focused' && existing.tier !== 'focused') {
      seen.set(canonical, { path: canonical, tier: 'focused', source: 'focused' })
    } else if (
      effectiveTier === 'extra' &&
      (existing.tier === 'other' || existing.tier === 'broad-home')
    ) {
      seen.set(canonical, { path: canonical, tier: 'extra', source: 'extra' })
    }
  }

  const focusedList: AllowedRoot[] = []
  const otherWorkspaceRoots: AllowedRoot[] = []
  const extraRoots: AllowedRoot[] = []
  const broadHomeRoots: AllowedRoot[] = []

  for (const entry of seen.values()) {
    if (entry.tier === 'focused') focusedList.push(entry)
    else if (entry.tier === 'extra') extraRoots.push(entry)
    else if (entry.tier === 'broad-home') broadHomeRoots.push(entry)
    else otherWorkspaceRoots.push(entry)
  }

  // Keep broad home roots (e.g. a registered `~` folder workspace) last so normal workspaces stay fast
  const locateOrder = [...focusedList, ...otherWorkspaceRoots, ...extraRoots, ...broadHomeRoots]
  const suffixOrder = [...focusedList, ...extraRoots, ...otherWorkspaceRoots]
  const canonicalPaths = locateOrder.map((r) => r.path)
  const broadDiscoveryRoots = await collectBroadDiscoveryRoots(homedir, canonicalPaths)

  return {
    locateOrder,
    suffixOrder,
    canonicalPaths,
    focusedRoot,
    broadDiscoveryRoots
  }
}

export class RootsCache {
  private cached: { value: DiscoveredRoots; expiresAt: number } | null = null
  private readonly ttlMs: number

  constructor(ttlMs = 15_000) {
    this.ttlMs = ttlMs
  }

  invalidate(): void {
    this.cached = null
  }

  async get(orca: Pick<OrcaWorkerApi, 'host' | 'settings'>): Promise<DiscoveredRoots> {
    const now = Date.now()
    if (this.cached && now < this.cached.expiresAt) {
      return this.cached.value
    }
    const value = await discoverAllowedRoots(orca)
    this.cached = { value, expiresAt: now + this.ttlMs }
    return value
  }
}

/**
 * In-memory registry of dynamic scope roots verified by the worker during this session
 * (from Stage 0 open tabs or Stage 1d broad fingerprint locate).
 */
export class DynamicScopeRegistry {
  private readonly scopes = new Map<string, number>()
  private readonly maxScopes: number

  constructor(maxScopes = 32) {
    this.maxScopes = maxScopes
  }

  authorize(scopeRoot: string | null | undefined): void {
    if (!scopeRoot || hasSensitiveSegment(scopeRoot)) return
    this.scopes.delete(scopeRoot)
    this.scopes.set(scopeRoot, Date.now())
    while (this.scopes.size > this.maxScopes) {
      const oldest = this.scopes.keys().next().value
      if (oldest === undefined) break
      this.scopes.delete(oldest)
    }
  }

  list(): string[] {
    // Most recently authorized first
    return Array.from(this.scopes.keys()).reverse()
  }
}
