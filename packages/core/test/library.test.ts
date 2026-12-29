import { describe, expect, test } from 'vitest'
import {
  attached,
  detached,
  hasUnsavedChanges,
  initialState,
  listLibrary,
  open,
  refreshDocument,
  removeFromLibrary,
  restoreCalculation,
  restoreState,
  saveToLibrary,
  totalOf,
  withoutUploaded,
  type CalculatorState,
  type Library,
} from '../src/index.ts'
import { run, settings } from './keys.ts'

const FIRST = '00000000-0000-4000-8000-000000000001'
const SECOND = '00000000-0000-4000-8000-000000000002'

const save = (library: Library, state: CalculatorState, name: string, id = FIRST) =>
  saveToLibrary(library, state, {
    name,
    client: 'Kaya Ltd',
    now: new Date('2026-12-27T12:00:00Z'),
    newId: () => id,
  })

/** Library after another device changed the first calculation. */
const changedElsewhere = (library: Library): Library => ({
  [FIRST]: {
    ...library[FIRST]!,
    tape: run('999 =').tape,
    revision: 7,
    pending: null,
  },
})

describe('saving', () => {
  test('stores the tape and marks it for the upload', () => {
    const { library, state } = save({}, run('5 + 5 ='), 'March')
    expect(library[FIRST]).toMatchObject({ name: 'March', revision: null, pending: 'save' })
    expect(hasUnsavedChanges(state)).toBe(false)
  })

  test('updates the open calculation', () => {
    const first = save({}, run('5 + 5 ='), 'March')
    const second = save(first.library, run('+ 1 =', settings, first.state), 'April', SECOND)
    expect(Object.keys(second.library)).toEqual([FIRST])
    expect(second.library[FIRST]).toMatchObject({ name: 'April' })
  })

  test('creates a copy if another device has changed the calculation', () => {
    const { library, state } = save({}, run('5 + 5 ='), 'March')
    const changed = run('+ 1 =', settings, state)
    const second = save(changedElsewhere(library), changed, 'March', SECOND)
    expect(Object.values(second.library).map((item) => [item.name, totalOf(item.tape)])).toEqual([
      ['March', '999'],
      ['March (copy)', '11'],
    ])
    expect(second.state.document?.id).toBe(SECOND)
  })
})

describe('a sync', () => {
  const { library, state } = save({}, run('5 + 5 ='), 'March')

  test('updates the open calculation if it does not have unsaved changes', () => {
    expect(refreshDocument(library, state)).toBe(state)
    expect(totalOf(refreshDocument(changedElsewhere(library), state).tape)).toBe('999')
  })

  test('does not change a tape with unsaved changes', () => {
    const changed = run('+ 1 =', settings, state)
    expect(refreshDocument(changedElsewhere(library), changed)).toBe(changed)
  })
})

describe('the library', () => {
  const march = save({}, run('5 ='), 'March').library
  const both = save(march, run('6 ='), 'Payroll', SECOND).library

  test('can be searched by name and client', () => {
    expect(listLibrary(both, 'pay kaya').map((item) => item.name)).toEqual(['Payroll'])
    expect(listLibrary(both, 'rent')).toEqual([])
  })

  test('does not list deleted calculations', () => {
    expect(listLibrary(removeFromLibrary(both, FIRST))).toHaveLength(1)
    expect(removeFromLibrary(both, 'unknown')).toBe(both)
  })

  test('contains only changes that were not uploaded after signing out', () => {
    const uploaded = changedElsewhere(both)
    expect(withoutUploaded({ ...both, ...uploaded })).toEqual({ [SECOND]: both[SECOND] })
  })

  test('also contains calculations after signing out that the account may not contain', () => {
    const uploaded = attached(changedElsewhere(both))
    expect(uploaded[FIRST]).toMatchObject({ revision: null, pending: null })
    expect(withoutUploaded(uploaded)).toEqual(uploaded)
  })

  test('remains on the device after the account was deleted', () => {
    expect(detached(changedElsewhere(both))[FIRST]).toMatchObject({
      revision: null,
      pending: 'save',
    })
  })
})

describe('restoring', () => {
  test('returns the tape, the memory and the recent tapes', () => {
    const state = run('5 + 5 M+ 3 + 4 =')
    const restored = restoreState(JSON.parse(JSON.stringify(state)), settings)
    expect(restored).toEqual(state)
    expect(open(restored, settings, restored.tape, null).memory).toBe('10')
  })

  test.each([[null], [{}], ['text'], [{ ...run('1 ='), memory: 'NaN' }]])(
    'returns the initial state for %o',
    (value) => {
      expect(restoreState(value, settings)).toEqual(initialState(settings))
    },
  )

  test('rejects calculations with an unknown format', () => {
    const { library } = save({}, run('5 ='), 'March')
    expect(restoreCalculation(library[FIRST])).toEqual(library[FIRST])
    expect(restoreCalculation({ ...library[FIRST], tape: {} })).toBeNull()
  })
})
