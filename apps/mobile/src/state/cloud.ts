/** Account and sync. */

import {
  ApiError,
  attached,
  createClient,
  detached,
  refreshDocument,
  synchronize,
  withoutUploaded,
  type Client,
} from '@accountant-calculator/core'
import { randomUUID } from 'expo-crypto'
import { z } from 'zod'
import { calculatorStore } from './calculator'
import { credentials } from './credentials'
import { libraryStore } from './library'
import { readJson } from './settings'
import { storage } from './storage'
import { createStore } from './store'

const KEY = 'account'

/** Empty in browsers, where the API has the same host. */
export const API_URL = process.env['EXPO_PUBLIC_API_URL'] ?? ''

const accountSchema = z.object({
  email: z.string(),
  /** Changes up to this revision are downloaded. */
  cursor: z.number().int().nonnegative(),
  syncedAt: z.string().nullable(),
})

type Account = z.infer<typeof accountSchema>

export type Cloud = {
  readonly account: Account | null
  readonly isSyncing: boolean
  readonly error: string | null
}

const restoreAccount = (): Account | null =>
  credentials.get() === null ? null : (accountSchema.safeParse(readJson(KEY)).data ?? null)

export const cloudStore = createStore<Cloud>(
  { account: restoreAccount(), isSyncing: false, error: null },
  ({ account }, previous) => {
    if (account === previous.account) return
    if (account) storage.set(KEY, JSON.stringify(account))
    else storage.remove(KEY)
  },
)

const clientWith = (token: string | null): Client =>
  createClient({ baseUrl: API_URL, token, fetch: (url, init) => fetch(url, init) })

const signedOut = (error: string | null): Cloud => ({ account: null, isSyncing: false, error })

const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Unexpected error. Try again later.'

let running: Promise<void> | null = null
let next: Promise<void> | null = null

/**
 * Syncs if the user is signed in. A call during a sync starts another one after it,
 * and the result resolves after that one.
 */
export const sync = (): Promise<void> => {
  if (running) {
    const startNext = () => {
      next = null
      return sync()
    }
    next ??= running.then(startNext, startNext)
    return next
  }
  running = runSync().finally(() => {
    running = null
  })
  return running
}

const runSync = async (): Promise<void> => {
  const token = credentials.get()
  if (token === null || !cloudStore.get().account) return
  // The user can sign out or delete the account during a sync.
  const isSignedIn = () => credentials.get() === token
  const update = (change: Partial<Account>) =>
    cloudStore.update((cloud) =>
      cloud.account ? { ...cloud, account: { ...cloud.account, ...change } } : cloud,
    )
  cloudStore.update((cloud) => ({ ...cloud, isSyncing: true }))
  try {
    await synchronize(
      clientWith(token),
      {
        read: () => ({
          library: libraryStore.get(),
          cursor: cloudStore.get().account?.cursor ?? 0,
        }),
        update: (change, cursor) => {
          if (!isSignedIn()) throw new Error('Signed out during the sync')
          libraryStore.update(change)
          if (cursor !== undefined) update({ cursor })
        },
      },
      randomUUID,
    )
    calculatorStore.update((state) => refreshDocument(libraryStore.get(), state))
    update({ syncedAt: new Date().toISOString() })
    cloudStore.update((cloud) => ({ ...cloud, isSyncing: false, error: null }))
  } catch (error) {
    if (!isSignedIn()) return
    if (error instanceof ApiError && error.code === 'signed_out') {
      await credentials.remove()
      cloudStore.update(() => signedOut(error.message))
    } else {
      cloudStore.update((cloud) => ({ ...cloud, isSyncing: false, error: messageOf(error) }))
    }
  }
}

/** Error message, or null after success. */
export type ActionResult = Promise<string | null>

const attempt = async (action: () => Promise<void>): ActionResult => {
  try {
    await action()
    return null
  } catch (error) {
    return messageOf(error)
  }
}

export const requestCode = (email: string): ActionResult =>
  attempt(() => clientWith(null).requestCode(email))

export const signIn = (email: string, code: string): ActionResult =>
  attempt(async () => {
    const session = await clientWith(null).signIn(email, code)
    credentials.set(session.token)
    libraryStore.update(attached)
    cloudStore.update(() => ({
      account: { email: session.email, cursor: 0, syncedAt: null },
      isSyncing: false,
      error: null,
    }))
    void sync()
  })

/** Uploads the last changes, then removes the cloud calculations from the device. */
export const signOut = (): ActionResult =>
  attempt(async () => {
    await sync()
    const token = credentials.get()
    if (token !== null) {
      // Signs out on the device even if the server cannot be reached.
      await clientWith(token)
        .signOut()
        .catch(() => undefined)
    }
    await credentials.remove()
    cloudStore.update(() => signedOut(null))
    libraryStore.update(withoutUploaded)
    calculatorStore.update((state) => ({ ...state, document: null }))
  })

/** Deletes the cloud data. Calculations on the device stay. */
export const deleteAccount = (): ActionResult =>
  attempt(async () => {
    await clientWith(credentials.get()).deleteAccount()
    await credentials.remove()
    cloudStore.update(() => signedOut(null))
    libraryStore.update(detached)
  })
