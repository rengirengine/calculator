/** Saves and opens calculations, and restores them from JSON. */

import { z } from 'zod'
import { contentSchema, tapeSchema } from './calculation.ts'
import {
  hasUnsavedChanges,
  initialState,
  type CalculatorSettings,
  type CalculatorState,
} from './calculator.ts'
import { DECIMAL_SYNTAX } from './decimal.ts'
import { copyName, sameContent, type Library, type StoredCalculation } from './sync.ts'
import { calculate } from './tape.ts'

const storedCalculationSchema = contentSchema.extend({
  id: z.uuid(),
  revision: z.number().int().positive().nullable(),
  pending: z.enum(['save', 'delete']).nullable(),
})

/** Returns null if the format is invalid. */
export const restoreCalculation = (value: unknown): StoredCalculation | null =>
  storedCalculationSchema.safeParse(value).data ?? null

const persistedStateSchema = z.object({
  tape: tapeSchema,
  memory: z.string().regex(DECIMAL_SYNTAX).nullable(),
  document: z
    .object({ id: z.uuid(), name: z.string(), client: z.string(), saved: tapeSchema })
    .nullable(),
  recent: z.array(z.object({ name: z.string(), tape: tapeSchema })),
})

/** Restores the tape, the memory and the recent tapes, but not the line being entered. */
export const restoreState = (value: unknown, settings: CalculatorSettings): CalculatorState => {
  const { data } = persistedStateSchema.safeParse(value)
  return data && calculate(data.tape).ok
    ? { ...initialState(settings), ...data, finished: data.tape.lines.length > 0 }
    : initialState(settings)
}

type Saving = {
  readonly name: string
  readonly client: string
  readonly now: Date
  readonly newId: () => string
}

/**
 * Saves the open tape. If another device changed the calculation in the meantime, the
 * tape is saved as a copy to keep both versions.
 */
export const saveToLibrary = (
  library: Library,
  state: CalculatorState,
  { name, client, now, newId }: Saving,
): { readonly library: Library; readonly state: CalculatorState } => {
  const { tape, document } = state
  const stored = document ? library[document.id] : undefined
  const isOutdated =
    document !== null &&
    stored !== undefined &&
    !sameContent({ ...stored, tape: document.saved }, stored)
  const id = document === null || isOutdated ? newId() : document.id
  const saved: StoredCalculation = {
    id,
    name: isOutdated && name === stored.name ? copyName(name) : name,
    client,
    tape,
    updatedAt: now.toISOString(),
    revision: isOutdated ? null : (stored?.revision ?? null),
    pending: 'save',
  }
  return {
    library: { ...library, [id]: saved },
    state: { ...state, document: { id, name: saved.name, client, saved: tape } },
  }
}

/** Shows the new version after a sync unless the open calculation has unsaved changes. */
export const refreshDocument = (library: Library, state: CalculatorState): CalculatorState => {
  const { document } = state
  const stored = document ? library[document.id] : undefined
  if (!document || !stored || hasUnsavedChanges(state)) return state
  if (sameContent({ ...stored, ...document, tape: document.saved }, stored)) return state
  return {
    ...state,
    tape: stored.tape,
    document: { id: stored.id, name: stored.name, client: stored.client, saved: stored.tape },
    finished: stored.tape.lines.length > 0,
  }
}

/** Lists the calculations, last changed first. */
export const listLibrary = (library: Library, search = ''): readonly StoredCalculation[] => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  return Object.values(library)
    .filter((calculation) => calculation.pending !== 'delete')
    .filter((calculation) => {
      const text = `${calculation.name} ${calculation.client}`.toLowerCase()
      return words.every((word) => text.includes(word))
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
}

/** The next sync deletes it on the other devices. */
export const removeFromLibrary = (library: Library, id: string): Library => {
  const stored = library[id]
  return stored ? { ...library, [id]: { ...stored, pending: 'delete' } } : library
}

/**
 * Library after signing in. The account can be a new one, for example after it was
 * deleted on another device. The next sync therefore uploads unchanged calculations
 * too. If the account has another version, that version replaces them.
 */
export const attached = (library: Library): Library =>
  Object.fromEntries(
    Object.entries(library).map(([id, calculation]) => [
      id,
      calculation.pending === null ? { ...calculation, revision: null } : calculation,
    ]),
  )

/** Library after signing out. Only calculations that were not uploaded stay on the device. */
export const withoutUploaded = (library: Library): Library =>
  Object.fromEntries(
    Object.entries(library).filter(
      ([, { pending, revision }]) => pending === 'save' || (pending === null && revision === null),
    ),
  )

/** Library after the account was deleted. All calculations stay on the device. */
export const detached = (library: Library): Library =>
  Object.fromEntries(
    Object.entries(library)
      .filter(([, { pending }]) => pending !== 'delete')
      .map(([id, calculation]) => [
        id,
        { ...calculation, revision: null, pending: 'save' as const },
      ]),
  )
