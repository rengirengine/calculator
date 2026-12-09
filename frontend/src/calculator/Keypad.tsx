import type { ReactNode } from 'react'
import { keepFocus } from './keepFocus'
import { keycaps } from './keycaps'
import type { Key } from './machine'

type Props = {
  /** Contains the label of the keycap whose keyboard shortcut is held down, or null. */
  readonly held: string | null
  readonly onPress: (key: Key) => void
}

/**
 * Contains the markup for the three labels that are not rendered as plain text,
 * because Archivo does not have glyphs for the square root sign, the erase sign
 * or a superscript y. The first two labels are SVG drawings, whereas the third
 * label contains a <sup> element.
 */
const drawn: Readonly<Record<string, ReactNode>> = {
  '√': (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M3 16h5l5 10 7-22h10" />
    </svg>
  ),
  '⌫': (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M11 6h18v20H11L3 16zM16 12.5l7 7M23 12.5l-7 7" />
    </svg>
  ),
  xʸ: (
    <span aria-hidden="true">
      x<sup>y</sup>
    </span>
  ),
}

/**
 * Returns the value of the `aria-keyshortcuts` attribute for a list of
 * `KeyboardEvent.key` values, or undefined for an empty list.
 *
 * In the attribute value, the shortcuts are separated by spaces. The plus key
 * is written as "Plus", because "+" separates the keys of a combination such as
 * "Control+C".
 */
const ariaShortcuts = (shortcuts: readonly string[]): string | undefined =>
  shortcuts.map((shortcut) => (shortcut === '+' ? 'Plus' : shortcut)).join(' ') || undefined

export const Keypad = ({ held, onPress }: Props) => (
  <div className="keypad" role="group" aria-label="Keypad">
    {keycaps.map(({ key, label, name, look, shortcuts, wide }) => (
      <button
        key={label}
        type="button"
        className="key"
        data-look={look}
        data-wide={wide}
        data-held={label === held ? true : undefined}
        aria-label={name}
        aria-keyshortcuts={ariaShortcuts(shortcuts)}
        onMouseDown={keepFocus}
        onClick={() => onPress(key)}
      >
        {drawn[label] ?? label}
      </button>
    ))}
  </div>
)
