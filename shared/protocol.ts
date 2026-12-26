// Shared panel <-> worker protocol contract and constants.
// Imported by both editor/ and worker/ so plugin.request and panels.handle stay typed end to end.

/**
 * Chunk size in binary bytes: multiple of 3 (384 KiB -> 512 KiB base64),
 * safely under Orca's 1 MiB plugin.request payload cap.
 */
export const CHUNK_BYTES = 3 * 128 * 1024

/** Maximum image size supported for local and remote loading (24 MiB). */
export const MAX_IMAGE_BYTES = 24 * 1024 * 1024

export type DocumentFingerprint = {
  hash: string
  length: number
  bytes: number
  lines: number
}

export type DocumentLocation = {
  files: string[]
  root: string | null
}

export type LocateInput = {
  fingerprint: DocumentFingerprint
  /** Location from an earlier answer. When set, the worker checks it and never scans directories. */
  known?: DocumentLocation
}

export type LocateOutput = DocumentLocation & {
  /** The `known` file is still there, but its text on disk differs from the fingerprint. */
  knownExists?: boolean
}

export type ImageMissingReason =
  | 'not-found'
  | 'remote-disabled'
  | 'blocked'
  | 'too-large'
  | 'unsupported'
  | 'fetch-error'

export type ImageRequestInput = {
  src: string
  docFiles?: string[]
  root?: string | null
  offset?: number
  etag?: string
  hintPaths?: string[]
}

export type ImageRequestOutput =
  | {
      status: 'missing'
      reason?: ImageMissingReason
      message?: string
    }
  | {
      status: 'unchanged'
      etag: string
    }
  | {
      status: 'data'
      mime: string
      size: number
      etag: string
      offset: number
      data: string
      done: boolean
    }

export type SettingsChangedEvent = {
  key: string
}

declare module 'orca' {
  interface PluginRequests {
    /** Locate the open .mdx document on disk by normalized content fingerprint. */
    'mdx.locate': { input: LocateInput; output: LocateOutput }
    /** Resolve and stream a local or remote image chunk by chunk. */
    'mdx.image': { input: ImageRequestInput; output: ImageRequestOutput }
  }
  interface PluginPanelEvents {
    /** Notifies open MDX preview tabs when plugin settings change. */
    'mdx.settingsChanged': SettingsChangedEvent
  }
}
