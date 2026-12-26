/** Shortest rest between renders: about one display frame. */
const MIN_REST_MS = 16
/** Longest rest between renders, so the preview keeps moving during a long stream of updates. */
const MAX_REST_MS = 1000

export interface LiveUpdatesClock {
  now(): number
  setTimeout(callback: () => void, ms: number): number
  clearTimeout(id: number): void
}

export interface LiveUpdates {
  push(text: string): void
  /** Drops the text that is still waiting to be rendered. */
  dispose(): void
}

const windowClock: LiveUpdatesClock = {
  now: () => performance.now(),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => window.clearTimeout(id)
}

/**
 * Renders external updates, keeping only the newest text while the page rests after a render.
 * The rest is as long as that render took, which leaves about half of the time for input. A short
 * fixed rest would run out while a slow page still paints, and queued updates would not merge.
 * Uses timers because `requestAnimationFrame` does not run in hidden frames.
 */
export function createLiveUpdates(
  initialText: string,
  render: (text: string) => void,
  clock: LiveUpdatesClock = windowClock
): LiveUpdates {
  let shown: string | null = initialText
  let pending: string | null = null
  let timer: number | null = null
  let restUntil = 0

  const dropPending = (): void => {
    if (timer !== null) clock.clearTimeout(timer)
    timer = null
    pending = null
  }

  const show = (text: string): void => {
    dropPending()
    // Unknown until the render succeeds, so the same text is tried again after a throw
    shown = null
    const startedAt = clock.now()
    try {
      render(text)
      shown = text
    } finally {
      const endedAt = clock.now()
      restUntil = endedAt + Math.min(MAX_REST_MS, Math.max(MIN_REST_MS, endedAt - startedAt))
    }
  }

  return {
    push(text) {
      if (text === shown) {
        dropPending()
        return
      }
      const restMs = restUntil - clock.now()
      if (restMs <= 0) {
        show(text)
        return
      }
      pending = text
      timer ??= clock.setTimeout(() => {
        if (pending !== null) show(pending)
      }, restMs)
    },
    dispose: dropPending
  }
}
