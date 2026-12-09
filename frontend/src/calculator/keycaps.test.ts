import { describe, expect, test } from 'vitest'
import { keycaps, keycapFor } from './keycaps'

describe('keycaps', () => {
  test('has 22 keys with distinct labels', () => {
    const labels = keycaps.map(({ label }) => label)
    expect(labels).toHaveLength(22)
    expect(new Set(labels).size).toBe(22)
  })

  test('fills a grid of 6 rows and 4 columns', () => {
    const columns = keycaps.reduce((total, { wide }) => total + (wide ? 2 : 1), 0)
    expect(columns).toBe(6 * 4)
  })

  test('assigns each keyboard shortcut to one key only', () => {
    const shortcuts = keycaps.flatMap(({ shortcuts }) => shortcuts)
    expect(new Set(shortcuts).size).toBe(shortcuts.length)
  })
})

describe('keycapFor', () => {
  test.each([
    ['7', { kind: 'digit', digit: '7' }],
    ['.', { kind: 'point' }],
    [',', { kind: 'point' }],
    ['+', { kind: 'operator', operator: 'add' }],
    ['-', { kind: 'operator', operator: 'subtract' }],
    ['*', { kind: 'operator', operator: 'multiply' }],
    ['x', { kind: 'operator', operator: 'multiply' }],
    ['X', { kind: 'operator', operator: 'multiply' }],
    ['/', { kind: 'operator', operator: 'divide' }],
    ['^', { kind: 'operator', operator: 'power' }],
    ['%', { kind: 'percent' }],
    ['r', { kind: 'sqrt' }],
    ['Enter', { kind: 'equals' }],
    ['=', { kind: 'equals' }],
    ['Backspace', { kind: 'backspace' }],
    ['Escape', { kind: 'clear' }],
  ])('maps %s to %j', (pressed, key) => {
    expect(keycapFor(pressed)?.key).toEqual(key)
  })

  test.each(['a', 'Tab', 'Shift', 'F5', ' ', 'enter'])('maps "%s" to no key', (pressed) => {
    expect(keycapFor(pressed)).toBeUndefined()
  })
})
