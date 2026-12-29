import { useEffect, useEffectEvent, useState } from 'react'
import { Platform } from 'react-native'
import type { Action, Keycap } from './keycaps'

const findKeycap = (keycaps: readonly Keycap[], pressed: string): Keycap | undefined => {
  const key = pressed.length === 1 ? pressed.toLowerCase() : pressed
  return keycaps.find((keycap) => keycap.shortcuts.includes(key))
}

const isInput = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement

/**
 * Keeps the focus off clicked buttons. Otherwise, a focus ring appears as soon as the
 * user types.
 */
const keepFocus = (event: MouseEvent): void => {
  const isButton =
    event.target instanceof Element && event.target.closest('[role=button], [role=radio]')
  if (isButton && !isInput(document.activeElement)) event.preventDefault()
}

/** Handles shortcuts in browsers. Returns the key that is held down, or null. */
export const useKeyboard = (
  keycaps: readonly Keycap[],
  isEnabled: boolean,
  onPress: (action: Action) => void,
): Keycap | null => {
  const [held, setHeld] = useState<Keycap | null>(null)

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!isEnabled || event.metaKey || event.ctrlKey || event.altKey || isInput(event.target))
      return
    const keycap = findKeycap(keycaps, event.key)
    if (!keycap) return
    // Otherwise, Enter would also click the focused button.
    event.preventDefault()
    setHeld(keycap)
    onPress(keycap.action)
  })

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const release = () => setHeld(null)
    const press = (event: KeyboardEvent) => handleKeyDown(event)
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', release)
    window.addEventListener('mousedown', keepFocus)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', release)
      window.removeEventListener('mousedown', keepFocus)
    }
  }, [])

  return held
}
