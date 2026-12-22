import { assert, describe, test } from 'orca/testing'
import { DEFAULT_SANS_STACK, resolveProseSansFont } from './typography'

describe('prose sans-serif font resolution', () => {
  test('strips monospace fonts from --orca-font-sans while preserving proportional sans', () => {
    const resolved = resolveProseSansFont(
      '"Maple Mono NF CN", "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    )
    assert.doesNotMatch(resolved, /Maple Mono/i)
    assert.match(resolved, /"Geist"/)
    assert.match(resolved, /-apple-system/)
    assert.match(resolved, /sans-serif/)
  })

  test('preserves normal proportional UI font stacks untouched', () => {
    const stack = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    assert.equal(resolveProseSansFont(stack), stack)
  })

  test('falls back to system sans-serif when input is empty or purely monospace', () => {
    assert.equal(resolveProseSansFont(''), DEFAULT_SANS_STACK)
    assert.equal(resolveProseSansFont('"SF Mono", Menlo, monospace'), DEFAULT_SANS_STACK)
  })
})
