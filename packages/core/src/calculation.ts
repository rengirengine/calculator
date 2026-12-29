/** JSON format of saved calculations, shared by the app and the API. */

import { z } from 'zod'
import { MAX_FACTORS, MAX_LINES } from './calculator.ts'
import { DECIMAL_SYNTAX } from './decimal.ts'
import type { Tape } from './tape.ts'

// By default, Zod generates code from strings. The content security policy and Hermes
// block that.
z.config({ jitless: true })

const decimal = z.string().max(60).regex(DECIMAL_SYNTAX)
export const MAX_NOTE = 200
export const MAX_NAME = 120

const note = z.string().max(MAX_NOTE)

const factor = z.object({
  operator: z.enum(['multiply', 'divide', 'power']),
  value: decimal,
  percent: z.boolean(),
})

const factors = z.array(factor).min(1).max(MAX_FACTORS)

const line = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('amount'), sign: z.enum(['add', 'subtract']), factors, note }),
  z.object({ kind: z.literal('scale'), factors, note }),
  z.object({
    kind: z.literal('tax'),
    direction: z.enum(['add', 'remove']),
    rate: decimal.refine((rate) => !rate.startsWith('-')),
    note,
  }),
])

export const tapeSchema = z.object({
  lines: z.array(line).max(MAX_LINES),
  decimals: z.union([
    z.literal('floating'),
    z.literal(0),
    z.literal(2),
    z.literal(3),
    z.literal(4),
  ]),
  rounding: z.enum(['half-up', 'half-even', 'down', 'up']),
})

export const contentSchema = z.object({
  name: z.string().trim().min(1).max(MAX_NAME),
  client: z.string().trim().max(MAX_NAME),
  tape: tapeSchema,
  updatedAt: z.iso.datetime(),
})

/** The part that the user can change. */
export type Content = {
  readonly name: string
  readonly client: string
  readonly tape: Tape
  /** Time of the last change, ISO 8601 in UTC. */
  readonly updatedAt: string
}

/**
 * Last revision that the app received, or null if new. The API rejects the change if it
 * has a newer one.
 */
const baseRevisionSchema = z.number().int().nonnegative().nullable()

export const saveRequestSchema = contentSchema.extend({ baseRevision: baseRevisionSchema })

/** A calculation in the cloud. The content is null after deletion. */
export const remoteCalculationSchema = z.object({
  id: z.uuid(),
  revision: z.number().int().positive(),
  content: contentSchema.nullable(),
})

export type RemoteCalculation = {
  readonly id: string
  readonly revision: number
  readonly content: Content | null
}

export const changesSchema = z.object({
  calculations: z.array(remoteCalculationSchema),
  /** Highest revision on this page. The next request starts here. */
  revision: z.number().int().nonnegative(),
  more: z.boolean(),
})

export type Changes = {
  readonly calculations: readonly RemoteCalculation[]
  readonly revision: number
  readonly more: boolean
}

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())

export const sessionSchema = z.object({ token: z.string().min(1), email: z.string() })

export type Session = z.infer<typeof sessionSchema>

export const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
