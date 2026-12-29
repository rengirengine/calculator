/** Starts the server. */

import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { deleteExpired } from './accounts.ts'
import { createApp } from './app.ts'
import { readConfiguration } from './configuration.ts'
import { connect, migrate } from './database.ts'
import { createMailer } from './mail.ts'

const configuration = readConfiguration(process.env)
const { DATABASE_URL, SMTP_URL, MAIL_FROM, REVIEW_EMAIL, REVIEW_CODE, CLIENT_ADDRESS_HEADER } =
  configuration

const log = (entry: Readonly<Record<string, unknown>>) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), ...entry }))

// PGlite is a development dependency and not in the production image.
const database =
  DATABASE_URL === undefined
    ? (await import('./embedded.ts')).openEmbedded(
        fileURLToPath(new URL('../.data', import.meta.url)),
      )
    : connect(DATABASE_URL)

// The database may still be starting and refuse connections.
const MAX_ATTEMPTS = 30
for (let attempt = 1; ; attempt += 1) {
  try {
    await migrate(database)
    break
  } catch (error) {
    if (attempt === MAX_ATTEMPTS) throw error
    log({ level: 'warning', message: 'Waiting for the database', error: String(error) })
    await delay(1000)
  }
}

/** Address from the header of the proxy. Clients can forge all entries except the last. */
const forwardedAddress = ({ req }: Context): string | undefined =>
  CLIENT_ADDRESS_HEADER === undefined
    ? undefined
    : req.header(CLIENT_ADDRESS_HEADER)?.split(',').at(-1)?.trim()

const app = createApp({
  database,
  sendCode:
    SMTP_URL !== undefined && MAIL_FROM !== undefined
      ? createMailer(SMTP_URL, MAIL_FROM)
      : (email, code) => {
          log({ message: `Sign-in code for ${email}: ${code}` })
          return Promise.resolve()
        },
  codeSecret: configuration.CODE_SECRET ?? 'development',
  reviewAccount:
    REVIEW_EMAIL !== undefined && REVIEW_CODE !== undefined
      ? { email: REVIEW_EMAIL, code: REVIEW_CODE }
      : null,
  now: () => new Date(),
  publisher: {
    name: configuration.PUBLISHER_NAME ?? 'the developer',
    email: configuration.SUPPORT_EMAIL ?? 'support@example.com',
  },
  allowedOrigins: configuration.ALLOWED_ORIGINS.split(',').filter(Boolean),
  webRoot: configuration.WEB_ROOT ?? null,
  clientAddress: (context) =>
    forwardedAddress(context) ?? getConnInfo(context).remote.address ?? 'unknown',
  log,
})

const server = serve({ fetch: app.fetch, port: configuration.PORT }, ({ port }) =>
  log({ message: `Listening on http://localhost:${String(port)}` }),
)

const HOUR = 3_600_000
const cleanup = setInterval(() => {
  deleteExpired(database, new Date()).catch((error: unknown) =>
    log({ level: 'error', error: String(error) }),
  )
}, HOUR)

const stop = () => {
  clearInterval(cleanup)
  server.close(() => void database.close().then(() => process.exit(0)))
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
