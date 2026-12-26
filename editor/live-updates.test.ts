import { assert, test } from 'orca/testing'
import { createLiveUpdates } from './live-updates'

/** Manual clock: time moves only through `advance`, the cost of each render and the paint after it. */
function setup(options: { cost?: number; paint?: number; onRender?: (text: string) => void } = {}) {
  let now = 5000
  let nextId = 1
  const timers = new Map<number, { at: number; callback: () => void }>()
  const rendered: { text: string; at: number }[] = []

  const updates = createLiveUpdates(
    'initial',
    (text) => {
      rendered.push({ text, at: now })
      now += options.cost ?? 0
      options.onRender?.(text)
    },
    {
      now: () => now,
      setTimeout(callback, ms) {
        timers.set(nextId, { at: now + ms, callback })
        return nextId++
      },
      clearTimeout: (id) => void timers.delete(id)
    }
  )

  const advance = (ms: number): void => {
    const target = now + ms
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0])
      now = Math.max(now, due[1].at)
      due[1].callback()
    }
    now = Math.max(now, target)
  }

  /** Pushes on a fixed schedule; updates that come due during a render arrive right after it. */
  const stream = (count: number, intervalMs: number): void => {
    const startedAt = now
    for (let i = 0; i < count; i++) {
      advance(startedAt + i * intervalMs - now)
      const before = rendered.length
      updates.push(`text ${i}`)
      if (rendered.length > before) now += options.paint ?? 0
    }
  }

  return {
    updates,
    advance,
    stream,
    rendered,
    texts: () => rendered.map((r) => r.text),
    /** Moves time without running timers, as in a frame whose timers are held back. */
    advanceWithoutTimers: (ms: number) => void (now += ms)
  }
}

test('renders the first update after idle at once', () => {
  const { updates, texts, advance } = setup({ cost: 100 })
  updates.push('a')
  assert.deepEqual(texts(), ['a'])
  advance(5000)
  updates.push('b')
  assert.deepEqual(texts(), ['a', 'b'])
})

test('a burst renders its first and its newest text only', () => {
  const { updates, texts, advance } = setup({ cost: 100 })
  for (let i = 0; i < 50; i++) updates.push(`text ${i}`)
  advance(5000)
  assert.deepEqual(texts(), ['text 0', 'text 49'])
})

test('skips text that is already shown, and drops older waiting text', () => {
  const { updates, texts, advance } = setup({ cost: 100 })
  updates.push('initial')
  assert.deepEqual(texts(), [])
  updates.push('a')
  updates.push('b')
  updates.push('a')
  advance(5000)
  assert.deepEqual(texts(), ['a'])
})

test('does not delay updates when the page has time to rest between them', () => {
  const { stream, rendered } = setup({ cost: 100 })
  stream(4, 200)
  assert.deepEqual(rendered.map((r) => r.at), [5000, 5200, 5400, 5600])
})

test('merges queued updates when painting delays them after a render', () => {
  const { stream, texts, advance } = setup({ cost: 400, paint: 40 })
  stream(50, 0)
  advance(5000)
  assert.deepEqual(texts(), ['text 0', 'text 49'])
})

test('rests as long as the last render took', () => {
  const { stream, rendered, advance } = setup({ cost: 300 })
  stream(40, 50)
  advance(5000)
  assert.equal(rendered.at(-1)?.text, 'text 39')
  assert.ok(rendered.length > 2)
  for (let i = 1; i < rendered.length; i++) {
    assert.equal(rendered[i].at - rendered[i - 1].at, 600)
  }
})

test('keeps rendering during a long stream of slow renders', () => {
  const { stream, rendered } = setup({ cost: 4000 })
  stream(400, 50)
  assert.ok(rendered.length > 2)
  for (let i = 1; i < rendered.length; i++) {
    const idle = rendered[i].at - (rendered[i - 1].at + 4000)
    assert.ok(idle <= 1050, `waited ${idle} ms after a render`)
  }
})

test('an update after the rest renders even when the timer is held back', () => {
  const { updates, texts, advance, advanceWithoutTimers } = setup({ cost: 100 })
  updates.push('a')
  updates.push('b')
  advanceWithoutTimers(500)
  updates.push('c')
  assert.deepEqual(texts(), ['a', 'c'])
  advance(5000)
  assert.deepEqual(texts(), ['a', 'c'])
})

test('a render that throws does not block later updates or a retry of the same text', () => {
  let failures = 1
  const { updates, texts, advance } = setup({
    cost: 100,
    onRender: (text) => {
      if (text === 'bad' && failures-- > 0) throw new Error('render failed')
    }
  })
  assert.throws(() => updates.push('bad'), /render failed/)
  updates.push('bad')
  advance(5000)
  assert.deepEqual(texts(), ['bad', 'bad'])
  updates.push('good')
  assert.deepEqual(texts(), ['bad', 'bad', 'good'])
})

test('dispose drops the waiting text', () => {
  const { updates, texts, advance } = setup({ cost: 100 })
  updates.push('a')
  updates.push('b')
  updates.dispose()
  advance(5000)
  assert.deepEqual(texts(), ['a'])
})
