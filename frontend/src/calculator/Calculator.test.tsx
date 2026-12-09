/**
 * These tests click the buttons of the rendered Calculator component and press
 * keyboard keys. The tests do not send HTTP requests, because `calculate` is a
 * fake function.
 */

import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { describe, expect, test, vi } from 'vitest'
import type { Calculate } from '../api'
import { Calculator } from './Calculator'
import type { Outcome } from './machine'
import { arithmetic } from './testing'

/** This fake `calculate` resolves immediately with the outcome of `arithmetic`. */
const immediate: Calculate = (calculation) => Promise.resolve(arithmetic(calculation))

/**
 * Returns a fake `calculate` whose promises remain pending, together with a
 * `respond` function that resolves the oldest pending promise with the given
 * outcome.
 */
const manual = () => {
  const waiting: ((outcome: Outcome) => void)[] = []
  const calculate = vi.fn<Calculate>(() => new Promise((resolve) => waiting.push(resolve)))
  const respond = (outcome: Outcome): Promise<void> =>
    act(async () => {
      waiting.shift()?.(outcome)
      // The `.then` callback in useCalculator runs one microtask after the
      // promise resolves. Because of this `await`, the callback runs inside
      // act().
      await Promise.resolve()
    })
  return { calculate, respond }
}

const setup = (calculate: Calculate = immediate) => {
  const user = userEvent.setup()
  const view = render(<Calculator calculate={calculate} />)
  return { user, ...view }
}

/** Returns the <output> element of the displayed number, which is found by its ARIA role "status". */
const number = () => screen.getByRole('status')
const display = () => screen.getByRole('region', { name: 'Display' })
const history = () => screen.getByRole('region', { name: 'History' })
const key = (name: string) =>
  within(screen.getByRole('group', { name: 'Keypad' })).getByRole('button', { name })

describe('the keypad', () => {
  test('has a button for every key', () => {
    setup()
    expect(
      within(screen.getByRole('group', { name: 'Keypad' })).getAllByRole('button'),
    ).toHaveLength(22)
  })

  test('clicking keys enters a calculation and shows its result', async () => {
    const { user } = setup()
    await user.click(key('1'))
    await user.click(key('2'))
    await user.click(key('Multiply'))
    expect(display()).toHaveTextContent('12 ×')
    await user.click(key('4'))
    await user.click(key('Equals'))

    expect(number()).toHaveTextContent('48')
    expect(display()).toHaveTextContent('12 × 4 =')
  })

  test('clicking a key does not move the keyboard focus to it', async () => {
    const { user } = setup()
    await user.click(key('5'))
    expect(key('5')).not.toHaveFocus()
  })

  test('each button has its keyboard shortcuts in aria-keyshortcuts', () => {
    setup()
    expect(key('Equals')).toHaveAttribute('aria-keyshortcuts', 'Enter =')
    expect(key('Multiply')).toHaveAttribute('aria-keyshortcuts', '* x')
    // In this attribute, the plus key is written as "Plus".
    expect(key('Add')).toHaveAttribute('aria-keyshortcuts', 'Plus')
    expect(key('Change sign')).not.toHaveAttribute('aria-keyshortcuts')
  })
})

describe('the keyboard', () => {
  test('typing enters a calculation and Enter shows its result', async () => {
    const { user } = setup()
    await user.keyboard('12*4{Enter}')
    expect(number()).toHaveTextContent('48')
  })

  test('Backspace removes the last digit and Escape clears', async () => {
    const { user } = setup()
    await user.keyboard('129{Backspace}')
    expect(number()).toHaveTextContent('12')
    await user.keyboard('{Escape}')
    expect(number()).toHaveTextContent('0')
  })

  test('a key pressed together with Ctrl, Alt or Cmd is ignored', async () => {
    const { user } = setup()
    await user.keyboard('{Control>}5{/Control}{Alt>}6{/Alt}{Meta>}7{/Meta}')
    expect(number()).toHaveTextContent('0')
  })

  test('a keyboard key without a function is ignored', async () => {
    const { user } = setup()
    await user.keyboard('a{Tab}{Shift}')
    expect(number()).toHaveTextContent('0')
  })

  test('Enter activates a focused button instead of pressing equals', async () => {
    const { user } = setup()
    await user.keyboard('9')
    await user.tab()
    expect(key('Square root')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(number()).toHaveTextContent('3')
  })

  test('the on-screen key is marked as held while its shortcut is held down', async () => {
    const { user } = setup()
    await user.keyboard('{5>}')
    expect(key('5')).toHaveAttribute('data-held')
    await user.keyboard('{/5}')
    expect(key('5')).not.toHaveAttribute('data-held')
  })

  test('the on-screen key is still marked after another keyboard key is released', async () => {
    const { user } = setup()
    // The "2" key is pressed before the "1" key is released.
    await user.keyboard('{1>}{2>}{/1}')
    expect(key('2')).toHaveAttribute('data-held')
    await user.keyboard('{/2}')
    expect(key('2')).not.toHaveAttribute('data-held')
  })

  test('the on-screen key is marked until its physical key is released', () => {
    setup()
    // In this test, the user types "*", the shortcut of the multiply key, with
    // Shift+8. Because Shift is released before the "8" key, the keyup event of
    // the "8" key has the key value "8" instead of "*".
    fireEvent.keyDown(window, { key: '*', code: 'Digit8', shiftKey: true })
    fireEvent.keyUp(window, { key: 'Shift', code: 'ShiftLeft' })
    expect(key('Multiply')).toHaveAttribute('data-held')
    fireEvent.keyUp(window, { key: '8', code: 'Digit8' })
    expect(key('Multiply')).not.toHaveAttribute('data-held')
  })

  test('the on-screen key is no longer marked when the window loses focus', async () => {
    const { user } = setup()
    await user.keyboard('{5>}')
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(key('5')).not.toHaveAttribute('data-held')
  })
})

describe('the display', () => {
  test('passes the size and glyph width for the number to the stylesheet', async () => {
    const { user } = setup()
    expect(number().style.getPropertyValue('--stretch')).toBe('125')
    await user.keyboard('1234567890123456')
    expect(number()).toHaveTextContent('1,234,567,890,123,456')
    expect(number().style.getPropertyValue('--stretch')).toBe('62')
  })

  test('shows the error message of a failed calculation until the next key', async () => {
    const { user } = setup()
    await user.keyboard('8/0{Enter}')

    expect(screen.getByRole('alert')).toHaveTextContent('Can’t divide by zero')
    expect(display()).toHaveAttribute('data-error', 'true')
    expect(number()).toHaveTextContent('0')

    await user.keyboard('2')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(display()).toHaveAttribute('data-error', 'false')
    expect(display()).toHaveTextContent('8 ÷')
  })

  test('is marked busy while a calculation is pending', async () => {
    const { calculate, respond } = manual()
    const { user } = setup(calculate)
    await user.keyboard('2+3{Enter}')

    expect(display()).toHaveAttribute('aria-busy', 'true')
    expect(calculate).toHaveBeenCalledWith(
      { operation: 'add', operands: ['2', '3'] },
      expect.any(AbortSignal),
    )

    await respond({ ok: true, value: '5' })
    expect(display()).toHaveAttribute('aria-busy', 'false')
    expect(number()).toHaveTextContent('5')
  })

  test('applies keys typed while a calculation is pending after its result', async () => {
    const { calculate, respond } = manual()
    const { user } = setup(calculate)
    await user.keyboard('2+3*4{Enter}')
    expect(calculate).toHaveBeenCalledTimes(1)

    await respond({ ok: true, value: '5' })
    expect(calculate).toHaveBeenLastCalledWith(
      { operation: 'multiply', operands: ['5', '4'] },
      expect.any(AbortSignal),
    )

    await respond({ ok: true, value: '20' })
    expect(number()).toHaveTextContent('20')
  })
})

describe('pending requests', () => {
  test('are aborted when Escape clears the calculator', async () => {
    const { calculate, respond } = manual()
    const { user } = setup(calculate)
    await user.keyboard('2+3{Enter}')
    const signal = calculate.mock.calls[0]?.[1]
    expect(signal?.aborted).toBe(false)

    await user.keyboard('{Escape}')
    expect(signal?.aborted).toBe(true)

    await respond({ ok: true, value: '5' })
    expect(number()).toHaveTextContent('0')
    expect(within(history()).queryByRole('listitem')).not.toBeInTheDocument()
  })

  test('are aborted when the calculator is removed from the page', async () => {
    const { calculate } = manual()
    const { user, unmount } = setup(calculate)
    await user.keyboard('9r')
    unmount()
    expect(calculate.mock.calls[0]?.[1].aborted).toBe(true)
  })
})

describe('the history', () => {
  test('shows instructions while it is empty', () => {
    setup()
    expect(history()).toHaveTextContent('Your results are listed here.')
  })

  test('lists completed calculations, newest first', async () => {
    const { user } = setup()
    await user.keyboard('12*4{Enter}9r')

    const items = within(history()).getAllByRole('button')
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual(['√9 = 3', '12 × 4 = 48'])
  })

  test('selecting an item puts its result in the display', async () => {
    const { user } = setup()
    await user.keyboard('12*4{Enter}7+')
    await user.click(within(history()).getByRole('button', { name: '12 × 4 = 48' }))
    expect(number()).toHaveTextContent('48')

    await user.click(key('Equals'))
    expect(number()).toHaveTextContent('55')
  })

  test('selecting an item does not move the keyboard focus to it', async () => {
    const { user } = setup()
    await user.keyboard('12*4{Enter}')
    const item = within(history()).getByRole('button', { name: '12 × 4 = 48' })
    await user.click(item)
    expect(item).not.toHaveFocus()
  })
})
