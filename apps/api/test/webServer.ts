/**
 * Server for the end-to-end tests in apps/mobile/e2e, with an empty database in memory.
 * Sign-in codes are at /test/codes/:email.
 */

import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { fileURLToPath } from 'node:url'
import { createApp } from '../src/app.ts'
import { migrate } from '../src/database.ts'
import { openEmbedded } from '../src/embedded.ts'

const database = openEmbedded()
await migrate(database)

const codes = new Map<string, string>()

const app = createApp({
  database,
  sendCode: (email, code) => {
    codes.set(email, code)
    return Promise.resolve()
  },
  codeSecret: 'test',
  reviewAccount: null,
  now: () => new Date(),
  publisher: { name: 'Example', email: 'support@example.com' },
  allowedOrigins: [],
  webRoot: fileURLToPath(new URL('../../mobile/dist', import.meta.url)),
  // Each test device sends its own address, because together they exceed the limit of
  // one.
  clientAddress: (context) => context.req.header('X-Forwarded-For') ?? 'unknown',
  log: (entry) => {
    if (entry['level'] === 'error') console.error(entry)
  },
})

const server = new Hono()
  .get('/test/codes/:email', (context) => {
    const code = codes.get(context.req.param('email'))
    return code === undefined ? context.notFound() : context.text(code)
  })
  .route('/', app)

serve({ fetch: server.fetch, hostname: '127.0.0.1', port: Number(process.env['PORT']) })
