import { describe, expect, test } from 'vitest'
import { THEME_NAMES, THEMES } from '../src/ui/themes.ts'

/** Relative luminance of a color such as "#0b1d5c", as defined in WCAG 2.2. */
const luminance = (color: string): number => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

const contrast = (first: string, second: string): number => {
  const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

describe.each(THEME_NAMES)('theme %s', (name) => {
  const { ink, paper, tint, accent, alert } = THEMES[name].colors

  test.each([
    ['paper', paper],
    ['tint', tint],
    ['accent', accent],
  ])('has text with a contrast of at least 7 on %s', (_, background) => {
    expect(contrast(ink, background)).toBeGreaterThanOrEqual(7)
  })

  test('has alerts with a contrast of at least 4.5', () => {
    expect(contrast(alert, paper)).toBeGreaterThanOrEqual(4.5)
  })
})
