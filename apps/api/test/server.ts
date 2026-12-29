import { createClient, type Client } from '@accountant-calculator/core'
import { createApp } from '../src/app.ts'
import { randomUUID } from 'node:crypto'
import { connect, migrate, type Database } from '../src/database.ts'
import { openEmbedded } from '../src/embedded.ts'

/**
 * Uses memory, or the Postgres server at TEST_DATABASE_URL. Each test file gets its own
 * schema there, because the files run in parallel.
 */
const openDatabase = async (): Promise<Database> => {
  const address = process.env['TEST_DATABASE_URL']
  if (address === undefined) return openEmbedded()
  const schema = `test_${randomUUID().replaceAll('-', '')}`
  const server = connect(address)
  await server.query(`CREATE SCHEMA ${schema}`)
  await server.close()
  const url = new URL(address)
  url.searchParams.set('options', `-c search_path=${schema}`)
  return connect(url.href)
}

const shared = openDatabase().then(async (database) => {
  await migrate(database)
  return database
})

/**
 * Creates the API with empty tables. Sign-in codes go to `codes` instead of emails. The
 * database is shared within a test file, because starting one takes half a second.
 */
export const createTestServer = async () => {
  const database = await shared
  await database.query('TRUNCATE accounts, sign_in_codes, sessions, calculations')
  let isAvailable = true
  const codes = new Map<string, string>()
  const logs: unknown[] = []
  const clock = { now: new Date('2026-12-27T12:00:00Z'), address: '192.0.2.1' }
  const app = createApp({
    database: {
      ...database,
      query: (text, parameters) =>
        isAvailable ? database.query(text, parameters) : Promise.reject(new Error('unavailable')),
    },
    sendCode: (email, code) => {
      codes.set(email, code)
      return Promise.resolve()
    },
    codeSecret: 'test',
    reviewAccount: { email: 'review@example.com', code: '424242' },
    now: () => clock.now,
    publisher: { name: 'Example & Co', email: 'support@example.com' },
    allowedOrigins: ['http://localhost:8081'],
    webRoot: null,
    clientAddress: () => clock.address,
    log: (entry) => logs.push(entry),
  })

  const client = (token: string | null = null): Client =>
    createClient({
      baseUrl: '',
      token,
      fetch: async (url, init) => app.request(url, init),
    })

  const signIn = async (email: string): Promise<Client> => {
    clock.address = `client of ${email}`
    await client().requestCode(email)
    const { token } = await client().signIn(email, codes.get(email) ?? '')
    return client(token)
  }

  const advance = (minutes: number) => {
    clock.now = new Date(clock.now.getTime() + minutes * 60_000)
  }

  const failDatabase = () => {
    isAvailable = false
  }

  return { app, database, codes, logs, clock, client, signIn, advance, failDatabase }
}

export type TestServer = Awaited<ReturnType<typeof createTestServer>>
