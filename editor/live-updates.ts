import type { PreviewSession } from './sync'

/** Longest rest between two renders, so the preview keeps moving during a long stream of updates. */
const MAX_REST_MS = 1000

export interface LiveUpdatesClock {
  now(): number
  setTimeout(callback: () => void, ms: number): void
  /** Runs `callback` once every message that has already reached the page is handled. */
  afterQueuedMessages(callback: () => void): void
  /** False when nobody sees the page: input needs no time there, and the browser holds timers back. */
  isVisible(): boolean
}

const windowClock: LiveUpdatesClock = {
  now: () => performance.now(),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  afterQueuedMessages(callback) {
    const { port1, port2 } = new MessageChannel()
    // Two hops: a message from another process is queued twice before its handler runs
    let hops = 2
    port1.onmessage = () => {
      if (--hops > 0) {
        port2.postMessage(null)
        return
      }
      port1.close()
      callback()
    }
    port2.postMessage(null)
  },
  isVisible: () => !document.hidden && window.innerWidth > 0
}

export interface LiveUpdatesOptions {
  render(text: string): void
  /** Newer text waits for its turn, so unfinished work for the shown text is wasted. */
  onWaiting(): void
}

/**
 * Renders the external updates of a session. An update to an idle page renders at once. Updates
 * that queue up during a render merge into the newest one, which renders next.
 *
 * Merged updates save renders. Part of that time is left free for input, but the newest text
 * never starts later than it would if every update were rendered in turn.
 */
export function followLiveUpdates(
  session: Pick<PreviewSession, 'value' | 'onReplace'>,
  options: LiveUpdatesOptions,
  clock: LiveUpdatesClock = windowClock
): void {
  let shown: string | null = session.value
  let pending: string | null = null
  let busy = false
  let renderMs = 0
  /** When the newest text would be done if every update were rendered in turn. */
  let inTurnDoneAt = 0

  const show = (text: string): void => {
    const waited = pending !== null
    pending = null
    busy = true
    // Unknown until the render succeeds, so the same text is tried again after a throw
    shown = null
    const startedAt = clock.now()
    try {
      options.render(text)
      shown = text
    } finally {
      const endedAt = clock.now()
      renderMs = endedAt - startedAt
      if (!waited) inTurnDoneAt = endedAt
      clock.afterQueuedMessages(settle)
    }
  }

  const showPending = (): void => {
    if (pending === null) busy = false
    else show(pending)
  }

  const settle = (): void => {
    const spareMs = inTurnDoneAt - renderMs - clock.now()
    const restMs = Math.min(spareMs, renderMs, MAX_REST_MS)
    if (pending !== null && restMs > 0 && clock.isVisible()) {
      clock.setTimeout(showPending, restMs)
    } else {
      showPending()
    }
  }

  session.onReplace((text) => {
    if (pending === null && text === shown) return
    inTurnDoneAt = Math.max(inTurnDoneAt, clock.now()) + renderMs
    if (!busy) {
      show(text)
      return
    }
    if (pending === null) options.onWaiting()
    pending = text
  })
}
