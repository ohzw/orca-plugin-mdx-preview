import { assert, mockEditorHost, test } from 'orca/testing'
import { startPreview } from './sync'

test('reads initial document without writing any edits back', async () => {
  const host = mockEditorHost({ text: '# Initial MDX\n\n<Note>Hello</Note>' })
  const preview = await startPreview()

  assert.equal(preview.value, '# Initial MDX\n\n<Note>Hello</Note>')
  assert.equal(preview.readOnly, true)
  await host.flush()
  assert.deepEqual(host.edits, [])

  preview.dispose()
  host.dispose()
})

test('updates preview on external document changes without emitting edits', async () => {
  const host = mockEditorHost({ text: '# Draft 1' })
  const preview = await startPreview()
  const received: string[] = []

  const sub = preview.onReplace((next) => {
    received.push(next)
  })

  host.replace('# Draft 2\n\n<Callout type="tip">Updated by agent</Callout>')
  await host.flush()

  assert.equal(preview.value, '# Draft 2\n\n<Callout type="tip">Updated by agent</Callout>')
  assert.deepEqual(received, ['# Draft 2\n\n<Callout type="tip">Updated by agent</Callout>'])
  assert.equal(host.text, '# Draft 2\n\n<Callout type="tip">Updated by agent</Callout>')
  assert.deepEqual(host.edits, [])

  sub.dispose()
  preview.dispose()
  host.dispose()
})
