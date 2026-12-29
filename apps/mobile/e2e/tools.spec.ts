import { button, expect, field, openTab, readout, tapeLine, test } from './device'

test('adds the monthly payment to the tape', async ({ page }) => {
  await openTab(page, 'Tools')
  await page.getByRole('radio', { name: 'Installments' }).click()
  await field(page, 'Amount').fill('1000')
  await field(page, 'Number of payments').fill('12')
  await expect(page.getByRole('group', { name: 'Monthly payment' })).toContainText('83.34')

  await button(page, 'Add monthly payment to tape').click()
  await expect(tapeLine(page, 1)).toHaveAccessibleName('Line 1, Monthly payment, 83.34')
  await expect(readout(page)).toHaveText('83.34')
})

test('calculates a MACRS schedule', async ({ page }) => {
  await openTab(page, 'Tools')
  await page.getByRole('radio', { name: 'Depreciation' }).click()
  await page.getByRole('radio', { name: 'MACRS' }).click()
  await field(page, 'Cost').fill('10000')
  const rows = page.getByRole('table', { name: 'Schedule' }).getByRole('row')
  // A 5-year life covers 6 tax years.
  await expect(rows).toHaveCount(7)
  await expect(rows.nth(1)).toHaveText(/2,000\.00.*8,000\.00/)
  await expect(rows.nth(6)).toHaveText(/576\.00.*0\.00/)
})

test('reads numbers in the selected format', async ({ page }) => {
  await openTab(page, 'Settings')
  await page.getByRole('radio', { name: '1.234.567,89' }).click()
  await openTab(page, 'Tools')
  await field(page, 'Amount').fill('1.234,50')
  await field(page, 'Tax rate').fill('20')
  await expect(page.getByRole('group', { name: 'Gross amount' })).toContainText('1.481,40')
})

test('uses a tax rate that is changed after the tool was opened', async ({ page }) => {
  await openTab(page, 'Tools')
  await expect(field(page, 'Tax rate')).toHaveValue('20')
  await openTab(page, 'Settings')
  await field(page, 'Tax rate').fill('8.5')
  await openTab(page, 'Tools')
  await expect(field(page, 'Tax rate')).toHaveValue('8.5')
})

test('does not misread inputs after the number format is changed', async ({ page }) => {
  await openTab(page, 'Tools')
  await field(page, 'Amount').fill('1,500')
  await openTab(page, 'Settings')
  await field(page, 'Tax rate').fill('8.875')
  await page.getByRole('radio', { name: '1.234.567,89' }).click()
  await expect(field(page, 'Tax rate')).toHaveValue('8,875')
  await openTab(page, 'Tools')
  await expect(field(page, 'Amount')).toHaveValue('')
})
