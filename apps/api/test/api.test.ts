import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, test } from 'vitest'
import { deleteExpired } from '../src/accounts.ts'
import { readConfiguration } from '../src/configuration.ts'
import { migrate } from '../src/database.ts'
import { content } from './content.ts'
import { createTestServer, type TestServer } from './server.ts'

let server: TestServer
beforeEach(async () => {
  server = await createTestServer()
})

const failure = (code: string) => expect.objectContaining({ code }) as unknown

describe('signing in', () => {
  test('returns a session for the code from the email', async () => {
    const client = await server.signIn('ada@example.com')
    expect((await client.changes(0)).calculations).toEqual([])
  })

  test('uses the same account for different spellings of an address', async () => {
    const first = await server.signIn('ada@example.com')
    await first.save(randomUUID(), content('Shared'), null)
    await server.client().requestCode('  Ada@Example.com ')
    const { token } = await server
      .client()
      .signIn('ADA@example.com', server.codes.get('ada@example.com') ?? '')
    expect((await server.client(token).changes(0)).calculations).toHaveLength(1)
  })

  test('rejects codes that are wrong, expired or already used', async () => {
    const client = server.client()
    await client.requestCode('ada@example.com')
    const code = server.codes.get('ada@example.com') ?? ''
    const wrong = code === '000000' ? '000001' : '000000'
    await expect(client.signIn('ada@example.com', wrong)).rejects.toEqual(failure('invalid_code'))
    await expect(client.signIn('bob@example.com', code)).rejects.toEqual(failure('invalid_code'))
    server.advance(11)
    await expect(client.signIn('ada@example.com', code)).rejects.toEqual(failure('invalid_code'))

    await client.requestCode('ada@example.com')
    const next = server.codes.get('ada@example.com') ?? ''
    await client.signIn('ada@example.com', next)
    await expect(client.signIn('ada@example.com', next)).rejects.toEqual(failure('invalid_code'))
  })

  test('rejects the correct code after five wrong ones, also for parallel requests', async () => {
    const client = server.client()
    await client.requestCode('ada@example.com')
    const code = server.codes.get('ada@example.com') ?? ''
    const wrong = code === '000000' ? '000001' : '000000'
    await Promise.allSettled(
      Array.from({ length: 5 }, () => client.signIn('ada@example.com', wrong)),
    )
    await expect(client.signIn('ada@example.com', code)).rejects.toEqual(failure('invalid_code'))
  })

  test('sends at most five codes per hour to one address', async () => {
    const client = server.client()
    for (let sent = 0; sent < 5; sent += 1) await client.requestCode('ada@example.com')
    await expect(client.requestCode('ada@example.com')).rejects.toEqual(failure('too_many_codes'))
    await client.requestCode('bob@example.com')
    server.advance(61)
    await client.requestCode('ada@example.com')
  })

  test('limits the requests of one network address', async () => {
    const client = server.client()
    for (let sent = 0; sent < 30; sent += 1)
      await client.requestCode(`person${String(sent)}@example.com`)
    await expect(client.requestCode('ada@example.com')).rejects.toEqual(
      failure('too_many_requests'),
    )
    server.clock.address = '192.0.2.2'
    await client.requestCode('ada@example.com')
  })

  test('uses a fixed code for the review account, without an email', async () => {
    const client = server.client()
    await client.requestCode('review@example.com')
    expect(server.codes.size).toBe(0)
    expect((await client.signIn('review@example.com', '424242')).email).toBe('review@example.com')
    await expect(client.signIn('ada@example.com', '424242')).rejects.toEqual(
      failure('invalid_code'),
    )
  })

  test('stores only hashes of codes and tokens', async () => {
    await server.client().requestCode('ada@example.com')
    const code = server.codes.get('ada@example.com') ?? ''
    const codes = JSON.stringify(await server.database.query('SELECT * FROM sign_in_codes'))
    expect(codes).not.toContain(code)
    const { token } = await server.client().signIn('ada@example.com', code)
    expect(JSON.stringify(await server.database.query('SELECT * FROM sessions'))).not.toContain(
      token,
    )
    expect(JSON.stringify(server.logs)).not.toContain('ada@example.com')
  })
})

describe('sessions', () => {
  test('end after signing out, for this device only', async () => {
    const phone = await server.signIn('ada@example.com')
    const tablet = await server.signIn('ada@example.com')
    await phone.signOut()
    await expect(phone.changes(0)).rejects.toEqual(failure('signed_out'))
    await tablet.changes(0)
  })

  test('are extended by use and end after a year without use', async () => {
    const client = await server.signIn('ada@example.com')
    const days = (count: number) => count * 24 * 60
    server.advance(days(300))
    await client.changes(0)
    server.advance(days(300))
    await client.changes(0)
    server.advance(days(366))
    await expect(client.changes(0)).rejects.toEqual(failure('signed_out'))
  })

  test('and unused codes are deleted after they expire', async () => {
    await server.signIn('ada@example.com')
    await server.client().requestCode('bob@example.com')
    await deleteExpired(server.database, server.clock.now)
    expect(await server.database.query('SELECT * FROM sign_in_codes')).toHaveLength(1)
    server.advance(366 * 24 * 60)
    await deleteExpired(server.database, server.clock.now)
    expect(await server.database.query('SELECT * FROM sign_in_codes')).toHaveLength(0)
    expect(await server.database.query('SELECT * FROM sessions')).toHaveLength(0)
  })
})

describe('calculations', () => {
  test('are stored, changed and deleted with ascending revisions', async () => {
    const client = await server.signIn('ada@example.com')
    const id = randomUUID()
    const created = await client.save(id, content('March'), null)
    expect(created).toEqual({
      status: 'saved',
      remote: { id, revision: 1, content: content('March') },
    })
    await client.save(id, content('March', '200'), 1)
    expect(await client.changes(0)).toEqual({
      calculations: [{ id, revision: 2, content: content('March', '200') }],
      revision: 2,
      more: false,
    })
    await client.remove(id, 2)
    expect(await client.changes(2)).toEqual({
      calculations: [{ id, revision: 3, content: null }],
      revision: 3,
      more: false,
    })
  })

  test('are not overwritten by a change that is based on an old revision', async () => {
    const client = await server.signIn('ada@example.com')
    const id = randomUUID()
    await client.save(id, content('March'), null)
    await client.save(id, content('March', '200'), 1)
    const conflict = { status: 'conflict', remote: { revision: 2 } }
    expect(await client.save(id, content('March', '300'), 1)).toMatchObject(conflict)
    expect(await client.remove(id, 1)).toMatchObject(conflict)
  })

  test('can be uploaded twice with the same content', async () => {
    const client = await server.signIn('ada@example.com')
    const id = randomUUID()
    await client.save(id, content('March'), null)
    expect(await client.save(id, content('March'), null)).toMatchObject({
      status: 'saved',
      remote: { revision: 1 },
    })
  })

  test('are visible only to their account', async () => {
    const ada = await server.signIn('ada@example.com')
    const bob = await server.signIn('bob@example.com')
    const id = randomUUID()
    await ada.save(id, content('Private'), null)
    expect((await bob.changes(0)).calculations).toEqual([])
    await expect(bob.remove(id, 1)).rejects.toEqual(failure('not_found'))
    await bob.save(id, content('Of Bob'), null)
    expect((await ada.changes(0)).calculations[0]?.content?.name).toBe('Private')
  })

  test('are listed in pages', async () => {
    const client = await server.signIn('ada@example.com')
    await Promise.all(
      Array.from({ length: 101 }, () => client.save(randomUUID(), content('Item'), null)),
    )
    const first = await client.changes(0)
    expect([first.calculations.length, first.revision, first.more]).toEqual([100, 100, true])
    const second = await client.changes(first.revision)
    expect([second.calculations.length, second.revision, second.more]).toEqual([1, 101, false])
  })

  test('get different revisions from parallel requests', async () => {
    const client = await server.signIn('ada@example.com')
    await Promise.all(
      Array.from({ length: 20 }, () => client.save(randomUUID(), content('Parallel'), null)),
    )
    const { calculations } = await client.changes(0)
    expect(new Set(calculations.map((calculation) => calculation.revision)).size).toBe(20)
  })

  test('are deleted together with the account', async () => {
    const client = await server.signIn('ada@example.com')
    await client.save(randomUUID(), content('March'), null)
    await client.deleteAccount()
    await expect(client.changes(0)).rejects.toEqual(failure('signed_out'))
    for (const table of ['accounts', 'sessions', 'calculations'])
      expect(await server.database.query(`SELECT * FROM ${table}`)).toEqual([])
  })
})

describe('HTTP', () => {
  const request = async (path: string, init: RequestInit = {}) => {
    const response = await server.app.request(path, init)
    const body: unknown = await response.json().catch(() => null)
    return { response, status: response.status, body }
  }

  const authorized = async () => {
    await server.client().requestCode('ada@example.com')
    const { token } = await server
      .client()
      .signIn('ada@example.com', server.codes.get('ada@example.com') ?? '')
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  }

  test('requires a session for the account and the calculations', async () => {
    for (const [method, path] of [
      ['GET', '/v1/account'],
      ['DELETE', '/v1/account'],
      ['GET', '/v1/calculations'],
      ['GET', `/v1/calculations/${randomUUID()}`],
      ['PUT', `/v1/calculations/${randomUUID()}`],
      ['DELETE', `/v1/calculations/${randomUUID()}`],
    ] as const) {
      expect((await request(path, { method })).status).toBe(401)
      const headers = { Authorization: 'Bearer invalid' }
      expect((await request(path, { method, headers })).status).toBe(401)
    }
  })

  test('returns the account and one calculation', async () => {
    const headers = await authorized()
    const id = randomUUID()
    await request(`/v1/calculations/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ ...content('March'), baseRevision: null }),
    })
    expect((await request('/v1/account', { headers })).body).toEqual({ email: 'ada@example.com' })
    expect((await request(`/v1/calculations/${id}`, { headers })).body).toMatchObject({ id })
    expect((await request(`/v1/calculations/${randomUUID()}`, { headers })).status).toBe(404)
  })

  test.each([
    ['{', 'invalid_json'],
    ['{}', 'invalid_request'],
    [JSON.stringify({ ...content(''), baseRevision: null }), 'invalid_request'],
    [JSON.stringify({ ...content('A', 'Infinity'), baseRevision: null }), 'invalid_request'],
    [JSON.stringify({ ...content('A'), baseRevision: -1 }), 'invalid_request'],
  ])('rejects the body %s', async (body, code) => {
    const headers = await authorized()
    const path = `/v1/calculations/${randomUUID()}`
    const result = await request(path, { method: 'PUT', headers, body })
    expect(result.status).toBe(400)
    expect(result.body).toMatchObject({ error: { code } })
  })

  test('rejects large bodies, invalid ids and invalid email addresses', async () => {
    const headers = await authorized()
    const large = 'x'.repeat(4 * 1024 * 1024 + 1)
    const path = `/v1/calculations/${randomUUID()}`
    expect((await request(path, { method: 'PUT', headers, body: large })).status).toBe(413)
    expect((await request('/v1/calculations/1', { method: 'PUT', headers })).status).toBe(400)
    expect((await request('/v1/calculations?after=x', { headers })).status).toBe(400)
    const body = JSON.stringify({ email: 'nobody' })
    expect((await request('/v1/sign-in-codes', { method: 'POST', headers, body })).status).toBe(400)
  })

  test('allows requests from the configured origins only', async () => {
    const preflight = (origin: string) =>
      request('/v1/calculations', {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT' },
      })
    const allowed = await preflight('http://localhost:8081')
    expect(allowed.response.headers.get('Access-Control-Allow-Origin')).toBe(
      'http://localhost:8081',
    )
    const other = await preflight('https://example.org')
    expect(other.response.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  test('serves the health check and the pages for the app stores', async () => {
    expect((await request('/healthz')).status).toBe(200)
    for (const path of ['/privacy', '/support', '/delete-account']) {
      const response = await server.app.request(path)
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('support@example.com')
    }
    expect((await request('/unknown')).status).toBe(404)
    expect((await request('/v1/unknown')).status).toBe(404)
  })

  test('hides the details of internal errors and logs them', async () => {
    server.failDatabase()
    const result = await request('/healthz')
    expect(result.status).toBe(500)
    expect(result.body).toEqual({
      error: { code: 'internal', message: 'Server error. Try again later.' },
    })
    expect(server.logs).toContainEqual(expect.objectContaining({ level: 'error' }))
  })
})

test('migrations are applied once', async () => {
  await migrate(server.database)
  expect(await server.database.query('SELECT version FROM migrations')).toEqual([{ version: 0 }])
})

describe('configuration', () => {
  const production = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://localhost/calculator',
    SMTP_URL: 'smtp://localhost',
    MAIL_FROM: 'codes@example.com',
    CODE_SECRET: 'secret',
    PUBLISHER_NAME: 'Example',
    SUPPORT_EMAIL: 'support@example.com',
  }

  test('has defaults for development', () => {
    expect(readConfiguration({})).toMatchObject({ PORT: 8787, ALLOWED_ORIGINS: '' })
  })

  test('requires all settings in production', () => {
    expect(readConfiguration(production).DATABASE_URL).toBe(production.DATABASE_URL)
    expect(() => readConfiguration({ ...production, CODE_SECRET: '' })).toThrow('CODE_SECRET')
  })

  test('requires the email address and the code of the review account together', () => {
    expect(() => readConfiguration({ REVIEW_EMAIL: 'review@example.com' })).toThrow('REVIEW_CODE')
  })
})
