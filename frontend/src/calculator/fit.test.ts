import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { fit, MAX_SIZE, MAX_STRETCH, MIN_STRETCH, widthInEm } from './fit'

/**
 * Returns the fraction of the display width that `text` occupies at the size
 * and stretch that `fit` returns for it.
 */
const filled = (text: string): number => {
  const { size, stretch } = fit(text)
  return (widthInEm(text, stretch) * size) / 100
}

describe('fit', () => {
  test('sets a short number at the largest size in the widest glyphs', () => {
    expect(fit('0')).toEqual({ size: MAX_SIZE, stretch: MAX_STRETCH })
    expect(fit('48')).toEqual({ size: MAX_SIZE, stretch: MAX_STRETCH })
  })

  test('narrows the glyphs of a medium number and keeps the largest size', () => {
    const { size, stretch } = fit('1,024')
    expect(size).toBe(MAX_SIZE)
    expect(stretch).toBeGreaterThan(MIN_STRETCH)
    expect(stretch).toBeLessThan(MAX_STRETCH)
    expect(filled('1,024')).toBeCloseTo(0.97, 2)
  })

  test('reduces the size of a long number and uses the narrowest glyphs', () => {
    const { size, stretch } = fit('1,234,567,890,123,456')
    expect(stretch).toBe(MIN_STRETCH)
    expect(size).toBeLessThan(MAX_SIZE)
    expect(filled('1,234,567,890,123,456')).toBeCloseTo(0.97, 2)
  })

  test('returns a size and a stretch for a longer number that are not above those for a shorter one', () => {
    const numbers = Array.from({ length: 21 }, (_, i) => '8'.repeat(i + 1))
    const fits = numbers.map(fit)
    fits.slice(1).forEach((next, i) => {
      const previous = fits[i]
      expect(next.size).toBeLessThanOrEqual(previous?.size ?? 0)
      expect(next.stretch).toBeLessThanOrEqual(previous?.stretch ?? 0)
    })
  })

  test('returns a fit within the display width for any text of up to 24 characters', () => {
    const displayText = fc.string({
      unit: fc.constantFrom(...Array.from('0123456789,.−E')),
      minLength: 1,
      maxLength: 24,
    })
    fc.assert(
      fc.property(displayText, (text) => {
        expect(filled(text)).toBeLessThanOrEqual(0.98)
      }),
    )
  })
})
