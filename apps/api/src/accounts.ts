/**
 * Sign-in codes, sessions and account deletion. The database stores only hashes of
 * codes and tokens.
 */

import type { Session } from '@accountant-calculator/core'
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto'
import type { Database } from './database.ts'
import { HttpError } from './errors.ts'

export type SendCode = (email: string, code: string) => Promise<void>

export type AccountOptions = {
  readonly database: Database
  readonly sendCode: SendCode
  /** Key for the code hashes. Without it, a leaked hash of six digits is easy to guess. */
  readonly codeSecret: string
  /** Fixed code for app store reviewers, who do not receive the emails. */
  readonly reviewAccount: { readonly email: string; readonly code: string } | null
  readonly now: () => Date
}

export type Accounts = {
  readonly requestCode: (email: string) => Promise<void>
  readonly signIn: (email: string, code: string) => Promise<Session>
  /** Returns null if the session does not exist. */
  readonly authenticate: (token: string) => Promise<{ id: string; email: string } | null>
  readonly signOut: (token: string) => Promise<void>
  readonly remove: (accountId: string) => Promise<void>
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const CODE_LIFETIME = 10 * MINUTE
const MAX_ATTEMPTS = 5
const MAX_CODES_PER_HOUR = 5
const SESSION_LIFETIME = 365 * DAY

/**
 * Deletes expired sessions, and email addresses from sign-ins that were not completed
 * within a day.
 */
export const deleteExpired = async (database: Database, now: Date): Promise<void> => {
  const time = now.getTime()
  await database.query('DELETE FROM sign_in_codes WHERE expires_at < $1', [new Date(time - DAY)])
  await database.query('DELETE FROM sessions WHERE used_at < $1', [
    new Date(time - SESSION_LIFETIME),
  ])
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

export const createAccounts = (options: AccountOptions): Accounts => {
  const { database, sendCode, codeSecret, reviewAccount, now } = options
  const ago = (milliseconds: number) => new Date(now().getTime() - milliseconds)

  const hashCode = (email: string, code: string): string =>
    createHmac('sha256', codeSecret).update(`${email}\n${code}`).digest('hex')

  return {
    requestCode: async (email) => {
      const isReview = email === reviewAccount?.email
      const code = isReview ? reviewAccount.code : String(randomInt(1_000_000)).padStart(6, '0')
      const rows = await database.query(
        `INSERT INTO sign_in_codes AS current (email, code_hash, expires_at, first_sent_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE SET
           code_hash = excluded.code_hash,
           expires_at = excluded.expires_at,
           attempts = 0,
           sent = CASE WHEN current.first_sent_at < $5 THEN 1 ELSE current.sent + 1 END,
           first_sent_at =
             CASE WHEN current.first_sent_at < $5 THEN $4 ELSE current.first_sent_at END
         WHERE current.first_sent_at < $5 OR current.sent < $6
         RETURNING email`,
        [email, hashCode(email, code), ago(-CODE_LIFETIME), now(), ago(HOUR), MAX_CODES_PER_HOUR],
      )
      if (rows.length === 0)
        throw new HttpError(
          429,
          'too_many_codes',
          'Too many codes requested. Try again in an hour.',
        )
      if (!isReview) await sendCode(email, code)
    },

    signIn: async (email, code) => {
      const invalid = new HttpError(
        401,
        'invalid_code',
        'Wrong or expired code. Check it or request a new one.',
      )
      // Counted before the comparison. Otherwise, parallel requests could exceed the
      // limit.
      const [row] = await database.query<{ code_hash: string }>(
        `UPDATE sign_in_codes SET attempts = attempts + 1
         WHERE email = $1 AND expires_at > $2 AND attempts < $3
         RETURNING code_hash`,
        [email, now(), MAX_ATTEMPTS],
      )
      if (!row) throw invalid
      if (!timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hashCode(email, code))))
        throw invalid

      const token = randomBytes(32).toString('base64url')
      await database.transaction(async (query) => {
        await query('DELETE FROM sign_in_codes WHERE email = $1', [email])
        const [account] = await query<{ id: string }>(
          `INSERT INTO accounts (id, email, created_at) VALUES ($1, $2, $3)
           ON CONFLICT (email) DO UPDATE SET email = excluded.email
           RETURNING id`,
          [randomUUID(), email, now()],
        )
        await query('INSERT INTO sessions (token_hash, account_id, used_at) VALUES ($1, $2, $3)', [
          hashToken(token),
          account?.id,
          now(),
        ])
      })
      return { token, email }
    },

    authenticate: async (token) => {
      const [account] = await database.query<{ id: string; email: string; used_at: Date }>(
        `SELECT accounts.id, accounts.email, sessions.used_at
         FROM sessions JOIN accounts ON accounts.id = sessions.account_id
         WHERE token_hash = $1 AND used_at > $2`,
        [hashToken(token), ago(SESSION_LIFETIME)],
      )
      if (!account) return null
      // Updated once a day at most, to avoid a write in every request.
      if (account.used_at < ago(DAY))
        await database.query('UPDATE sessions SET used_at = $1 WHERE token_hash = $2', [
          now(),
          hashToken(token),
        ])
      return { id: account.id, email: account.email }
    },

    signOut: async (token) => {
      await database.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
    },

    // Foreign keys delete the sessions and calculations.
    remove: async (accountId) => {
      await database.query('DELETE FROM accounts WHERE id = $1', [accountId])
    },
  }
}
