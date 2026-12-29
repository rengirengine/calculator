import { createServer, type AddressInfo } from 'node:net'
import { afterEach, expect, test, vi } from 'vitest'
import { connect } from '../src/database.ts'

const message = (type: string, body: readonly number[]): Buffer => {
  const header = Buffer.alloc(5)
  header.write(type)
  header.writeInt32BE(body.length + 4, 1)
  return Buffer.concat([header, Buffer.from(body)])
}

/** Accepts sign-ins like Postgres, but closes the connection at the first query. */
const server = createServer((socket) => {
  socket.once('data', () => {
    socket.write(Buffer.concat([message('R', [0, 0, 0, 0]), message('Z', [73])]))
    socket.once('data', () => socket.destroy())
  })
})

afterEach(() => {
  server.close()
  vi.restoreAllMocks()
})

// Without a listener for the error, Vitest reports an unhandled error.
test('a transaction rejects if the connection is lost', async () => {
  const log = vi.spyOn(console, 'error').mockReturnValue()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const database = connect(`postgres://user:password@127.0.0.1:${String(port)}/test`)
  await expect(database.transaction((query) => query('SELECT 1'))).rejects.toThrow(
    'Connection terminated unexpectedly',
  )
  expect(log).toHaveBeenCalledOnce()
  await database.close()
})
