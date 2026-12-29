import type { Page } from '@playwright/test'
import {
  button,
  click,
  expect,
  field,
  newEmail,
  openTab,
  readout,
  saveAs,
  signIn,
  tapeLine,
  test,
} from './device'

const saved = (page: Page, name: string) => page.getByRole('button', { name: `Open ${name},` })

/** Opens the list and waits for the sync. */
const syncList = async (page: Page) => {
  await openTab(page, 'Saved')
  await button(page, 'Sync').click()
  await expect(page.getByRole('status')).toHaveText(/^Synced at/)
}

test('opens a saved calculation on a second device', async ({ openDevice }) => {
  const email = newEmail()
  const [office, home] = [await openDevice(), await openDevice()]

  await signIn(office, email)
  await openTab(office, 'Calculator')
  await click(office, '1', '2', 'Multiply', '1', '4', '5', 'Add')
  await click(office, '3', 'Multiply', '8', '9', 'Decimal point', '9', 'Equals')
  await saveAs(office, 'December invoice', 'Kaya Ltd')
  await syncList(office)

  await signIn(home, email)
  await openTab(home, 'Saved')
  await saved(home, 'December invoice').click()
  await expect(readout(home)).toHaveText('2,009.70')
  await expect(tapeLine(home, 1)).toHaveAccessibleName('Line 1, 12 × 145, 1,740.00')

  // Continue on the second device.
  await click(home, 'Add', '1', '00', 'Equals')
  await saveAs(home, 'December invoice', 'Kaya Ltd')
  await syncList(home)
  await syncList(office)
  await expect(saved(office, 'December invoice')).toHaveAccessibleName(/2,109\.70$/)
})

test('keeps both versions when two devices change a calculation offline', async ({
  openDevice,
}) => {
  const email = newEmail()
  const [office, home] = [await openDevice(), await openDevice()]
  await signIn(office, email)
  await openTab(office, 'Calculator')
  await click(office, '1', '00', 'Add')
  await saveAs(office, 'Budget')
  await syncList(office)
  await signIn(home, email)
  await openTab(home, 'Saved')
  await saved(home, 'Budget').click()
  await openTab(office, 'Calculator')

  await home.context().setOffline(true)
  await click(home, 'Add', '5', 'Add')
  await saveAs(home, 'Budget')
  await click(office, '7', 'Add')
  await saveAs(office, 'Budget')
  await syncList(office)
  await home.context().setOffline(false)
  await syncList(home)

  await expect(home.getByRole('button', { name: /^Open Budget/ })).toHaveCount(2)
  await expect(home.getByRole('button', { name: /^Open Budget,.*107\.00$/ })).toBeVisible()
  await expect(home.getByRole('button', { name: /^Open Budget \(copy\),.*105\.00$/ })).toBeVisible()
})

test('saves without a connection and uploads later', async ({ page }) => {
  await signIn(page, newEmail())
  await openTab(page, 'Calculator')
  await page.context().setOffline(true)
  await click(page, '4', '2', 'Add')
  await saveAs(page, 'Taxi')
  await openTab(page, 'Saved')
  await expect(saved(page, 'Taxi')).toBeVisible()
  await expect(page.getByRole('status')).not.toHaveText(/^Synced at/)
  await page.context().setOffline(false)
  await syncList(page)
})

test('rejects a wrong code', async ({ page }) => {
  await openTab(page, 'Settings')
  await field(page, 'Email').fill(newEmail())
  await button(page, 'Send code').click()
  await field(page, 'Code').fill('000000')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('deletes the account and signs out the other devices', async ({ openDevice }) => {
  const email = newEmail()
  const [office, home] = [await openDevice(), await openDevice()]
  await signIn(office, email)
  await openTab(office, 'Calculator')
  await click(office, '3', '00', 'Add')
  await saveAs(office, 'Rent')
  await syncList(office)
  await signIn(home, email)

  await openTab(home, 'Settings')
  await button(home, 'Delete account').click()
  await home.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click()
  await expect(field(home, 'Email')).toBeVisible()

  await openTab(office, 'Saved')
  await button(office, 'Sync').click()
  await expect(office.getByText('You are signed out. Sign in again.')).toBeVisible()
  await expect(saved(office, 'Rent')).toBeVisible()

  // A new account with the same address starts empty.
  const other = await openDevice()
  await signIn(other, email)
  await syncList(other)
  await expect(saved(other, 'Rent')).toHaveCount(0)

  // Signing in uploads the calculations that the first device kept.
  await signIn(office, email)
  await syncList(office)
  await syncList(other)
  await expect(saved(other, 'Rent')).toBeVisible()
})

test('signs out during a sync without an error', async ({ page }) => {
  await signIn(page, newEmail())
  let requests = 0
  let responses = 0
  await page.route('**/v1/calculations?*', async (route) => {
    requests += 1
    await new Promise((resolve) => setTimeout(resolve, 500))
    await route.fulfill({ response: await route.fetch() })
    responses += 1
  })
  await openTab(page, 'Saved')
  await expect.poll(() => requests).toBe(1)
  await openTab(page, 'Settings')
  await button(page, 'Sign out').click()
  await expect(field(page, 'Email')).toBeVisible()
  await expect.poll(() => responses).toBe(requests)
  await openTab(page, 'Saved')
  await expect(page.getByText('You are signed out.')).toHaveCount(0)
})
