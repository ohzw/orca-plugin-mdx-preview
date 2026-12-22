import { assert, describe, test } from 'orca/testing'
import {
  DEFAULT_MARKDOWN_FONT_SIZE,
  DEFAULT_SANS_STACK,
  resolveMarkdownFontSize,
  resolveProseSansFont
} from './typography'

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

describe('markdown font size resolution', () => {
  test('matches Orca native Markdown preview 14px base and tracks editor zoom 1:1', () => {
    assert.equal(resolveMarkdownFontSize(undefined), DEFAULT_MARKDOWN_FONT_SIZE)
    assert.equal(resolveMarkdownFontSize(null), DEFAULT_MARKDOWN_FONT_SIZE)
    assert.equal(resolveMarkdownFontSize(0), DEFAULT_MARKDOWN_FONT_SIZE)
    assert.equal(resolveMarkdownFontSize(Number.NaN), DEFAULT_MARKDOWN_FONT_SIZE)
    assert.equal(resolveMarkdownFontSize(14), 14)
    assert.equal(resolveMarkdownFontSize(16), 16)
    assert.equal(resolveMarkdownFontSize(12), 12)
  })

  test('clamps font size to Orca native 8px..32px zoom bounds', () => {
    assert.equal(resolveMarkdownFontSize(4), 8)
    assert.equal(resolveMarkdownFontSize(48), 32)
  })
})
