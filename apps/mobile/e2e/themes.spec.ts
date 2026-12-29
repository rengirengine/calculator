import { expect, openTab, test } from './device'

test('keeps the selected color theme after a restart', async ({ page }) => {
  const tabBar = page.getByRole('tablist')
  await expect(tabBar).toHaveCSS('background-color', 'rgb(255, 255, 255)')

  await openTab(page, 'Settings')
  await page.getByRole('radio', { name: 'Night' }).click()
  await expect(tabBar).toHaveCSS('background-color', 'rgb(8, 13, 31)')

  await page.reload()
  await expect(tabBar).toHaveCSS('background-color', 'rgb(8, 13, 31)')
  await expect(page.getByRole('radio', { name: 'Night' })).toBeChecked()
})
