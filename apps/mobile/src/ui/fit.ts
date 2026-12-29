import { GLYPH_WIDTHS } from './glyphWidths.ts'

/** Leaves 3 percent for differences between text renderers. */
const FILL = 0.97

export type Fit = { readonly fontFamily: string; readonly fontSize: number }

const widthInEm = (text: string, widths: Readonly<Record<string, number>>): number =>
  Array.from(text).reduce((sum, character) => sum + (widths[character] ?? widths['0'] ?? 1), 0)

/**
 * Returns the widest font that fits at the maximum size. If none fits, the narrowest
 * one is scaled down.
 */
export const fit = (text: string, width: number, maxSize: number): Fit => {
  const candidates = Object.entries(GLYPH_WIDTHS)
    .map(([stretch, widths]) => ({ stretch: Number(stretch), em: widthInEm(text, widths) }))
    .sort((a, b) => b.stretch - a.stretch)
  const available = width * FILL
  const fitting = candidates.find(({ em }) => em * maxSize <= available)
  const chosen = fitting ?? candidates.at(-1)
  return {
    fontFamily: `AileronNumber-${String(chosen?.stretch ?? 100)}`,
    fontSize: fitting ? maxSize : Math.floor((available / (chosen?.em ?? 1)) * 10) / 10,
  }
}
