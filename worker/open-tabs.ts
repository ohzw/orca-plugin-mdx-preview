import fs from 'node:fs'
import path from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import {
  computeDocumentFingerprint,
  couldFileSizeMatchFingerprint,
  fingerprintsMatch
} from '../shared/fingerprint'
import type { DocumentFingerprint } from '../shared/protocol'
import {
  canonicalRealpath,
  computeDocumentScopeRoot,
  hasSensitiveSegment,
  isAbsoluteCrossPlatform,
  isDocumentPath
} from './security'

export interface OpenTabEntry {
  filePath: string
  isActive: boolean
}

export interface Stage0Match {
  realPath: string
  scopeRoot: string | null
  docDir: string
}

export interface Stage0LocateResult {
  matches: Stage0Match[]
  /** Verified parent directories of other open .mdx/.md tabs (useful for MRU / suffix fallback). */
  otherTabDirs: { dir: string; scopeRoot: string }[]
  sourceMethod: string | null
}

const HOST_TAB_METHODS = ['session.tabs.listAll', 'editor.listTabs'] as const

/**
 * Normalizes diverse host tab-listing payload shapes without throwing on unexpected formats.
 */
export function extractOpenTabsFromPayload(payload: unknown): OpenTabEntry[] {
  if (!payload) return []

  let rawList: unknown[] | null = null
  if (Array.isArray(payload)) {
    rawList = payload
  } else if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    if (Array.isArray(obj.tabs)) rawList = obj.tabs
    else if (Array.isArray(obj.items)) rawList = obj.items
    else if (obj.result && typeof obj.result === 'object') {
      const inner = obj.result as Record<string, unknown>
      if (Array.isArray(inner.tabs)) rawList = inner.tabs
    }
  }
  if (!rawList) return []

  const seen = new Set<string>()
  const entries: OpenTabEntry[] = []

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const rawPath =
      typeof rec.filePath === 'string'
        ? rec.filePath
        : typeof rec.path === 'string'
          ? rec.path
          : null
    if (!rawPath || !isAbsoluteCrossPlatform(rawPath) || !isDocumentPath(rawPath)) {
      continue
    }
    const isActive = Boolean(rec.isActive || rec.active || rec.focused)
    const key = rawPath
    if (seen.has(key)) {
      if (isActive) {
        const existing = entries.find((e) => e.filePath === key)
        if (existing) existing.isActive = true
      }
      continue
    }
    seen.add(key)
    entries.push({ filePath: rawPath, isActive })
  }

  // Prioritize active tabs first while keeping stable order within each group
  entries.sort((a, b) => Number(b.isActive) - Number(a.isActive))
  return entries
}

/**
 * Queries open editor tabs through Orca's official `orca.host` interface if supported.
 * Never throws: silently returns null when the host does not expose tab-listing methods.
 */
export async function queryHostOpenTabs(
  orca: Pick<OrcaWorkerApi, 'host'>
): Promise<{ tabs: OpenTabEntry[]; method: string } | null> {
  const dynamicHost = orca.host as {
    has(method: string): boolean
    call(method: string, params?: unknown): Promise<unknown>
  }

  for (const method of HOST_TAB_METHODS) {
    let available = false
    try {
      available = dynamicHost.has(method)
    } catch {
      available = false
    }
    if (!available) continue

    try {
      const payload = await dynamicHost.call(method)
      const tabs = extractOpenTabsFromPayload(payload)
      return { tabs, method }
    } catch {
      // Method unsupported, not permitted, or schema changed — fall through silently
    }
  }

  return null
}

/**
 * Stage 0: Verify open editor tab paths directly against the current document's content fingerprint.
 */
export async function locateViaOpenTabs(
  fingerprint: DocumentFingerprint,
  orca: Pick<OrcaWorkerApi, 'host'>,
  options?: {
    homedir?: string
    tmpdir?: string
    maxMatches?: number
  }
): Promise<Stage0LocateResult> {
  const result = await queryHostOpenTabs(orca)
  if (!result || result.tabs.length === 0) {
    return { matches: [], otherTabDirs: [], sourceMethod: result?.method ?? null }
  }

  const maxMatches = options?.maxMatches ?? 8
  const matches: Stage0Match[] = []
  const seenMatches = new Set<string>()
  const otherTabDirs: { dir: string; scopeRoot: string }[] = []
  const seenDirs = new Set<string>()

  for (const tab of result.tabs) {
    if (hasSensitiveSegment(tab.filePath)) continue
    const realPath = await canonicalRealpath(tab.filePath)
    if (!realPath || hasSensitiveSegment(realPath)) continue

    let st: fs.Stats
    try {
      st = await fs.promises.stat(realPath)
    } catch {
      continue
    }
    if (!st.isFile()) continue

    const docDir = path.dirname(realPath)
    const scopeRoot = computeDocumentScopeRoot(realPath, {
      homedir: options?.homedir,
      tmpdir: options?.tmpdir
    })

    if (scopeRoot && !seenDirs.has(docDir)) {
      seenDirs.add(docDir)
      otherTabDirs.push({ dir: docDir, scopeRoot })
    }

    if (matches.length >= maxMatches || seenMatches.has(realPath)) continue
    if (!couldFileSizeMatchFingerprint(st.size, fingerprint)) continue

    let content: string
    try {
      content = await fs.promises.readFile(realPath, 'utf8')
    } catch {
      continue
    }

    const candidateFp = computeDocumentFingerprint(content)
    if (!fingerprintsMatch(candidateFp, fingerprint)) continue

    seenMatches.add(realPath)
    matches.push({ realPath, scopeRoot, docDir })
  }

  return {
    matches,
    otherTabDirs,
    sourceMethod: result.method
  }
}
