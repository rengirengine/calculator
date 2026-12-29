import { readFile } from 'node:fs/promises'
import { button, click, expect, field, openTab, readout, tapeLine, test } from './device'

test('prints each line and the total on the tape', async ({ page }) => {
  await click(page, '1', '2', 'Multiply', '1', '4', '5', 'Add')
  await click(page, '3', 'Multiply', '8', '9', 'Decimal point', '9', '0', 'Equals')

  await expect(tapeLine(page, 1)).toHaveAccessibleName('Line 1, 12 × 145, 1,740.00')
  await expect(tapeLine(page, 2)).toHaveAccessibleName('Line 2, 3 × 89.90, 269.70')
  await expect(page.getByLabel('Total 2,009.70')).toBeVisible()
  await expect(readout(page)).toHaveText('2,009.70')
})

test('recalculates the total after a line is corrected', async ({ page }) => {
  await page.keyboard.type('120+85+40')
  await page.keyboard.press('Enter')
  await expect(readout(page)).toHaveText('245.00')

  await tapeLine(page, 2).click()
  await field(page, 'Note').fill('Train tickets')
  await field(page, 'Number').fill('58')
  await button(page, 'Save line').click()

  await expect(tapeLine(page, 2)).toHaveAccessibleName('Line 2, Train tickets, 58.00')
  await expect(readout(page)).toHaveText('218.00')
})

test('adds and removes tax at the rate from the settings', async ({ page }) => {
  await openTab(page, 'Settings')
  await field(page, 'Tax rate').fill('8.5')
  await openTab(page, 'Calculator')
  await click(page, '2', '00', 'Add tax')
  await expect(readout(page)).toHaveText('217.00')
  await click(page, 'Remove tax')
  await expect(readout(page)).toHaveText('200.00')
})

test('shows the newest line and all keys when the tape is long', async ({ page }) => {
  for (let line = 1; line <= 30; line += 1) await page.keyboard.type(`${String(line)}+`)
  await expect(tapeLine(page, 30)).toBeInViewport({ ratio: 1 })
  for (const name of ['Clear memory', '7', '0', 'Equals'])
    await expect(button(page, name)).toBeInViewport({ ratio: 1 })
  await expect(readout(page)).toHaveText('465.00')
})

test('restores the tape after a restart', async ({ page }) => {
  await page.keyboard.type('19.99+5')
  await page.keyboard.press('Enter')
  await expect(readout(page)).toHaveText('24.99')
  await page.reload()
  await expect(readout(page)).toHaveText('24.99')
  await expect(tapeLine(page, 1)).toBeVisible()
})

test('explains an error and continues with the same calculation', async ({ page }) => {
  await page.keyboard.type('50+8/0')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Can’t divide by zero')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('4')
  await page.keyboard.press('Enter')
  await expect(readout(page)).toHaveText('52.00')
})

test('adds the unfinished line to the tape before its note', async ({ page }) => {
  await click(page, '5', 'Add', '1', '2', 'Multiply', 'Add a note to the last line')
  await field(page, 'Note').fill('Taxi')
  await button(page, 'Save line').click()
  await expect(tapeLine(page, 2)).toHaveAccessibleName('Line 2, Taxi, 12.00')
})

test('does not open a note if the unfinished line has an error', async ({ page }) => {
  await click(page, '5', 'Add', '3', 'Divide', '0', 'Add a note to the last line')
  await expect(page.getByRole('alert')).toHaveText('Can’t divide by zero')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('works as a standard calculator', async ({ page }) => {
  await page.getByRole('radio', { name: 'Standard' }).click()
  await click(page, '1', 'Decimal point', '5', 'Multiply', '3', 'Equals')
  await expect(readout(page)).toHaveText('4.5')
  await click(page, 'All clear', '1', '4', '4', 'Square root')
  await expect(readout(page)).toHaveText('12')
})

test('exports the tape as a CSV file', async ({ page }) => {
  await page.keyboard.type('12*145+99.50')
  await page.keyboard.press('Enter')
  await button(page, 'Share').click()
  const download = page.waitForEvent('download')
  await button(page, 'CSV for spreadsheets').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Calculation.csv')
  const text = await readFile(await file.path(), 'utf8')
  expect(text).toContain('1740.00')
  expect(text).toContain('1839.50')
})
