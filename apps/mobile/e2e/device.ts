/** Helpers for the end-to-end tests. */

import { test as base, expect, type Page } from '@playwright/test'
import { randomInt, randomUUID } from 'node:crypto'

type Fixtures = {
  /** Opens the app in a new browser with its own storage. */
  readonly openDevice: () => Promise<Page>
}

export const test = base.extend<Fixtures>({
  openDevice: async ({ browser }, use) => {
    const contexts: { close: () => Promise<void> }[] = []
    const errors: Error[] = []
    await use(async () => {
      // The server limits sign-ins per address and reads the address from this header.
      const address = `10.${[randomInt(256), randomInt(256), randomInt(256)].join('.')}`
      const context = await browser.newContext({ extraHTTPHeaders: { 'X-Forwarded-For': address } })
      contexts.push(context)
      const page = await context.newPage()
      page.on('pageerror', (error) => errors.push(error))
      await page.goto('/')
      // Keys do nothing before the first render.
      await expect(readout(page)).toBeVisible()
      return page
    })
    await Promise.all(contexts.map((context) => context.close()))
    expect(errors).toEqual([])
  },
  // Replaces the `page` of Playwright, which does not open the app.
  page: async ({ openDevice }, use) => {
    await use(await openDevice())
  },
})

export { expect }

export const readout = (page: Page) => page.getByTestId('readout')

/** Line numbers start at 1. */
export const tapeLine = (page: Page, number: number) =>
  page.getByRole('button', { name: new RegExp(`^Line ${String(number)},`) })

export const openTab = async (page: Page, name: 'Calculator' | 'Saved' | 'Tools' | 'Settings') => {
  await page.getByRole('tab', { name }).click()
  // Screens stay in the page. Without this, the next step can find the previous one.
  if (name !== 'Calculator')
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

export const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** Clicks keys by their accessible names. */
export const click = async (page: Page, ...names: string[]) => {
  for (const name of names) await button(page, name).click()
}

export const saveAs = async (page: Page, name: string, client = '') => {
  await button(page, 'Save').click()
  await field(page, 'Name').fill(name)
  await field(page, 'Client').fill(client)
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

export const newEmail = () => `${randomUUID()}@example.com`

/** Returns an empty string until the email arrives. */
const receivedCode = async (page: Page, email: string): Promise<string> => {
  const mailpit = process.env['MAILPIT_URL']
  if (mailpit === undefined) {
    const response = await page.request.get(`/test/codes/${email}`)
    return response.ok() ? response.text() : ''
  }
  const query = encodeURIComponent(`to:${email}`)
  const response = await page.request.get(`${mailpit}/api/v1/search?query=${query}`)
  const { messages } = (await response.json()) as { messages: { Subject: string }[] }
  return messages[0]?.Subject.slice(0, 6) ?? ''
}

export const signIn = async (page: Page, email: string) => {
  await openTab(page, 'Settings')
  await field(page, 'Email').fill(email)
  await button(page, 'Send code').click()
  await expect(field(page, 'Code')).toBeVisible()
  await expect.poll(() => receivedCode(page, email)).toMatch(/^\d{6}$/)
  await field(page, 'Code').fill(await receivedCode(page, email))
  await button(page, 'Sign in').click()
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible()
}
