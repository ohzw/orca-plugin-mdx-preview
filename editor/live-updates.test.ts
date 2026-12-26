import { assert, mockEditorHost, test } from 'orca/testing'
import { createDocumentImageLoader } from './images'
import { followLiveUpdates, type LiveUpdatesClock } from './live-updates'
import { startPreview } from './sync'

interface Update {
  at: number
  text: string
}

interface SimulationOptions {
  updates: Update[]
  /** Time one render blocks the page. */
  cost: number
  /** Time the page is still blocked after the task that rendered. */
  paint?: number
  visible?: boolean
  onRender?: (text: string) => void
  /** Renders every update in turn, as the preview did before updates were merged. */
  inTurn?: boolean
}

/** One page thread: tasks run one at a time, in the order in which they became due. */
function simulate(options: SimulationOptions) {
  let now = 0
  let seq = 0
  const tasks: { at: number; seq: number; run: () => void }[] = []
  const post = (at: number, run: () => void): void => void tasks.push({ at, seq: seq++, run })

  const renders: { text: string; startedAt: number; doneAt: number }[] = []
  const errors: unknown[] = []
  let waits = 0
  let timers = 0
  const render = (text: string): void => {
    const startedAt = now
    now += options.cost
    renders.push({ text, startedAt, doneAt: now })
    options.onRender?.(text)
  }

  const clock: LiveUpdatesClock = {
    now: () => now,
    setTimeout: (callback, ms) => {
      timers++
      post(now + ms, callback)
    },
    afterQueuedMessages: (callback) => post(now, callback),
    isVisible: () => options.visible ?? true
  }
  let deliver = (_text: string): void => {}
  const session = {
    value: 'initial',
    onReplace(handler: (text: string) => void) {
      deliver = handler
      return { dispose() {} }
    }
  }
  if (options.inTurn) session.onReplace(render)
  else followLiveUpdates(session, { render, onWaiting: () => void waits++ }, clock)

  for (const { at, text } of options.updates) post(at, () => deliver(text))
  while (tasks.length > 0) {
    tasks.sort((a, b) => a.at - b.at || a.seq - b.seq)
    const task = tasks.shift()!
    now = Math.max(now, task.at)
    const before = renders.length
    try {
      task.run()
    } catch (error) {
      errors.push(error)
    }
    if (renders.length > before) now += options.paint ?? 0
  }
  return { renders, errors, waits, timers, texts: renders.map((r) => r.text) }
}

const every = (intervalMs: number, count: number): Update[] =>
  Array.from({ length: count }, (_, i) => ({ at: i * intervalMs, text: `text ${i}` }))

test('a burst through the editor session renders its first and its newest text only', async () => {
  const host = mockEditorHost({ text: 'initial' })
  const preview = await startPreview()
  const rendered: string[] = []
  followLiveUpdates(
    preview,
    { render: (text) => void rendered.push(text), onWaiting() {} },
    {
      now: () => performance.now(),
      setTimeout: (callback, ms) => void setTimeout(callback, ms),
      afterQueuedMessages: (callback) => void setTimeout(callback, 5),
      isVisible: () => true
    }
  )

  for (let i = 0; i < 20; i++) host.replace(`text ${i}`)
  await host.flush()
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.deepEqual(rendered, ['text 0', 'text 19'])
  assert.deepEqual(host.edits, [])

  preview.dispose()
  host.dispose()
})

test('merges the updates that queue up during a render and the paint after it', () => {
  const { texts } = simulate({ updates: every(0, 50), cost: 400, paint: 40 })
  assert.deepEqual(texts, ['text 0', 'text 49'])
})

test('leaves time for input between renders while updates are merged', () => {
  const { renders } = simulate({ updates: every(50, 40), cost: 300 })
  assert.equal(renders.at(-1)?.text, 'text 39')
  assert.ok(renders.length < 8)
  for (let i = 1; i < renders.length; i++) {
    assert.equal(renders[i].startedAt - renders[i - 1].doneAt, 300)
  }
})

test('keeps rendering during a long stream of very slow renders', () => {
  const { renders } = simulate({ updates: every(50, 400), cost: 4000 })
  assert.ok(renders.length > 3)
  for (let i = 1; i < renders.length; i++) {
    assert.ok(renders[i].startedAt - renders[i - 1].doneAt <= 1000)
  }
})

test('shows no text later than rendering every update in turn', () => {
  const streams: Update[][] = []
  for (const interval of [0, 5, 16, 50, 90, 100, 110, 130, 160, 200, 370]) {
    for (const count of [1, 2, 3, 7, 40]) streams.push(every(interval, count))
  }
  // Uneven streams: bursts and pauses from a fixed sequence
  let state = 7
  for (let s = 0; s < 300; s++) {
    let at = 0
    streams.push(
      Array.from({ length: 25 }, (_, i) => {
        state = (state * 48271) % 2147483647
        at += state % 3 === 0 ? 0 : state % 260
        return { at, text: `text ${i}` }
      })
    )
  }
  for (const cost of [5, 30, 100, 400]) {
    for (const updates of streams) {
      const inTurn = simulate({ updates, cost, paint: cost / 20, inTurn: true })
      const merged = simulate({ updates, cost, paint: cost / 20 })
      assert.equal(merged.texts.at(-1), inTurn.texts.at(-1))
      for (const { text, doneAt } of merged.renders) {
        const before = inTurn.renders.find((r) => r.text === text)!.doneAt
        assert.ok(doneAt <= before + 0.001, `${text}: ${doneAt} ms, in turn ${before} ms`)
      }
    }
  }
})

test('uses no timers on a page nobody sees, and still ends on the newest text', () => {
  const { texts, timers } = simulate({ updates: every(20, 40), cost: 300, visible: false })
  assert.equal(timers, 0)
  assert.equal(texts.at(-1), 'text 39')
  assert.ok(texts.length < 8)
})

test('reports waiting text once per render, and never for a single update', () => {
  assert.equal(simulate({ updates: every(500, 5), cost: 100 }).waits, 0)
  assert.equal(simulate({ updates: every(0, 50), cost: 100 }).waits, 1)
})

test('skips text that is already shown, but not while other text waits', () => {
  const at = (...texts: string[]): Update[] => texts.map((text) => ({ at: 0, text }))
  assert.deepEqual(simulate({ updates: at('initial'), cost: 100 }).texts, [])
  assert.deepEqual(simulate({ updates: at('a', 'a'), cost: 100 }).texts, ['a'])
  // Waiting for 'b' stopped the image requests of 'a', so 'a' needs a new render
  assert.deepEqual(simulate({ updates: at('a', 'b', 'a'), cost: 100 }).texts, ['a', 'a'])
})

test('a render that throws does not block later updates or a retry of the same text', () => {
  let failures = 1
  const { texts, errors } = simulate({
    updates: [
      { at: 0, text: 'bad' },
      { at: 10, text: 'bad' },
      { at: 900, text: 'good' }
    ],
    cost: 100,
    onRender: (text) => {
      if (text === 'bad' && failures-- > 0) throw new Error('render failed')
    }
  })
  assert.deepEqual(texts, ['bad', 'bad', 'good'])
  assert.equal(errors.length, 1)
})

test('waiting text stops the image requests of the shown text, and its own render loads them', async () => {
  const requested: string[] = []
  const loader = createDocumentImageLoader({
    bridge: {
      locate: async () => ({ files: [], root: null }),
      fetchImage: async ({ src }) => {
        requested.push(src)
        return { status: 'missing', reason: 'not-found' }
      }
    }
  })
  const figure = {
    dataset: { imageSrc: './a.png' },
    classList: { add() {} },
    querySelector: () => ({ textContent: '', hidden: true })
  }
  const article = { querySelectorAll: () => [figure] } as unknown as HTMLElement

  const superseded = loader.hydrate(article, 'old text')
  loader.cancel()
  await superseded
  assert.deepEqual(requested, [])

  await loader.hydrate(article, 'new text')
  assert.deepEqual(requested, ['./a.png'])
})
