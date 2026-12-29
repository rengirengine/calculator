/** Storage of saved calculations. */

import {
  sameContent,
  type Changes,
  type Content,
  type RemoteCalculation,
  type Write,
} from '@accountant-calculator/core'
import type { Database, Query } from './database.ts'
import { HttpError } from './errors.ts'

const PAGE_SIZE = 100
const MAX_ACCOUNT_BYTES = 50 * 1024 * 1024

export type Calculations = {
  readonly find: (accountId: string, id: string) => Promise<RemoteCalculation | null>
  readonly changes: (accountId: string, after: number) => Promise<Changes>
  /**
   * Saves the content, or deletes the calculation if the content is null. If
   * `baseRevision` is outdated, nothing changes and the stored version is returned as a
   * conflict.
   */
  readonly write: (
    accountId: string,
    id: string,
    content: Content | null,
    baseRevision: number | null,
  ) => Promise<Write>
}

const select = async (
  query: Query,
  accountId: string,
  id: string,
): Promise<RemoteCalculation | null> => {
  const [row] = await query<RemoteCalculation>(
    'SELECT id, revision, content FROM calculations WHERE account_id = $1 AND id = $2',
    [accountId, id],
  )
  return row ?? null
}

const isSame = (stored: Content | null, requested: Content | null): boolean =>
  stored === null || requested === null ? stored === requested : sameContent(stored, requested)

export const createCalculations = (database: Database): Calculations => ({
  find: (accountId, id) => select(database.query, accountId, id),

  changes: async (accountId, after) => {
    const rows = await database.query<RemoteCalculation>(
      `SELECT id, revision, content FROM calculations
       WHERE account_id = $1 AND revision > $2 ORDER BY revision LIMIT $3`,
      [accountId, after, PAGE_SIZE + 1],
    )
    const calculations = rows.slice(0, PAGE_SIZE)
    return {
      calculations,
      revision: calculations.at(-1)?.revision ?? after,
      more: rows.length > PAGE_SIZE,
    }
  },

  write: (accountId, id, content, baseRevision) =>
    database.transaction(async (query) => {
      // Locks the account until the transaction ends. Otherwise, revisions could become
      // visible out of order, and clients could miss a change.
      await query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [accountId])
      const stored = await select(query, accountId, id)
      // The app repeats a request if the response was lost.
      if (stored && isSame(stored.content, content)) return { status: 'saved', remote: stored }
      if (stored && stored.revision !== baseRevision) return { status: 'conflict', remote: stored }
      if (!stored && content === null)
        throw new HttpError(404, 'not_found', 'Calculation not found.')

      if (content !== null) {
        const [size] = await query<{ bytes: number }>(
          `SELECT coalesce(sum(octet_length(content::text)), 0)::float8 AS bytes
           FROM calculations WHERE account_id = $1 AND id <> $2`,
          [accountId, id],
        )
        if ((size?.bytes ?? 0) + Buffer.byteLength(JSON.stringify(content)) > MAX_ACCOUNT_BYTES)
          throw new HttpError(
            403,
            'storage_full',
            'Cloud storage is full. Delete calculations you no longer need.',
          )
      }

      const [account] = await query<{ revision: number }>(
        'UPDATE accounts SET revision = revision + 1 WHERE id = $1 RETURNING revision',
        [accountId],
      )
      if (!account) throw new HttpError(401, 'signed_out', 'You are signed out. Sign in again.')
      await query(
        `INSERT INTO calculations (account_id, id, revision, content) VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (account_id, id)
         DO UPDATE SET revision = excluded.revision, content = excluded.content`,
        [accountId, id, account.revision, content === null ? null : JSON.stringify(content)],
      )
      return { status: 'saved', remote: { id, revision: account.revision, content } }
    }),
})
