const KEY = 'session'

export const credentials = {
  get: (): string | null => localStorage.getItem(KEY),
  set: (token: string): void => localStorage.setItem(KEY, token),
  remove: (): Promise<void> => {
    localStorage.removeItem(KEY)
    return Promise.resolve()
  },
}
