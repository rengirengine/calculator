import * as SecureStore from 'expo-secure-store'

const KEY = 'session'

/** Session token in the iOS keychain or the Android keystore. */
export const credentials = {
  get: (): string | null => SecureStore.getItem(KEY),
  set: (token: string): void => SecureStore.setItem(KEY, token),
  remove: (): Promise<void> => SecureStore.deleteItemAsync(KEY),
}
