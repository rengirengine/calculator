import { emailSchema } from '@accountant-calculator/core'
import { z } from 'zod'

const optional = z
  .string()
  .optional()
  .transform((value) => (value === '' ? undefined : value))

const environment = z.object({
  NODE_ENV: optional,
  PORT: z.coerce.number().int().default(8787),
  DATABASE_URL: optional,
  SMTP_URL: optional,
  MAIL_FROM: optional,
  CODE_SECRET: optional,
  PUBLISHER_NAME: optional,
  SUPPORT_EMAIL: optional,
  REVIEW_EMAIL: optional.pipe(emailSchema.optional()),
  REVIEW_CODE: optional.pipe(
    z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  ),
  ALLOWED_ORIGINS: z.string().default(''),
  WEB_ROOT: optional,
  CLIENT_ADDRESS_HEADER: optional,
})

export type Configuration = z.infer<typeof environment>

const REQUIRED_IN_PRODUCTION = [
  'DATABASE_URL',
  'SMTP_URL',
  'MAIL_FROM',
  'CODE_SECRET',
  'PUBLISHER_NAME',
  'SUPPORT_EMAIL',
] as const

/** Throws if a variable that production requires is missing. */
export const readConfiguration = (
  variables: Readonly<Record<string, string | undefined>>,
): Configuration => {
  const configuration = environment.parse(variables)
  const missing = REQUIRED_IN_PRODUCTION.filter((name) => configuration[name] === undefined)
  if (configuration.NODE_ENV === 'production' && missing.length > 0)
    throw new Error(`Missing environment variables: ${missing.join(', ')}`)
  if ((configuration.REVIEW_EMAIL === undefined) !== (configuration.REVIEW_CODE === undefined))
    throw new Error('Set REVIEW_EMAIL and REVIEW_CODE together')
  return configuration
}
