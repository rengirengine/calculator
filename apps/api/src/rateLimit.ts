/**
 * Returns a function that returns false once a key exceeds `limit` calls per window.
 * Counts are in memory, separately for each server process.
 */
export const createRateLimit = (
  limit: number,
  windowMilliseconds: number,
  now: () => Date,
): ((key: string) => boolean) => {
  let startedAt = 0
  let counts = new Map<string, number>()
  return (key) => {
    const time = now().getTime()
    if (time - startedAt >= windowMilliseconds) {
      startedAt = time
      counts = new Map()
    }
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    return count <= limit
  }
}
