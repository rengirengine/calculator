/** HTTP client of the API. */

import type { z } from 'zod'
import {
  changesSchema,
  errorSchema,
  remoteCalculationSchema,
  sessionSchema,
  type Session,
} from './calculation.ts'
import type { CloudApi } from './sync.ts'

/** The message is shown to the user. */
export class ApiError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export type Client = CloudApi & {
  readonly requestCode: (email: string) => Promise<void>
  readonly signIn: (email: string, code: string) => Promise<Session>
  readonly signOut: () => Promise<void>
  readonly deleteAccount: () => Promise<void>
}

type Request = { readonly method: string; readonly path: string; readonly body?: unknown }

const TIMEOUT_MILLISECONDS = 15_000

export const createClient = (options: {
  readonly baseUrl: string
  readonly token: string | null
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>
}): Client => {
  const send = async ({ method, path, body }: Request): Promise<Response> => {
    // React Native does not support AbortSignal.timeout.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MILLISECONDS)
    try {
      return await options.fetch(`${options.baseUrl}${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(options.token === null ? {} : { Authorization: `Bearer ${options.token}` }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      })
    } catch {
      throw new ApiError('offline', 'Can’t reach the server. Check your connection.')
    } finally {
      clearTimeout(timer)
    }
  }

  const failure = async (response: Response): Promise<ApiError> => {
    const parsed = errorSchema.safeParse(await response.json().catch(() => null))
    return parsed.success
      ? new ApiError(parsed.data.error.code, parsed.data.error.message)
      : new ApiError('unexpected', 'Server error. Try again later.')
  }

  const read = async <Value>(schema: z.ZodType<Value>, response: Response): Promise<Value> => {
    const parsed = schema.safeParse(await response.json().catch(() => null))
    if (!parsed.success)
      throw new ApiError('unexpected', 'Can’t read the server’s response. Update the app.')
    return parsed.data
  }

  const requireOk = async (request: Request): Promise<Response> => {
    const response = await send(request)
    if (!response.ok) throw await failure(response)
    return response
  }

  /** On a conflict (409), the response contains the stored calculation. */
  const write = async (request: Request) => {
    const response = await send(request)
    if (!response.ok && response.status !== 409) throw await failure(response)
    return {
      status: response.ok ? ('saved' as const) : ('conflict' as const),
      remote: await read(remoteCalculationSchema, response),
    }
  }

  return {
    requestCode: async (email) => {
      await requireOk({ method: 'POST', path: '/v1/sign-in-codes', body: { email } })
    },
    signIn: async (email, code) =>
      read(
        sessionSchema,
        await requireOk({ method: 'POST', path: '/v1/sessions', body: { email, code } }),
      ),
    signOut: async () => {
      await requireOk({ method: 'DELETE', path: '/v1/sessions/current' })
    },
    deleteAccount: async () => {
      await requireOk({ method: 'DELETE', path: '/v1/account' })
    },
    save: (id, content, baseRevision) =>
      write({ method: 'PUT', path: `/v1/calculations/${id}`, body: { ...content, baseRevision } }),
    remove: (id, baseRevision) =>
      write({
        method: 'DELETE',
        path: `/v1/calculations/${id}?baseRevision=${String(baseRevision)}`,
      }),
    changes: async (after) =>
      read(
        changesSchema,
        await requireOk({ method: 'GET', path: `/v1/calculations?after=${String(after)}` }),
      ),
  }
}
