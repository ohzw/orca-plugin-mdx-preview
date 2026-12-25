import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

export const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.apng': 'image/apng'
}

export const ALLOWED_IMAGE_EXTENSIONS = new Set(Object.keys(MIME_BY_EXTENSION))

export const DOCUMENT_EXTENSIONS = new Set(['.mdx', '.md', '.markdown'])

/** Sensitive directory segments always blocked for local image reads (cross-platform, case-insensitive). */
export const SENSITIVE_DIR_SEGMENTS = new Set([
  '.git',
  '.ssh',
  '.aws',
  '.gnupg',
  '.kube',
  '.azure',
  '.gcloud',
  '.password-store',
  '.orca',
  'keychains'
])

export const MAX_DYNAMIC_PARENT_LEVELS = 3

export function getImageMimeForPath(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase()
  return MIME_BY_EXTENSION[ext] ?? null
}

export function isAllowedImagePath(filePath: string): boolean {
  return getImageMimeForPath(filePath) !== null
}

export function isDocumentPath(filePath: string): boolean {
  return DOCUMENT_EXTENSIONS.has(path.extname(filePath).toLowerCase())
}

export function isWindowsDrivePath(targetPath: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(targetPath)
}

/** True for POSIX absolute paths, Windows drive paths (`C:\...`, `C:/...`), and UNC paths (`\\server\share`). */
export function isAbsoluteCrossPlatform(targetPath: string): boolean {
  return path.isAbsolute(targetPath) || isWindowsDrivePath(targetPath) || targetPath.startsWith('\\\\')
}

/** Canonical realpath using native OS casing on macOS/Windows when available. */
export async function canonicalRealpath(targetPath: string): Promise<string | null> {
  try {
    const fn = fs.promises.realpath.native ?? fs.promises.realpath
    return await fn(targetPath)
  } catch {
    return null
  }
}

export function hasSensitiveSegment(targetPath: string): boolean {
  if (!targetPath) return false
  const segments = targetPath.replace(/\\/g, '/').split('/')
  for (const seg of segments) {
    if (!seg) continue
    if (SENSITIVE_DIR_SEGMENTS.has(seg.toLowerCase())) {
      return true
    }
  }
  return false
}

export function hasGitSegment(targetPath: string): boolean {
  return hasSensitiveSegment(targetPath)
}

function normalizePathForComparison(p: string, caseInsensitive: boolean): string {
  const unified = p.replace(/\\/g, '/')
  const trimmed =
    unified.length > 1 && !/^[a-zA-Z]:\/$/.test(unified) ? unified.replace(/\/+$/, '') : unified
  return caseInsensitive ? trimmed.toLowerCase() : trimmed
}

export function isPathInsideRoot(
  resolvedPath: string,
  canonicalRoot: string,
  caseInsensitive: boolean = process.platform === 'win32'
): boolean {
  if (!resolvedPath || !canonicalRoot) return false
  const normTarget = normalizePathForComparison(resolvedPath, caseInsensitive)
  const normRoot = normalizePathForComparison(canonicalRoot, caseInsensitive)
  if (normTarget === normRoot) return false
  const rootWithSep = normRoot.endsWith('/') ? normRoot : normRoot + '/'
  return normTarget.startsWith(rootWithSep)
}

/**
 * Computes a bounded dynamic scope root for an `.mdx` file located outside explicitly registered
 * Orca workspaces/projects (e.g. via Stage 0 open tabs or Stage 1d broad discovery).
 *
 * Security invariants:
 * - Climbs at most `maxParentLevels` (default 3) above the document's parent directory.
 * - Never authorizes the filesystem root, user home directory, shared temp directories, or sensitive directories.
 * - Stops before climbing into broad top-level user directories (`~/Documents`, `~/Desktop`, `~/Downloads`, etc.).
 */
export function computeDocumentScopeRoot(
  docRealPath: string,
  options: {
    homedir?: string
    tmpdir?: string
    maxParentLevels?: number
    pathApi?: typeof path.posix | typeof path.win32
    caseInsensitive?: boolean
  } = {}
): string | null {
  if (!docRealPath || hasSensitiveSegment(docRealPath)) return null

  const pathApi = options.pathApi ?? (isWindowsDrivePath(docRealPath) ? path.win32 : path)
  const caseInsensitive =
    options.caseInsensitive ?? (pathApi === path.win32 || process.platform === 'win32')
  const homedir = options.homedir ?? os.homedir()
  const tmpdir = options.tmpdir ?? os.tmpdir()
  const maxParentLevels = options.maxParentLevels ?? MAX_DYNAMIC_PARENT_LEVELS

  const norm = (p: string): string => normalizePathForComparison(p, caseInsensitive)
  const fsRoot = pathApi.parse(docRealPath).root
  const docDir = pathApi.dirname(docRealPath)

  const forbiddenExact = new Set<string>([norm(fsRoot)])
  if (homedir) {
    forbiddenExact.add(norm(homedir))
    const homeParent = pathApi.dirname(homedir)
    if (homeParent && homeParent !== homedir) {
      forbiddenExact.add(norm(homeParent))
    }
  }
  if (tmpdir) {
    forbiddenExact.add(norm(tmpdir))
  }
  forbiddenExact.add(norm('/tmp'))
  forbiddenExact.add(norm('/private/tmp'))
  forbiddenExact.add(norm('/var'))
  forbiddenExact.add(norm('/private/var'))

  if (forbiddenExact.has(norm(docDir)) || hasSensitiveSegment(docDir)) {
    return null
  }

  // Broad user directories that a document directly inside may stay at (0 climbs),
  // but a nested document should never climb UP into.
  const broadBoundaries = new Set<string>(forbiddenExact)
  if (homedir) {
    for (const sub of ['Documents', 'Desktop', 'Downloads', 'OneDrive', 'Library', 'AppData']) {
      broadBoundaries.add(norm(pathApi.join(homedir, sub)))
    }
    broadBoundaries.add(norm(pathApi.join(homedir, 'OneDrive', 'Documents')))
  }

  let scope = docDir
  if (broadBoundaries.has(norm(scope))) {
    return scope
  }

  for (let level = 0; level < maxParentLevels; level++) {
    const parent = pathApi.dirname(scope)
    if (!parent || norm(parent) === norm(scope)) break
    if (broadBoundaries.has(norm(parent)) || hasSensitiveSegment(parent)) break
    scope = parent
  }

  return scope
}

export async function validateContainedFile(
  candidatePath: string,
  canonicalRoots: readonly string[]
): Promise<{ realPath: string; root: string } | null> {
  if (!candidatePath || hasSensitiveSegment(candidatePath)) return null
  const realPath = await canonicalRealpath(candidatePath)
  if (!realPath || hasSensitiveSegment(realPath)) return null

  let matchingRoot: string | null = null
  for (const root of canonicalRoots) {
    if (isPathInsideRoot(realPath, root)) {
      if (!matchingRoot || root.length > matchingRoot.length) {
        matchingRoot = root
      }
    }
  }
  if (!matchingRoot) return null

  try {
    const st = await fs.promises.stat(realPath)
    if (!st.isFile()) return null
  } catch {
    return null
  }

  return { realPath, root: matchingRoot }
}

/**
 * Safe URI decoding that tolerates malformed percent sequences (e.g. "100% chart.png").
 */
export function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw.replace(/%[0-9a-fA-F]{2}/g, (match) => {
      try {
        return decodeURIComponent(match)
      } catch {
        return match
      }
    })
  }
}

/**
 * Strips `#hash` and `?query` suffixes from a relative or path-like image reference and safely decodes percent escapes.
 */
export function stripQueryHashAndDecode(rawSrc: string): string {
  const cleaned = rawSrc.replace(/[\u0000-\u001F\u007F]+/g, '').trim()
  const hashIdx = cleaned.indexOf('#')
  const withoutHash = hashIdx >= 0 ? cleaned.slice(0, hashIdx) : cleaned
  const queryIdx = withoutHash.indexOf('?')
  const withoutQuery = queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash
  return safeDecodeUriComponent(withoutQuery)
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.promises.access(p, fs.constants.R_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Resolves a relative path from `baseDir` with cross-platform separators (`\` and `/`)
 * and macOS/APFS Unicode NFC/NFD normalization fallback.
 */
export async function resolvePathWithUnicodeFallback(
  baseDir: string,
  relativePath: string
): Promise<string | null> {
  const normalizedRel = relativePath.replace(/\\/g, '/')
  const direct = path.resolve(baseDir, normalizedRel)
  if (await pathExists(direct)) {
    return direct
  }

  const nfc = path.resolve(baseDir, normalizedRel.normalize('NFC'))
  if (nfc !== direct && (await pathExists(nfc))) {
    return nfc
  }
  const nfd = path.resolve(baseDir, normalizedRel.normalize('NFD'))
  if (nfd !== direct && nfd !== nfc && (await pathExists(nfd))) {
    return nfd
  }

  // Segment-by-segment readdir fallback with NFC matching
  const rawSegments = normalizedRel.split('/').filter((s) => s.length > 0 && s !== '.')
  let current = baseDir
  for (const seg of rawSegments) {
    if (seg === '..') {
      current = path.dirname(current)
      continue
    }
    const exactNext = path.join(current, seg)
    if (await pathExists(exactNext)) {
      current = exactNext
      continue
    }
    const nfcSeg = seg.normalize('NFC')
    const nfcNext = path.join(current, nfcSeg)
    if (nfcNext !== exactNext && (await pathExists(nfcNext))) {
      current = nfcNext
      continue
    }
    const nfdSeg = seg.normalize('NFD')
    const nfdNext = path.join(current, nfdSeg)
    if (nfdNext !== exactNext && nfdNext !== nfcNext && (await pathExists(nfdNext))) {
      current = nfdNext
      continue
    }

    let entries: string[]
    try {
      entries = await fs.promises.readdir(current)
    } catch {
      return null
    }
    const matched = entries.find((entry) => entry.normalize('NFC') === nfcSeg)
    if (!matched) return null
    current = path.join(current, matched)
  }

  return (await pathExists(current)) ? current : null
}

// ============================================================================
// SSRF Protection: URL syntax & IPv4/IPv6 private/reserved blocklist
// ============================================================================

function parseIpv4ToUint32(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    const n = Number(part)
    if (n < 0 || n > 255) return null
    value = ((value << 8) | n) >>> 0
  }
  return value
}

function isBlockedIpv4Uint32(addr: number): boolean {
  const a = (addr >>> 24) & 0xff
  const b = (addr >>> 16) & 0xff
  const c = (addr >>> 8) & 0xff

  if (a === 0) return true // 0.0.0.0/8 (unspecified / current network)
  if (a === 10) return true // 10.0.0.0/8 (RFC 1918)
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true // 169.254.0.0/16 (link-local / metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12 (RFC 1918)
  if (a === 192 && b === 0 && c === 0) return true // 192.0.0.0/24 (IETF)
  if (a === 192 && b === 0 && c === 2) return true // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true // 192.168.0.0/16 (RFC 1918)
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15 (benchmark)
  if (a === 198 && b === 51 && c === 100) return true // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved & broadcast
  return false
}

function parseIpv6Groups(rawIp: string): number[] | null {
  const zoneIdx = rawIp.indexOf('%')
  const ip = (zoneIdx >= 0 ? rawIp.slice(0, zoneIdx) : rawIp).toLowerCase()

  const doubleColonParts = ip.split('::')
  if (doubleColonParts.length > 2) return null

  const parseSide = (side: string): number[] | null => {
    if (!side) return []
    const tokens = side.split(':')
    const out: number[] = []
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null
        const v4 = parseIpv4ToUint32(tok)
        if (v4 === null) return null
        out.push((v4 >>> 16) & 0xffff, v4 & 0xffff)
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null
        out.push(parseInt(tok, 16))
      }
    }
    return out
  }

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0])
    return groups && groups.length === 8 ? groups : null
  }

  const left = parseSide(doubleColonParts[0])
  const right = parseSide(doubleColonParts[1])
  if (!left || !right) return null
  const missing = 8 - (left.length + right.length)
  if (missing < 1) return null
  return [...left, ...new Array<number>(missing).fill(0), ...right]
}

export function isBlockedIp(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '')
  if (!cleaned) return true
  if (cleaned.includes('%')) return true

  const version = net.isIP(cleaned)
  if (version === 4) {
    const v4 = parseIpv4ToUint32(cleaned)
    return v4 === null ? true : isBlockedIpv4Uint32(v4)
  }

  if (version === 6) {
    const g = parseIpv6Groups(cleaned)
    if (!g) return true

    const allZero = g.every((x) => x === 0)
    if (allZero) return true

    const isLoopback =
      g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0 && g[7] === 1
    if (isLoopback) return true

    const isIpv4Mapped =
      g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && (g[5] === 0xffff || g[5] === 0)
    if (isIpv4Mapped) {
      const embeddedV4 = (((g[6] << 16) | g[7]) >>> 0)
      return isBlockedIpv4Uint32(embeddedV4)
    }

    if (g[0] === 0x0064 && g[1] === 0xff9b) {
      if (g[2] === 0x0001) return true
      if (g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
        const embeddedV4 = (((g[6] << 16) | g[7]) >>> 0)
        return isBlockedIpv4Uint32(embeddedV4)
      }
    }

    if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true
    if (g[0] === 0x2001 && g[1] === 0x0db8) return true
    if (g[0] === 0x2002) {
      const embeddedV4 = (((g[1] << 16) | g[2]) >>> 0)
      if (isBlockedIpv4Uint32(embeddedV4)) return true
    }
    if ((g[0] & 0xfe00) === 0xfc00) return true
    if ((g[0] & 0xffc0) === 0xfe80) return true
    if ((g[0] & 0xffc0) === 0xfec0) return true
    if ((g[0] & 0xff00) === 0xff00) return true

    return false
  }

  return true
}

export function validateRemoteUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return { ok: false, reason: 'Invalid URL' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Blocked protocol: ${parsed.protocol}` }
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, reason: 'URLs with embedded credentials are not allowed' }
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, '')
  if (!rawHost) {
    return { ok: false, reason: 'Missing hostname' }
  }

  if (
    rawHost === 'localhost' ||
    rawHost.endsWith('.localhost') ||
    rawHost.endsWith('.local') ||
    rawHost.endsWith('.internal')
  ) {
    return { ok: false, reason: `Blocked hostname: ${rawHost}` }
  }

  const unbracketed = rawHost.replace(/^\[|\]$/g, '')
  if (net.isIP(unbracketed) !== 0 && isBlockedIp(unbracketed)) {
    return { ok: false, reason: `Blocked IP address: ${unbracketed}` }
  }

  return { ok: true, url: parsed }
}
