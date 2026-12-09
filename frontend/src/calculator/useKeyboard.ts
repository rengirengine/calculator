import { useEffect, useState } from 'react'
import { keycapFor } from './keycaps'
import type { Key } from './machine'

/**
 * This React hook listens for keyboard events on the window while the component
 * is mounted. If a pressed key is the shortcut of a keycap, the hook calls
 * `press` with the key of that keycap.
 *
 * The hook returns the label of the keycap whose shortcut is held down, or
 * null. The keypad renders the button of that keycap with its two colors
 * exchanged.
 */
export const useKeyboard = (press: (key: Key) => void): string | null => {
  // `code` is the `KeyboardEvent.code` of the physical key that is held down,
  // whose keycap has the label `label`.
  const [held, setHeld] = useState<{ readonly label: string; readonly code: string } | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Key combinations with Ctrl, Cmd or Alt, such as Ctrl+R, are browser
      // shortcuts, for which the handler returns without calling `press`.
      if (event.ctrlKey || event.metaKey || event.altKey) return
      // Enter is the equals key unless a button has the focus, in which case
      // the browser activates that button by default.
      if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return

      const keycap = keycapFor(event.key)
      if (!keycap) return
      // The default action of the browser is prevented for calculator
      // shortcuts. Otherwise, Firefox would open the quick find bar for "/",
      // whereas some browsers would navigate to the previous page for
      // Backspace.
      event.preventDefault()
      press(keycap.key)
      setHeld({ label: keycap.label, code: event.code })
    }
    // `held` is set to null when the physical key in `held` is released. The
    // release of another key does not change it, because during fast typing,
    // users often press the next key before they release the previous one.
    //
    // The comparison uses `code` because `key` can differ between keydown and
    // keyup. For example, when the user releases Shift before 5 after typing
    // "%", the keydown event has the key "%", whereas the keyup event has the
    // key "5". In both events, `code` is "Digit5".
    const onKeyUp = (event: KeyboardEvent) =>
      setHeld((current) => (current?.code === event.code ? null : current))
    // If the window loses the focus while a key is held down, the keyup event
    // is not dispatched to the window.
    const onBlur = () => setHeld(null)

    // Aborting this signal removes all three listeners.
    const listening = new AbortController()
    const { signal } = listening
    window.addEventListener('keydown', onKeyDown, { signal })
    window.addEventListener('keyup', onKeyUp, { signal })
    window.addEventListener('blur', onBlur, { signal })
    return () => listening.abort()
  }, [press])

  return held?.label ?? null
}
