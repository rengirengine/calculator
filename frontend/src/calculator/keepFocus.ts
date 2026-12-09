import type { MouseEvent } from 'react'

/**
 * This function is the `mousedown` handler of the keypad buttons and the
 * history buttons. It prevents a click from moving the keyboard focus to the
 * button.
 *
 * By default, browsers focus a button on `mousedown`, which is also sent for a
 * tap on a touch screen. If the "5" button had the focus, pressing Enter would
 * activate "5" again instead of "=". Calling `preventDefault` on `mousedown`
 * stops the focus change, although the buttons can still be focused with the
 * Tab key.
 */
export const keepFocus = (event: MouseEvent): void => event.preventDefault()
