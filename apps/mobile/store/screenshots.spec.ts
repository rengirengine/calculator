/** Renders the store screenshots with example data. */

import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  button,
  click,
  field,
  newEmail,
  openTab,
  readout,
  saveAs,
  signIn,
  tapeLine,
  test,
} from '../e2e/device'
import { THEMES } from '../src/ui/themes'

const { colors } = THEMES.sky

const path = (name: string) => join(__dirname, name)

const embedded = async (name: string, type: string) =>
  `data:${type};base64,${await readFile(path(name), 'base64')}`

type Look = { readonly background: string; readonly text: string }

const YELLOW: Look = { background: colors.accent, text: colors.ink }
const SKY: Look = { background: colors.tint, text: colors.ink }
const INK: Look = { background: colors.ink, text: colors.accent }

/** Saves the screen with a caption in screenshots/. */
const capture = async (page: Page, number: number, caption: string, { background, text }: Look) => {
  const size = page.viewportSize()
  if (!size) throw new Error('The project has to define a viewport')
  const screen = (await page.screenshot({ animations: 'disabled' })).toString('base64')
  const font = await embedded('../assets/fonts/AileronWide-BlackItalic.ttf', 'font/ttf')
  const frame = await page.context().newPage()
  const captionHeight = size.height * 0.19
  await frame.setContent(`
    <style>
      @font-face { font-family: Aileron; src: url(${font}) }
      body { margin: 0; height: 100vh; overflow: hidden; background: ${background}; text-align: center }
      p {
        box-sizing: border-box; height: ${String(captionHeight)}px; margin: 0;
        padding: 0 7%; display: flex; align-items: center; justify-content: center;
        color: ${text}; font: ${String(Math.min(size.width * 0.082, 62))}px/1.08 Aileron;
        text-wrap: balance;
      }
      img { height: ${String(size.height * 0.785)}px; border: 2px solid ${colors.ink} }
    </style>
    <p>${caption}</p>
    <img src="data:image/png;base64,${screen}" />`)
  await frame.evaluate(() => document.fonts.ready)
  const { name } = test.info().project
  await frame.screenshot({ path: path(`screenshots/${name}-${String(number)}.png`) })
  await frame.close()
}

const addNote = async (page: Page, line: number, note: string) => {
  await tapeLine(page, line).click()
  await field(page, 'Note').fill(note)
  await button(page, 'Save line').click()
}

/** Adds an entry to the list of saved calculations. */
const saveAmount = async (page: Page, amount: string, name: string, client: string) => {
  const keys = Array.from(amount, (character) => (character === '.' ? 'Decimal point' : character))
  await click(page, ...keys, 'Equals')
  await saveAs(page, name, client)
  await click(page, 'All clear')
}

test('renders the screenshots', async ({ page }) => {
  test.slow()
  await signIn(page, newEmail())
  await openTab(page, 'Settings')
  await field(page, 'Tax rate').fill('8.5')
  await openTab(page, 'Calculator')
  await saveAmount(page, '18640.50', 'Payroll November', 'Rowan Studio')
  await saveAmount(page, '4298.75', 'Office lease', 'Harbor Dental')
  await saveAmount(page, '735.20', 'Travel expenses', 'Rowan Studio')
  await saveAmount(page, '52183.40', 'Quarter 4 revenue', 'Northfield Bakery')

  await click(page, '1', '2', 'Multiply', '1', '4', '5', 'Add')
  await click(page, '3', 'Multiply', '8', '9', 'Decimal point', '9', '0', 'Add')
  await click(
    page,
    '2',
    '3',
    '6',
    'Decimal point',
    '4',
    '0',
    'Subtract',
    '1',
    '0',
    'Percent',
    'Add tax',
  )
  for (const [index, note] of ['Consulting', 'Licenses', 'Train', 'Discount'].entries())
    await addNote(page, index + 1, note)
  await saveAs(page, 'December invoice', 'Harbor Dental')
  await expect(readout(page)).toHaveText('2,193.32')
  await capture(page, 1, 'Every amount stays on the tape', YELLOW)

  await tapeLine(page, 1).click()
  await field(page, 'Number').fill('14')
  await capture(page, 2, 'Correct any line', SKY)
  await button(page, 'Close').click()

  await openTab(page, 'Saved')
  await expect(page.getByRole('status')).toHaveText(/^Synced at/)
  await capture(page, 3, 'Open saved calculations on every device', INK)

  await openTab(page, 'Tools')
  await page.getByRole('radio', { name: 'Depreciation' }).click()
  await page.getByRole('radio', { name: 'MACRS' }).click()
  await field(page, 'Cost').fill('48,000')
  await field(page, 'Cost').blur()
  await capture(page, 4, 'Tax, margin and depreciation', SKY)

  await openTab(page, 'Calculator')
  await page.getByRole('radio', { name: 'Standard' }).click()
  await click(page, 'All clear', '1', '2', '8', '4', 'Multiply', '1', '6')
  await capture(page, 5, 'A standard calculator too', YELLOW)
})
