/**
 * This module calculates the font size and the glyph width for the number in
 * the display.
 *
 * Archivo is a variable font with a width axis, whose `font-stretch` value can
 * be any percentage from 62 to 125 percent. Short numbers have the maximum font
 * size and a stretch of 125 percent. For longer numbers, the stretch is reduced
 * until the number fits. The font size is reduced only if the number does not
 * fit at 62 percent.
 *
 * The glyph widths are read from the table below instead of being measured in
 * the DOM, which makes `fit` a pure function. The end-to-end tests compare the
 * table with the widths that the browser renders.
 */

type Stops = readonly [narrow: number, regular: number, wide: number]

/**
 * Lists the three `font-stretch` percentages for which the table contains glyph
 * widths. Between two of these percentages, glyph widths change linearly.
 */
const STRETCH: Stops = [62, 100, 125]

/**
 * These constants contain the advance widths in em at the three percentages,
 * for Archivo at weight 900 with tabular figures. `DIGIT` is the width of all
 * digits, whereas `OTHER` contains the widths of the other characters in
 * formatted numbers.
 */
const DIGIT: Stops = [0.44, 0.667, 0.815]
const OTHER: Readonly<Record<string, Stops>> = {
  ',': [0.222, 0.333, 0.381],
  '.': [0.222, 0.333, 0.381],
  '−': [0.528, 0.66, 0.75],
  E: [0.462, 0.722, 0.86],
}

export const [MIN_STRETCH, , MAX_STRETCH] = STRETCH

/**
 * This constant is the maximum font size in `cqi`, which is a unit of 1 percent
 * of the width of the `.readout` element that contains the number.
 */
export const MAX_SIZE = 34

/**
 * This constant is the maximum fraction of the available width that the text
 * occupies. The remaining 3 percent is a margin for differences between
 * browsers in the rounding of glyph widths.
 */
const FILL = 0.97

export type Fit = { readonly size: number; readonly stretch: number }

/**
 * Returns the value at x of the piecewise linear interpolation through the
 * points (x0, y0), (x1, y1) and (x2, y2). For x below x0, the function returns
 * y0, whereas it returns y2 for x above x2.
 */
const interpolate = ([x0, x1, x2]: Stops, [y0, y1, y2]: Stops, x: number): number => {
  if (x <= x0) return y0
  if (x >= x2) return y2
  return x <= x1 ? y0 + ((x - x0) / (x1 - x0)) * (y1 - y0) : y1 + ((x - x1) / (x2 - x1)) * (y2 - y1)
}

const round = (n: number): number => Math.round(n * 100) / 100

/**
 * Returns the width of `text` in em at the three percentages. `text` is a
 * formatted number, which consists of digits and the characters `, . − E`.
 * Other characters are counted with the width of a digit.
 */
const widthsOf = (text: string): Stops =>
  Array.from(text, (glyph) => OTHER[glyph] ?? DIGIT).reduce<Stops>(
    ([a, b, c], [x, y, z]) => [a + x, b + y, c + z],
    [0, 0, 0],
  )

/** Returns the width of `text` in em at the given `font-stretch` percentage. */
export const widthInEm = (text: string, stretch: number): number =>
  interpolate(STRETCH, widthsOf(text), stretch)

/** Returns the font size in `cqi` and the `font-stretch` percentage for `text`. */
export const fit = (text: string): Fit => {
  const widths = widthsOf(text)
  // `size` is the largest size at which the text fits at the minimum stretch,
  // limited to `MAX_SIZE`.
  const size = Math.min(MAX_SIZE, (100 * FILL) / widths[0])
  // `room` is the available width in em at this font size.
  const room = (100 * FILL) / size

  // This interpolation has the widths as x values and the percentages as y
  // values. Therefore, it returns the stretch at which the text is `room`
  // wide. It is valid because the widths increase with the percentages.
  return { size: round(size), stretch: round(interpolate(widths, STRETCH, room)) }
}
