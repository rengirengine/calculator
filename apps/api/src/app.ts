/** HTTP routes. */

import {
  emailSchema,
  saveRequestSchema,
  type RemoteCalculation,
  type Write,
} from '@accountant-calculator/core'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { defineMiddleware } from 'hono/handler'
import { secureHeaders } from 'hono/secure-headers'
import { z } from 'zod'
import { createAccounts, type AccountOptions } from './accounts.ts'
import { createCalculations } from './calculations.ts'
import { HttpError } from './errors.ts'
import { deleteAccountPage, privacyPage, supportPage, type Publisher } from './pages.ts'
import { createRateLimit } from './rateLimit.ts'

export type AppOptions = AccountOptions & {
  readonly publisher: Publisher
  /** Other origins that can call the API, such as the Expo development server. */
  readonly allowedOrigins: readonly string[]
  /** Directory of the web version, or null to serve only the API. */
  readonly webRoot: string | null
  readonly clientAddress: (context: Context) => string
  readonly log: (entry: Readonly<Record<string, unknown>>) => void
}

type Variables = { Variables: { account: { id: string; email: string }; token: string } }

// Larger than the longest calculation that the schema accepts.
const MAX_BODY_BYTES = 4 * 1024 * 1024

const idSchema = z.uuid()
const revisionSchema = z.coerce.number().int().min(0).max(2_147_483_647)
const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/)

const parse = <Value>(schema: z.ZodType<Value>, value: unknown, message: string): Value => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new HttpError(400, 'invalid_request', message)
  return parsed.data
}

const bodyOf = (context: Context): Promise<unknown> =>
  context.req.json().catch(() => {
    throw new HttpError(400, 'invalid_json', 'The request body must be JSON.')
  })

const respond = (context: Context, { status, remote }: Write) =>
  context.json(remote satisfies RemoteCalculation, status === 'saved' ? 200 : 409)

export const createApp = (options: AppOptions) => {
  const accounts = createAccounts(options)
  const calculations = createCalculations(options.database)
  const isWithinLimit = createRateLimit(30, 60_000, options.now)

  const limited = defineMiddleware(async (context, next) => {
    if (!isWithinLimit(options.clientAddress(context)))
      throw new HttpError(429, 'too_many_requests', 'Too many attempts. Try again in a minute.')
    await next()
  })

  const signedIn = defineMiddleware<Variables>(async (context, next) => {
    const token = /^Bearer (\S+)$/.exec(context.req.header('Authorization') ?? '')?.[1]
    const account = token === undefined ? null : await accounts.authenticate(token)
    if (token === undefined || !account)
      throw new HttpError(401, 'signed_out', 'You are signed out. Sign in again.')
    context.set('account', account)
    context.set('token', token)
    await next()
  })

  const api = new Hono<Variables>()
    .use(cors({ origin: [...options.allowedOrigins], maxAge: 86_400 }))
    .use(
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: () => {
          throw new HttpError(413, 'too_large', 'This calculation is too large to save.')
        },
      }),
    )
    .use(async (context, next) => {
      await next()
      context.header('Cache-Control', 'no-store')
    })
    .post('/sign-in-codes', limited, async (context) => {
      const { email } = parse(
        z.object({ email: emailSchema }),
        await bodyOf(context),
        'Enter a valid email address.',
      )
      await accounts.requestCode(email)
      return context.body(null, 202)
    })
    .post('/sessions', limited, async (context) => {
      const { email, code } = parse(
        z.object({ email: emailSchema, code: codeSchema }),
        await bodyOf(context),
        'Enter the 6-digit code from the email.',
      )
      return context.json(await accounts.signIn(email, code), 201)
    })
    .delete('/sessions/current', signedIn, async (context) => {
      await accounts.signOut(context.get('token'))
      return context.body(null, 204)
    })
    .get('/account', signedIn, (context) => context.json({ email: context.get('account').email }))
    .delete('/account', signedIn, async (context) => {
      await accounts.remove(context.get('account').id)
      return context.body(null, 204)
    })
    .get('/calculations', signedIn, async (context) => {
      const after = parse(
        revisionSchema,
        context.req.query('after') ?? 0,
        'The parameter after must be a revision.',
      )
      return context.json(await calculations.changes(context.get('account').id, after))
    })
    .get('/calculations/:id', signedIn, async (context) => {
      const id = parse(idSchema, context.req.param('id'), 'The id must be a UUID.')
      const found = await calculations.find(context.get('account').id, id)
      if (!found?.content) throw new HttpError(404, 'not_found', 'Calculation not found.')
      return context.json(found)
    })
    .put('/calculations/:id', signedIn, async (context) => {
      const id = parse(idSchema, context.req.param('id'), 'The id must be a UUID.')
      const { baseRevision, ...content } = parse(
        saveRequestSchema,
        await bodyOf(context),
        'Can’t save this calculation. Update the app.',
      )
      const { id: accountId } = context.get('account')
      return respond(context, await calculations.write(accountId, id, content, baseRevision))
    })
    .delete('/calculations/:id', signedIn, async (context) => {
      const id = parse(idSchema, context.req.param('id'), 'The id must be a UUID.')
      const baseRevision = parse(
        revisionSchema,
        context.req.query('baseRevision'),
        'The parameter baseRevision must be a revision.',
      )
      const { id: accountId } = context.get('account')
      return respond(context, await calculations.write(accountId, id, null, baseRevision))
    })

  const app = new Hono()

  app.use(async (context, next) => {
    const startedAt = performance.now()
    await next()
    options.log({
      method: context.req.method,
      path: context.req.path,
      status: context.res.status,
      milliseconds: Math.round(performance.now() - startedAt),
    })
  })

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // React Native for Web adds its styles to the page.
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        frameAncestors: ["'none'"],
      },
    }),
  )

  app.onError((error, context) => {
    if (error instanceof HttpError)
      return context.json({ error: { code: error.code, message: error.message } }, error.status)
    options.log({ level: 'error', path: context.req.path, error: String(error.stack ?? error) })
    return context.json(
      { error: { code: 'internal', message: 'Server error. Try again later.' } },
      500,
    )
  })

  app.get('/healthz', async (context) => {
    await options.database.query('SELECT 1')
    return context.text('ok')
  })
  app.get('/privacy', (context) => context.html(privacyPage(options.publisher)))
  app.get('/support', (context) => context.html(supportPage(options.publisher)))
  app.get('/delete-account', (context) => context.html(deleteAccountPage(options.publisher)))
  app.route('/v1', api)
  app.all('/v1/*', () => {
    throw new HttpError(404, 'not_found', 'Address not found.')
  })

  if (options.webRoot !== null) {
    const root = options.webRoot
    // File names contain a content hash.
    app.use('/_expo/static/*', async (context, next) => {
      await next()
      if (context.res.ok) context.header('Cache-Control', 'public, max-age=31536000, immutable')
    })
    app.get('*', serveStatic({ root }))
    // Screens such as /saved are routes in index.html.
    app.get('*', serveStatic({ root, path: 'index.html' }))
  }
  app.notFound((context) =>
    context.json({ error: { code: 'not_found', message: 'Address not found.' } }, 404),
  )

  return app
}
