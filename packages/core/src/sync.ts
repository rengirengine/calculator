/**
 * Syncs the device with the API.
 *
 * Each change names the revision it is based on. If two devices changed the same
 * calculation, both versions are kept.
 */

import { MAX_NAME, type Changes, type Content, type RemoteCalculation } from './calculation.ts'
import { ApiError } from './client.ts'

/** A calculation on the device. */
export type StoredCalculation = Content & {
  readonly id: string
  /** Last revision from the API, or null if the account may not contain it. */
  readonly revision: number | null
  /** Change that is not uploaded yet. */
  readonly pending: 'save' | 'delete' | null
}

export type Library = Readonly<Record<string, StoredCalculation>>

export type Write =
  | { readonly status: 'saved'; readonly remote: RemoteCalculation }
  /** Another device changed the calculation. `remote` is the version in the cloud. */
  | { readonly status: 'conflict'; readonly remote: RemoteCalculation }

export type CloudApi = {
  readonly save: (id: string, content: Content, baseRevision: number | null) => Promise<Write>
  readonly remove: (id: string, baseRevision: number) => Promise<Write>
  readonly changes: (after: number) => Promise<Changes>
}

export type LibraryStore = {
  readonly read: () => { readonly library: Library; readonly cursor: number }
  readonly update: (change: (library: Library) => Library, cursor?: number) => void
}

const contentOf = ({ name, client, tape, updatedAt }: Content): Content => ({
  name,
  client,
  tape,
  updatedAt,
})

const without = (library: Library, id: string): Library =>
  Object.fromEntries(Object.entries(library).filter(([key]) => key !== id))

const put = (library: Library, calculation: StoredCalculation): Library => ({
  ...library,
  [calculation.id]: calculation,
})

/** Compares values, because the order of JSON keys can differ. */
export const sameContent = (a: Content, b: Content): boolean =>
  a.name === b.name && a.client === b.client && canonical(a.tape) === canonical(b.tape)

const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, nested: unknown) =>
    nested !== null && typeof nested === 'object' && !Array.isArray(nested)
      ? Object.fromEntries(Object.entries(nested).sort(([a], [b]) => (a < b ? -1 : 1)))
      : nested,
  )

const COPY = ' (copy)'

/** Shortens the name if necessary, but does not cut an emoji in half. */
export const copyName = (name: string): string =>
  name.slice(0, MAX_NAME - COPY.length).replace(/[\uD800-\uDBFF]$/, '') + COPY

/** Adds a calculation from the API to the library. */
const mergeRemote = (library: Library, remote: RemoteCalculation, newId: () => string): Library => {
  const local = library[remote.id]
  const { id, revision, content } = remote
  const accepted = content
    ? put(library, { ...content, id, revision, pending: null })
    : without(library, id)

  if (!local?.pending) return accepted
  if (revision === local.revision) return library
  // Deleted here, but changed later on another device. The change wins.
  if (local.pending === 'delete') return accepted
  // Deleted on another device, but changed here. The next upload restores it.
  if (!content) return put(library, { ...local, revision })
  if (sameContent(content, local)) return accepted
  const copy: StoredCalculation = {
    ...local,
    id: newId(),
    name: copyName(local.name),
    revision: null,
    pending: 'save',
  }
  return put(accepted, copy)
}

/** Library after `sent` was uploaded. A change made during the upload stays pending. */
const confirmUpload = (
  library: Library,
  sent: StoredCalculation,
  remote: RemoteCalculation,
): Library => {
  const local = library[sent.id]
  if (!local) return library
  if (local !== sent) return put(library, { ...local, revision: remote.revision })
  return remote.content
    ? put(library, { ...local, revision: remote.revision, pending: null })
    : without(library, sent.id)
}

const MAX_ROUNDS = 5

/**
 * Uploads pending changes and downloads new ones. Rejects if a request fails. Changes
 * that were not uploaded stay pending.
 */
export const synchronize = async (
  api: CloudApi,
  store: LibraryStore,
  newId: () => string,
): Promise<void> => {
  // Conflicts create copies, which the next round uploads.
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const pending = Object.values(store.read().library).filter(
      ({ pending, revision }) => pending !== null || revision === null,
    )
    if (round > 0 && pending.length === 0) return
    for (const calculation of pending) await upload(api, store, calculation, newId)
    await download(api, store, newId)
  }
}

const remove = async (api: CloudApi, id: string, baseRevision: number): Promise<Write> => {
  try {
    return await api.remove(id, baseRevision)
  } catch (error) {
    // A new account does not contain the calculation.
    if (error instanceof ApiError && error.code === 'not_found')
      return { status: 'saved', remote: { id, revision: baseRevision, content: null } }
    throw error
  }
}

const upload = async (
  api: CloudApi,
  store: LibraryStore,
  calculation: StoredCalculation,
  newId: () => string,
): Promise<void> => {
  const { id, revision, pending } = calculation
  if (pending === 'delete' && revision === null) {
    store.update((library) => without(library, id))
    return
  }
  const write =
    pending === 'delete' && revision !== null
      ? await remove(api, id, revision)
      : await api.save(id, contentOf(calculation), revision)
  store.update((library) =>
    write.status === 'saved'
      ? confirmUpload(library, calculation, write.remote)
      : mergeRemote(library, write.remote, newId),
  )
}

const download = async (api: CloudApi, store: LibraryStore, newId: () => string): Promise<void> => {
  for (let more = true; more;) {
    const page = await api.changes(store.read().cursor)
    store.update(
      (library) =>
        page.calculations.reduce((merged, remote) => mergeRemote(merged, remote, newId), library),
      page.revision,
    )
    more = page.more
  }
}
