import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { MAX_IMAGE_BYTES } from '../shared/protocol'
import { sha256Hex } from '../shared/fingerprint'
import { isBlockedIp, validateRemoteUrl } from './security'

export const MAX_REMOTE_REDIRECTS = 5
export const REMOTE_TIMEOUT_MS = 15_000
export const REMOTE_CACHE_TTL_MS = 60_000
export const REMOTE_CACHE_MAX_BYTES = 48 * 1024 * 1024
export const REMOTE_CACHE_MAX_ENTRIES = 64
/**
 * Hard limit for every remote image body held by the worker: downloads in progress, images being
 * read by a preview, and idle cache entries. Further downloads wait. It fits the four images one
 * preview loads at once, at their largest, and leaves room for ordinary images while those stall
 * or are abandoned. (A body sent without a length is briefly held twice, one image at a time.)
 */
export const REMOTE_MEMORY_MAX_BYTES = 5 * MAX_IMAGE_BYTES
/** A transfer with no chunk request for this long is treated as abandoned. */
export const REMOTE_TRANSFER_IDLE_MS = 2_000

const ALLOWED_REMOTE_MIMES: Readonly<Record<string, string>> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/gif': 'image/gif',
  'image/webp': 'image/webp',
  'image/svg+xml': 'image/svg+xml',
  'image/avif': 'image/avif',
  'image/bmp': 'image/bmp',
  'image/x-icon': 'image/x-icon',
  'image/vnd.microsoft.icon': 'image/x-icon',
  'image/apng': 'image/apng'
}

export interface RemoteImageEntry {
  bytes: Buffer
  mime: string
  etag: string
  fetchedAt: number
  /** Transfers currently reading this entry; it is not evicted while they stay active. */
  transfers: number
  lastReadAt: number
}

export type RemoteFetchOutcome =
  | { ok: true; entry: RemoteImageEntry }
  | { ok: false; reason: 'blocked' | 'too-large' | 'unsupported' | 'fetch-error'; message: string }

export interface ResolvedAddress {
  address: string
  family: 4 | 6
}

export type DnsLookupFn = (hostname: string) => Promise<ResolvedAddress[]>

export interface TransportRequest {
  url: URL
  resolvedAddress: ResolvedAddress
  timeoutMs: number
  maxBytes: number
  /** Resolves once `bytes` of memory are set aside; call at most once, before reading the body. */
  reserve: (bytes: number) => Promise<void>
}

export interface TransportResponse {
  statusCode: number
  headers: Record<string, string | string[] | undefined>
  body: Buffer
}

export type HttpTransportFn = (req: TransportRequest) => Promise<TransportResponse>

export interface RemoteFetcherOptions {
  dnsLookup?: DnsLookupFn
  transport?: HttpTransportFn
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  cacheTtlMs?: number
  cacheMaxBytes?: number
  cacheMaxEntries?: number
  memoryMaxBytes?: number
  transferIdleMs?: number
}

interface RemoteDownload {
  readers: number
  reservedBytes: number
}

export async function defaultDnsLookup(hostname: string): Promise<ResolvedAddress[]> {
  const unbracketed = hostname.replace(/^\[|\]$/g, '')
  const ipVersion = net.isIP(unbracketed)
  if (ipVersion === 4 || ipVersion === 6) {
    return [{ address: unbracketed, family: ipVersion }]
  }
  const results = await dns.promises.lookup(unbracketed, { all: true, verbatim: true })
  return results.map((r) => ({
    address: r.address,
    family: r.family === 6 ? 6 : 4
  }))
}

export function sniffImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png'
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (buf.length >= 6) {
    const header6 = buf.subarray(0, 6).toString('ascii')
    if (header6 === 'GIF87a' || header6 === 'GIF89a') return 'image/gif'
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp'
  }
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
    return 'image/x-icon'
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii')
    if (brand === 'avif' || brand === 'avis') return 'image/avif'
  }
  // Check for SVG XML prefix in first 512 bytes
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trimStart()
  if (/^(?:<\?xml[\s\S]*?\?>\s*)?(?:<!DOCTYPE\s+svg[\s\S]*?>\s*)?<svg[\s>]/i.test(head)) {
    return 'image/svg+xml'
  }
  return null
}

function resolveRemoteMime(contentTypeHeader: string | string[] | undefined, body: Buffer): string | null {
  const raw = Array.isArray(contentTypeHeader) ? contentTypeHeader[0] : contentTypeHeader
  if (typeof raw === 'string' && raw.trim()) {
    const mediaType = raw.split(';')[0].trim().toLowerCase()
    if (mediaType in ALLOWED_REMOTE_MIMES) {
      return ALLOWED_REMOTE_MIMES[mediaType]
    }
    // Only sniff when server explicitly sent generic binary octet-stream
    if (mediaType === 'application/octet-stream' || mediaType === 'binary/octet-stream') {
      return sniffImageMimeFromBytes(body)
    }
    return null
  }
  return sniffImageMimeFromBytes(body)
}

class PayloadTooLargeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PayloadTooLargeError'
  }
}

export function defaultHttpTransport(req: TransportRequest): Promise<TransportResponse> {
  return new Promise((resolve, reject) => {
    const isHttps = req.url.protocol === 'https:'
    const mod = isHttps ? https : http
    const port = req.url.port ? Number(req.url.port) : isHttps ? 443 : 80

    const requestOptions: https.RequestOptions = {
      protocol: req.url.protocol,
      hostname: req.url.hostname.replace(/^\[|\]$/g, ''),
      port,
      path: `${req.url.pathname}${req.url.search}`,
      method: 'GET',
      headers: {
        'User-Agent': 'Orca-MDX-Preview/0.1',
        Accept: 'image/*,*/*;q=0.5',
        'Accept-Encoding': 'identity'
      },
      // Pin the connection strictly to the already-validated IP address to prevent DNS rebinding
      lookup: (_hostname, options, callback) => {
        if (options && typeof options === 'object' && 'all' in options && options.all) {
          callback(null, [{ address: req.resolvedAddress.address, family: req.resolvedAddress.family }])
        } else {
          callback(null, req.resolvedAddress.address, req.resolvedAddress.family)
        }
      },
      servername: isHttps && net.isIP(req.url.hostname.replace(/^\[|\]$/g, '')) === 0 ? req.url.hostname : undefined
    }

    // An idle keep-alive socket keeps these closures alive, so once settled they must not reach the
    // body: neither through the promise nor through the read buffers below
    let pending: { resolve: typeof resolve; reject: typeof reject } | null = { resolve, reject }
    const finish = (err: Error | null, res?: TransportResponse): void => {
      if (!pending) return
      const settle = pending
      pending = null
      clearTimeout(timer)
      if (err) settle.reject(err)
      else settle.resolve(res!)
    }

    const clientReq = mod.request(requestOptions, (res) => {
      const statusCode = res.statusCode ?? 0
      const headers = res.headers

      // For redirects, drain and return immediately without reading body
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        res.resume()
        finish(null, { statusCode, headers, body: Buffer.alloc(0) })
        return
      }

      const contentLengthHeader = headers['content-length']
      const declaredLen =
        typeof contentLengthHeader === 'string' && /^\d+$/.test(contentLengthHeader)
          ? Number(contentLengthHeader)
          : null
      if (declaredLen !== null && declaredLen > req.maxBytes) {
        res.destroy()
        finish(new PayloadTooLargeError(`Image exceeds ${req.maxBytes} byte limit`))
        return
      }

      res.on('error', (err) => {
        finish(err)
      })

      // The body stays paused, and the timeout stops, while waiting for memory
      clearTimeout(timer)
      const remainingMs = deadline - Date.now()
      void req.reserve(declaredLen ?? req.maxBytes).then(() => {
        if (!pending) return
        timer = setTimeout(onTimeout, remainingMs)

        // With a declared length, fill one buffer so the body is never in memory twice
        let whole = declaredLen === null ? null : Buffer.allocUnsafe(declaredLen)
        let chunks: Buffer[] = []
        let totalBytes = 0

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length
          if (totalBytes > req.maxBytes) {
            res.destroy()
            finish(new PayloadTooLargeError(`Image exceeds ${req.maxBytes} byte limit`))
            return
          }
          if (whole) chunk.copy(whole, totalBytes - chunk.length)
          else chunks.push(chunk)
        })

        res.on('end', () => {
          const body = whole ? whole.subarray(0, totalBytes) : Buffer.concat(chunks, totalBytes)
          whole = null
          chunks = []
          finish(null, { statusCode, headers, body })
        })
      })
    })

    const onTimeout = (): void => {
      clientReq.destroy(new Error('Remote image request timed out'))
    }
    const deadline = Date.now() + req.timeoutMs
    let timer = setTimeout(onTimeout, req.timeoutMs)

    clientReq.on('error', (err) => {
      finish(err)
    })

    clientReq.end()
  })
}

export class RemoteImageFetcher {
  private readonly cache = new Map<string, RemoteImageEntry>()
  private readonly inflight = new Map<
    string,
    { download: RemoteDownload; promise: Promise<RemoteFetchOutcome> }
  >()
  private waiting: Array<{ download: RemoteDownload; bytes: number; grant: () => void }> = []
  private cachedTotalBytes = 0
  private reservedTotalBytes = 0
  private idleTimer: ReturnType<typeof setTimeout> | undefined

  private readonly dnsLookup: DnsLookupFn
  private readonly transport: HttpTransportFn
  private readonly timeoutMs: number
  private readonly maxBytes: number
  private readonly maxRedirects: number
  private readonly cacheTtlMs: number
  private readonly cacheMaxBytes: number
  private readonly cacheMaxEntries: number
  private readonly memoryMaxBytes: number
  private readonly transferIdleMs: number

  constructor(options: RemoteFetcherOptions = {}) {
    this.dnsLookup = options.dnsLookup ?? defaultDnsLookup
    this.transport = options.transport ?? defaultHttpTransport
    this.timeoutMs = options.timeoutMs ?? REMOTE_TIMEOUT_MS
    this.maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES
    this.maxRedirects = options.maxRedirects ?? MAX_REMOTE_REDIRECTS
    this.cacheTtlMs = options.cacheTtlMs ?? REMOTE_CACHE_TTL_MS
    this.cacheMaxBytes = options.cacheMaxBytes ?? REMOTE_CACHE_MAX_BYTES
    this.cacheMaxEntries = options.cacheMaxEntries ?? REMOTE_CACHE_MAX_ENTRIES
    // Never below one image, or its download could wait forever
    this.memoryMaxBytes = Math.max(options.memoryMaxBytes ?? REMOTE_MEMORY_MAX_BYTES, this.maxBytes)
    this.transferIdleMs = options.transferIdleMs ?? REMOTE_TRANSFER_IDLE_MS
  }

  /** Forgets every cached image. Active transfers finish on the bytes they started with. */
  clearCache(): void {
    for (const [key, entry] of this.cache) {
      if (this.isInTransfer(entry)) entry.fetchedAt = -Infinity
      else this.dropFromCache(key, entry)
    }
    this.admitWaiting()
  }

  private isInTransfer(entry: RemoteImageEntry): boolean {
    return entry.transfers > 0 && performance.now() - entry.lastReadAt < this.transferIdleMs
  }

  private isExpired(entry: RemoteImageEntry): boolean {
    return Date.now() - entry.fetchedAt > this.cacheTtlMs
  }

  private dropFromCache(key: string, entry: RemoteImageEntry): void {
    this.cache.delete(key)
    this.cachedTotalBytes -= entry.bytes.length
  }

  private getFromCache(key: string, offset: number): RemoteImageEntry | null {
    const entry = this.cache.get(key)
    // Freshness is decided when a transfer starts, not again for each of its chunks
    if (!entry || (offset === 0 && this.isExpired(entry))) return null

    const active = this.isInTransfer(entry) ? entry.transfers : 0
    entry.transfers = offset === 0 ? active + 1 : Math.max(active, 1)
    entry.lastReadAt = performance.now()
    // Refresh LRU recency
    this.cache.delete(key)
    this.cache.set(key, entry)
    return entry
  }

  private putInCache(key: string, entry: RemoteImageEntry): void {
    const existing = this.cache.get(key)
    if (existing) {
      // Readers of the same version carry on; readers of an older one restart from offset 0
      if (existing.etag === entry.etag && this.isInTransfer(existing)) {
        entry.transfers += existing.transfers
      }
      this.dropFromCache(key, existing)
    }
    this.cache.set(key, entry)
    this.cachedTotalBytes += entry.bytes.length
  }

  /** Evicts idle entries, expired then least recently used, until the limits hold. */
  private makeRoom(incomingBytes: number): boolean {
    const fits = (): boolean =>
      this.cachedTotalBytes + this.reservedTotalBytes + incomingBytes <= this.memoryMaxBytes

    let idleBytes = 0
    for (const [key, entry] of this.cache) {
      if (this.isInTransfer(entry)) continue
      if (this.isExpired(entry)) this.dropFromCache(key, entry)
      else idleBytes += entry.bytes.length
    }
    for (const [key, entry] of this.cache) {
      if (idleBytes <= this.cacheMaxBytes && this.cache.size <= this.cacheMaxEntries && fits()) break
      if (this.isInTransfer(entry)) continue
      this.dropFromCache(key, entry)
      idleBytes -= entry.bytes.length
    }
    return fits()
  }

  private reserve(download: RemoteDownload, bytes: number): Promise<void> {
    return new Promise((grant) => {
      this.waiting.push({ download, bytes, grant })
      this.admitWaiting()
    })
  }

  /**
   * Grants waiting reservations in order. Whoever holds memory never waits for more, and either
   * finishes, times out or goes idle, so the queue always moves.
   */
  private admitWaiting(): void {
    this.makeRoom(0)
    while (this.waiting.length > 0 && this.makeRoom(this.waiting[0].bytes)) {
      const { download, bytes, grant } = this.waiting.shift()!
      download.reservedBytes += bytes
      this.reservedTotalBytes += bytes
      grant()
    }

    // An abandoned transfer sends no signal, so look again when the next one could go idle
    clearTimeout(this.idleTimer)
    let nextIdleAt = Infinity
    for (const entry of this.cache.values()) {
      if (this.isInTransfer(entry)) {
        nextIdleAt = Math.min(nextIdleAt, entry.lastReadAt + this.transferIdleMs)
      }
    }
    if (nextIdleAt !== Infinity) {
      this.idleTimer = setTimeout(() => this.admitWaiting(), nextIdleAt - performance.now() + 1)
    }
  }

  /**
   * Returns the image for one chunk request. Offset 0 starts a transfer, which keeps the image in
   * memory until `endTransfer` or until no chunk is requested for `transferIdleMs`.
   */
  async fetch(rawUrl: string, offset = 0): Promise<RemoteFetchOutcome> {
    const initialCheck = validateRemoteUrl(rawUrl)
    if (!initialCheck.ok) {
      return { ok: false, reason: 'blocked', message: initialCheck.reason }
    }

    const cacheKey = initialCheck.url.toString()
    const cached = this.getFromCache(cacheKey, offset)
    if (cached) {
      return { ok: true, entry: cached }
    }

    const existingInflight = this.inflight.get(cacheKey)
    if (existingInflight) {
      existingInflight.download.readers++
      return existingInflight.promise
    }

    const download: RemoteDownload = { readers: 1, reservedBytes: 0 }
    const promise = this.runDownload(cacheKey, initialCheck.url, download)
    this.inflight.set(cacheKey, { download, promise })
    return promise
  }

  endTransfer(entry: RemoteImageEntry): void {
    entry.transfers = Math.max(0, entry.transfers - 1)
    if (entry.transfers === 0) this.admitWaiting()
  }

  private async runDownload(
    cacheKey: string,
    url: URL,
    download: RemoteDownload
  ): Promise<RemoteFetchOutcome> {
    let entry: RemoteImageEntry | null = null
    try {
      const outcome = await this.fetchUncached(url, (bytes) => this.reserve(download, bytes))
      if (outcome.ok) {
        // Injected transports may not reserve
        if (download.reservedBytes === 0) await this.reserve(download, outcome.entry.bytes.length)
        entry = outcome.entry
      }
      return outcome
    } finally {
      this.inflight.delete(cacheKey)
      this.waiting = this.waiting.filter((w) => w.download !== download)
      this.reservedTotalBytes -= download.reservedBytes
      if (entry) {
        entry.transfers = download.readers
        entry.lastReadAt = performance.now()
        this.putInCache(cacheKey, entry)
      }
      this.admitWaiting()
    }
  }

  private async fetchUncached(
    startUrl: URL,
    reserve: (bytes: number) => Promise<void>
  ): Promise<RemoteFetchOutcome> {
    let currentUrl = startUrl
    const deadline = Date.now() + this.timeoutMs

    for (let redirectCount = 0; redirectCount <= this.maxRedirects; redirectCount++) {
      const syntaxCheck = validateRemoteUrl(currentUrl.toString())
      if (!syntaxCheck.ok) {
        return { ok: false, reason: 'blocked', message: syntaxCheck.reason }
      }

      const remainingMs = deadline - Date.now()
      if (remainingMs <= 0) {
        return { ok: false, reason: 'fetch-error', message: 'Remote image request timed out' }
      }

      let addresses: ResolvedAddress[]
      try {
        addresses = await this.dnsLookup(currentUrl.hostname)
      } catch {
        return { ok: false, reason: 'fetch-error', message: 'DNS lookup failed' }
      }

      if (!addresses || addresses.length === 0) {
        return { ok: false, reason: 'fetch-error', message: 'No DNS records found' }
      }

      // Reject if ANY resolved address falls in a blocked/private/loopback/reserved range
      for (const addr of addresses) {
        if (isBlockedIp(addr.address)) {
          return {
            ok: false,
            reason: 'blocked',
            message: `Blocked resolved IP address: ${addr.address}`
          }
        }
      }

      let response: TransportResponse
      try {
        response = await this.transport({
          url: currentUrl,
          resolvedAddress: addresses[0],
          timeoutMs: remainingMs,
          maxBytes: this.maxBytes,
          reserve
        })
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          return { ok: false, reason: 'too-large', message: err.message }
        }
        return {
          ok: false,
          reason: 'fetch-error',
          message: err instanceof Error ? err.message : 'Network error'
        }
      }

      if (
        response.statusCode === 301 ||
        response.statusCode === 302 ||
        response.statusCode === 303 ||
        response.statusCode === 307 ||
        response.statusCode === 308
      ) {
        const locHeader = response.headers.location
        const loc = Array.isArray(locHeader) ? locHeader[0] : locHeader
        if (!loc) {
          return { ok: false, reason: 'fetch-error', message: 'Redirect missing Location header' }
        }
        if (redirectCount >= this.maxRedirects) {
          return { ok: false, reason: 'fetch-error', message: 'Too many redirects' }
        }
        try {
          currentUrl = new URL(loc, currentUrl)
        } catch {
          return { ok: false, reason: 'blocked', message: 'Invalid redirect URL' }
        }
        continue
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        return {
          ok: false,
          reason: 'fetch-error',
          message: `HTTP ${response.statusCode}`
        }
      }

      if (response.body.length > this.maxBytes) {
        return { ok: false, reason: 'too-large', message: `Image exceeds ${this.maxBytes} byte limit` }
      }

      const mime = resolveRemoteMime(response.headers['content-type'], response.body)
      if (!mime) {
        return { ok: false, reason: 'unsupported', message: 'Response is not a supported image type' }
      }

      const rawEtag = response.headers.etag
      const headerEtag = typeof rawEtag === 'string' && rawEtag.trim() ? rawEtag.trim() : null
      const etag = headerEtag
        ? `remote-${headerEtag}-${response.body.length}`
        : `remote-${sha256Hex(response.body).slice(0, 16)}-${response.body.length}`

      return {
        ok: true,
        entry: {
          bytes: response.body,
          mime,
          etag,
          fetchedAt: Date.now(),
          transfers: 0,
          lastReadAt: 0
        }
      }
    }

    return { ok: false, reason: 'fetch-error', message: 'Too many redirects' }
  }
}
