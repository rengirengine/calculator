/** Postgres inside the Node.js process, for tests and development. */

import { PGlite } from '@electric-sql/pglite'
import type { Database } from './database.ts'

/** Uses memory if `directory` is undefined. */
export const openEmbedded = (directory?: string): Database => {
  const postgres = new PGlite(directory)
  return {
    query: async <Row>(text: string, parameters: readonly unknown[] = []) =>
      (await postgres.query<Row>(text, [...parameters])).rows,
    transaction: (work) =>
      postgres.transaction((transaction) =>
        work(
          async <Row>(text: string, parameters: readonly unknown[] = []) =>
            (await transaction.query<Row>(text, [...parameters])).rows,
        ),
      ),
    close: () => postgres.close(),
  }
}
