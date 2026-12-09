/**
 * In these end-to-end tests, a browser loads the built web app from the Go
 * server and sends API requests to the same server, without replacing any part
 * with a fake. The server is configured in playwright.config.ts.
 */

import { expect, test, type Page, type Route } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // The test waits until the keypad is visible, because `goto` can return
  // before React has rendered the page. Keys that are typed before the first
  // render do not have an effect.
  await expect(page.getByRole('group', { name: 'Keypad' })).toBeVisible()
})

const key = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Keypad' }).getByRole('button', { name, exact: true })

/** Returns the <output> element of the displayed number, which is found by its ARIA role "status". */
const number = (page: Page) => page.getByRole('status')

/** Clicks the keypad buttons with the given accessible names, in the given order. */
const click = async (page: Page, ...names: string[]) => {
  for (const name of names) await key(page, name).click()
}

test('adds decimal fractions without a rounding error', async ({ page }) => {
  // In binary floating point, the sum of 0.1 and 0.2 is 0.30000000000000004.
  await click(page, '0', 'Decimal point', '1', 'Add', '0', 'Decimal point', '2', 'Equals')

  await expect(number(page)).toHaveText('0.3')
  await expect(page.getByRole('region', { name: 'Display' })).toContainText('0.1 + 0.2 =')
})

test('calculates from the keyboard', async ({ page }) => {
  await page.keyboard.type('12*4')
  await page.keyboard.press('Enter')
  await expect(number(page)).toHaveText('48')

  // The result is the first operand of the next operation.
  await page.keyboard.type('/5')
  await page.keyboard.press('Enter')
  await expect(number(page)).toHaveText('9.6')
})

test('shows a square root rounded to 16 significant digits', async ({ page }) => {
  await click(page, '2', 'Square root')
  // The API returns the 34 digits 1.414213562373095048801688724209698.
  await expect(number(page)).toHaveText('1.414213562373095')
})

test('Enter is the equals key after a key was clicked with the mouse', async ({ page }) => {
  await click(page, '2', 'Add', '3')
  // If the click had moved the focus to the "3" button, pressing Enter would
  // activate that button, which would change the display to 33.
  await page.keyboard.press('Enter')
  await expect(number(page)).toHaveText('5')
})

test('shows the division-by-zero error and calculates after the operand is corrected', async ({
  page,
}) => {
  await click(page, '8', 'Divide', '0', 'Equals')
  await expect(page.getByRole('alert')).toHaveText('Can’t divide by zero')

  await click(page, 'Backspace', '2', 'Equals')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(number(page)).toHaveText('4')
})

test('shows an error message when the API cannot be reached', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await click(page, '2', 'Add', '3', 'Equals')
  await expect(page.getByRole('alert')).toHaveText('Can’t reach the calculator service')
})

test('lists results in the history and reuses a selected one', async ({ page }) => {
  await click(page, '1', '2', 'Multiply', '4', 'Equals')
  await click(page, '9', 'Square root')

  const items = page.getByRole('region', { name: 'History' }).getByRole('button')
  await expect(items).toHaveCount(2)
  await expect(items.first()).toHaveAccessibleName('√9 = 3')

  await click(page, '7', 'Add')
  await items.last().click()
  // Because the click does not move the focus to the history item, pressing
  // Enter has the effect of the equals key instead of selecting the item again.
  await page.keyboard.press('Enter')
  await expect(number(page)).toHaveText('55')
})

test('a key has the same colours while the mouse button is held down', async ({ page }) => {
  // Browsers paint a color change that lasts from mousedown to mouseup for some
  // clicks and not for others, depending on the time between the two events and
  // the next frame. Therefore, the keys do not have such a style.
  const five = key(page, '5')
  const colours = () =>
    five.evaluate((button) => {
      const { backgroundColor, color } = getComputedStyle(button)
      return [backgroundColor, color]
    })

  await five.hover()
  const hovered = await colours()
  await page.mouse.down()
  expect(await colours()).toEqual(hovered)
  await page.mouse.up()
  await expect(number(page)).toHaveText('5')
})

test('the keypad does not move when a result is added to the history', async ({ page }) => {
  // At this window width, the calculator and the history below it are centered
  // in the window as one block.
  await page.setViewportSize({ width: 800, height: 1200 })
  const keypad = page.getByRole('group', { name: 'Keypad' })
  const before = await keypad.boundingBox()

  await page.keyboard.type('9r')
  await expect(page.getByRole('region', { name: 'History' }).getByRole('button')).toHaveCount(1)
  expect(await keypad.boundingBox()).toEqual(before)
})

test('a pending calculation changes the display only after 300 ms', async ({ page }) => {
  // The listener below pauses every CSS transition when it starts. Therefore,
  // the result of this test does not depend on the duration of its steps.
  await page.evaluate(() => {
    document.addEventListener('transitionrun', ({ target }) => {
      if (!(target instanceof Element)) return
      for (const transition of target.getAnimations()) transition.pause()
    })
  })
  // The route handler stores each API request without continuing it, which
  // means that the calculation is pending until the test continues the
  // request.
  const held: Route[] = []
  await page.route('**/api/**', (route) => {
    held.push(route)
  })

  const display = page.getByRole('region', { name: 'Display' })
  await page.keyboard.type('2+3')
  const before = await display.screenshot()
  await page.keyboard.press('Enter')
  await expect(display).toHaveAttribute('aria-busy', 'true')

  // During the first 300 milliseconds, the pixels of the display do not change.
  expect((await display.screenshot()).equals(before)).toBe(true)

  // After 300 milliseconds, the number has a lighter color.
  await number(page).evaluate((output) => {
    for (const transition of output.getAnimations()) transition.finish()
  })
  expect((await display.screenshot()).equals(before)).toBe(false)

  for (const route of held) await route.continue()
  await expect(number(page)).toHaveText('5')
  await expect(display).toHaveAttribute('aria-busy', 'false')
})

test('sizes a number of any length to fit the display', async ({ page }) => {
  // fit.ts calculates the font size and the glyph width from a table of Archivo
  // glyph widths, which this test checks with the rendered font. The numbers
  // must not be wider than the display. Numbers that required narrower glyphs
  // or a smaller font size must also be wider than 90 percent of the display.
  const numbers = [
    { type: '7', shows: '7', shrunk: false },
    { type: '1234', shows: '1,234', shrunk: false },
    { type: '1234567.89', shows: '1,234,567.89', shrunk: true },
    { type: '1234567890123456', shows: '1,234,567,890,123,456', shrunk: true },
    { type: '0-1234567890123456=', shows: '−1,234,567,890,123,456', shrunk: true },
    { type: '2^200=', shows: '1.60693804426E60', shrunk: true },
    // This number is larger than the largest 64-bit float.
    { type: '10^400=', shows: '1E400', shrunk: false },
  ]

  await page.evaluate(() => document.fonts.ready)
  for (const { type, shows, shrunk } of numbers) {
    await page.keyboard.press('Escape')
    await page.keyboard.type(type)
    await expect(number(page)).toHaveText(shows)

    const filled = await number(page).evaluate((output) => {
      const text = document.createRange()
      text.selectNodeContents(output)
      const available = output.parentElement?.getBoundingClientRect().width ?? 0
      return text.getBoundingClientRect().width / available
    })
    expect(filled, shows).toBeLessThanOrEqual(1)
    if (shrunk) expect(filled, shows).toBeGreaterThan(0.9)
  }
})
