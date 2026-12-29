/** Database access and schema. */

import { Pool } from 'pg'

export type Query = <Row>(text: string, parameters?: readonly unknown[]) => Promise<Row[]>

export type Database = {
  readonly query: Query
  /** Rolls back if `work` rejects. */
  readonly transaction: <Value>(work: (query: Query) => Promise<Value>) => Promise<Value>
  readonly close: () => Promise<void>
}

const logError = (error: Error): void =>
  console.error(JSON.stringify({ level: 'error', error: error.message }))

export const connect = (url: string): Database => {
  const pool = new Pool({ connectionString: url, max: 10 })
  // Without a listener, a lost connection ends the process. The pool reports only
  // connections that are not in use.
  pool.on('error', logError)
  return {
    query: async <Row>(text: string, parameters: readonly unknown[] = []) =>
      (await pool.query(text, [...parameters])).rows as Row[],
    transaction: async (work) => {
      const connection = await pool.connect()
      connection.on('error', logError)
      try {
        await connection.query('BEGIN')
        const value = await work(
          async <Row>(text: string, parameters: readonly unknown[] = []) =>
            (await connection.query(text, [...parameters])).rows as Row[],
        )
        await connection.query('COMMIT')
        return value
      } catch (error) {
        // Fails if the connection was lost, which also ends the transaction.
        await connection.query('ROLLBACK').catch(() => undefined)
        throw error
      } finally {
        connection.off('error', logError)
        connection.release()
      }
    },
    close: () => pool.end(),
  }
}

/**
 * Schema changes in order. Only add new ones at the end, because production has already
 * applied the others.
 */
const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `CREATE TABLE accounts (
      id uuid PRIMARY KEY,
      email text NOT NULL UNIQUE,
      revision integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL
    )`,
    `CREATE TABLE sign_in_codes (
      email text PRIMARY KEY,
      code_hash text NOT NULL,
      expires_at timestamptz NOT NULL,
      attempts integer NOT NULL DEFAULT 0,
      sent integer NOT NULL DEFAULT 1,
      first_sent_at timestamptz NOT NULL
    )`,
    `CREATE TABLE sessions (
      token_hash text PRIMARY KEY,
      account_id uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
      used_at timestamptz NOT NULL
    )`,
    `CREATE INDEX sessions_account ON sessions (account_id)`,
    // The content of a deleted calculation is null. The row stays to sync the deletion
    // to other devices.
    `CREATE TABLE calculations (
      account_id uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
      id uuid NOT NULL,
      revision integer NOT NULL,
      content jsonb,
      PRIMARY KEY (account_id, id)
    )`,
    `CREATE UNIQUE INDEX calculations_revision ON calculations (account_id, revision)`,
  ],
]

/** Lock that prevents two servers from migrating at once. */
const MIGRATION_LOCK = 4_120_231

export const migrate = (database: Database): Promise<void> =>
  database.transaction(async (query) => {
    await query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK])
    await query('CREATE TABLE IF NOT EXISTS migrations (version integer PRIMARY KEY)')
    const applied = await query<{ version: number }>('SELECT version FROM migrations')
    const versions = new Set(applied.map((row) => row.version))
    for (const [version, statements] of MIGRATIONS.entries()) {
      if (versions.has(version)) continue
      for (const statement of statements) await query(statement)
      await query('INSERT INTO migrations (version) VALUES ($1)', [version])
    }
  })
