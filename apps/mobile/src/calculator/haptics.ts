import * as Haptics from 'expo-haptics'

/** Short vibration on phones that support it. */
export const tapFeedback = (): void => {
  void Haptics.selectionAsync().catch(() => undefined)
}
