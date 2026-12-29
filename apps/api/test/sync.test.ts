import {
  attached,
  createClient,
  synchronize,
  type Client,
  type CloudApi,
  type Library,
  type LibraryStore,
} from '@accountant-calculator/core'
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, test } from 'vitest'
import { content } from './content.ts'
import { createTestServer, type TestServer } from './server.ts'

/** The app on one device, with its library in memory. */
const createDevice = (client: CloudApi) => {
  let library: Library = {}
  let cursor = 0
  const store: LibraryStore = {
    read: () => ({ library, cursor }),
    update: (change, next) => {
      library = change(library)
      cursor = next ?? cursor
    },
  }
  const change = (id: string, name: string, value: string) => {
    const revision = library[id]?.revision ?? null
    library = { ...library, [id]: { ...content(name, value), id, revision, pending: 'save' } }
  }
  const remove = (id: string) => {
    library = { ...library, [id]: { ...library[id]!, pending: 'delete' } }
  }
  const signInAgain = () => {
    library = attached(library)
    cursor = 0
  }
  /** Names and first amounts. */
  const list = () =>
    Object.values(library)
      .map(({ name, tape: { lines } }) => {
        const [line] = lines
        return `${name} ${line?.kind === 'amount' ? (line.factors[0]?.value ?? '') : ''}`
      })
      .sort()
  return {
    change,
    remove,
    signInAgain,
    list,
    read: () => library,
    sync: (api: CloudApi = client) => synchronize(api, store, randomUUID),
  }
}

type Device = ReturnType<typeof createDevice>

let server: TestServer
let client: Client
let phone: Device
let tablet: Device
const id = randomUUID()

beforeEach(async () => {
  server = await createTestServer()
  client = await server.signIn('ada@example.com')
  phone = createDevice(client)
  tablet = createDevice(await server.signIn('ada@example.com'))
  phone.change(id, 'March', '100')
  await phone.sync()
  await tablet.sync()
})

describe('synchronizing two devices', () => {
  test('a calculation from one device appears on the other', () => {
    expect(tablet.list()).toEqual(['March 100'])
  })

  test('changes and deletions are transferred', async () => {
    tablet.change(id, 'March', '200')
    await tablet.sync()
    await phone.sync()
    expect(phone.list()).toEqual(['March 200'])
    phone.remove(id)
    await phone.sync()
    await tablet.sync()
    expect([phone.list(), tablet.list()]).toEqual([[], []])
  })

  test('both versions are kept if two devices change a calculation', async () => {
    phone.change(id, 'March', '200')
    tablet.change(id, 'March', '300')
    await phone.sync()
    await tablet.sync()
    await phone.sync()
    expect(tablet.list()).toEqual(['March (copy) 300', 'March 200'])
    expect(phone.list()).toEqual(tablet.list())
  })

  test('the same change on two devices does not create a copy', async () => {
    phone.change(id, 'March', '200')
    tablet.change(id, 'March', '200')
    await phone.sync()
    await tablet.sync()
    expect(tablet.list()).toEqual(['March 200'])
  })

  test('a change is kept if the other device deletes the calculation', async () => {
    phone.remove(id)
    tablet.change(id, 'March', '300')
    await phone.sync()
    await tablet.sync()
    await phone.sync()
    expect([phone.list(), tablet.list()]).toEqual([['March 300'], ['March 300']])

    phone.change(id, 'March', '400')
    tablet.remove(id)
    await phone.sync()
    await tablet.sync()
    expect(tablet.list()).toEqual(['March 400'])
  })

  test('a change during the upload is uploaded afterwards', async () => {
    phone.change(id, 'March', '200')
    let changed = false
    await phone.sync({
      ...client,
      save: async (...parameters) => {
        const result = await client.save(...parameters)
        if (!changed) phone.change(id, 'March', '250')
        changed = true
        return result
      },
    })
    await tablet.sync()
    expect(tablet.list()).toEqual(['March 250'])
  })

  test('a lost response does not create a copy', async () => {
    phone.change(id, 'March', '200')
    const lost: CloudApi = {
      ...client,
      save: async (...parameters) => {
        await client.save(...parameters)
        throw new Error('lost')
      },
    }
    await expect(phone.sync(lost)).rejects.toThrow('lost')
    expect(phone.read()[id]?.pending).toBe('save')
    await phone.sync()
    expect(phone.list()).toEqual(['March 200'])
  })

  test('a calculation that was never uploaded is deleted without a request', async () => {
    const draft = randomUUID()
    phone.change(draft, 'Draft', '1')
    phone.remove(draft)
    await phone.sync()
    expect(phone.list()).toEqual(['March 100'])
  })
})

test('the name of a copy does not cut an emoji in half', async () => {
  const name = `${'a'.repeat(112)}😀 March`
  phone.change(id, name, '200')
  tablet.change(id, name, '300')
  await phone.sync()
  await tablet.sync()
  expect(tablet.list()).toEqual([`${'a'.repeat(112)} (copy) 300`, `${name} 200`])
})

describe('signing in after another device deleted the account', () => {
  let account: Client
  beforeEach(async () => {
    phone.change(id, 'March', '150')
    await phone.sync()
    await tablet.sync()
    await client.deleteAccount()
    account = await server.signIn('ada@example.com')
  })

  test('uploads calculations without changes', async () => {
    tablet.signInAgain()
    await tablet.sync(account)
    expect(tablet.read()[id]).toMatchObject({ revision: 1, pending: null })
    expect((await account.changes(0)).calculations).toHaveLength(1)
  })

  test('removes calculations that were deleted on the device', async () => {
    tablet.remove(id)
    tablet.signInAgain()
    await tablet.sync(account)
    expect(tablet.read()).toEqual({})
  })

  test('keeps a change that is based on a higher revision than the new account has', async () => {
    tablet.change(id, 'March', '200')
    phone.signInAgain()
    await phone.sync(account)
    tablet.signInAgain()
    await tablet.sync(account)
    expect(tablet.list()).toEqual(['March (copy) 200', 'March 150'])
  })
})

test('signing in replaces unchanged calculations with the version of the account', async () => {
  phone.change(id, 'March', '200')
  await phone.sync()
  tablet.signInAgain()
  await tablet.sync()
  expect(tablet.list()).toEqual(['March 200'])
})

describe('client errors', () => {
  const withResponse = (respond: () => Promise<Response>) =>
    createClient({ baseUrl: '', token: null, fetch: respond })

  test('report a missing connection and unexpected responses', async () => {
    await expect(
      withResponse(() => Promise.reject(new TypeError('failed'))).changes(0),
    ).rejects.toMatchObject({ code: 'offline' })
    await expect(
      withResponse(() => Promise.resolve(new Response('<html>', { status: 502 }))).changes(0),
    ).rejects.toMatchObject({ code: 'unexpected' })
    await expect(
      withResponse(() => Promise.resolve(Response.json({ calculations: 1 }))).changes(0),
    ).rejects.toMatchObject({ code: 'unexpected' })
  })
})
