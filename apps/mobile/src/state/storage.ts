import Storage from 'expo-sqlite/kv-store'

/** Browsers use storage.web.ts instead. */
export const storage = {
  get: (key: string): string | null => Storage.getItemSync(key),
  set: (key: string, value: string): void => Storage.setItemSync(key, value),
  remove: (key: string): void => {
    Storage.removeItemSync(key)
  },
  keys: (): readonly string[] => Storage.getAllKeysSync(),
}
