/** Exports a tape as CSV, text and HTML. The HTML becomes the PDF. */

import type { DecimalText } from './decimal.ts'
import { describeLine, formatAmount, lineDetail, type NumberFormat } from './format.ts'
import { calculate, type Tape } from './tape.ts'

export type Printable = { readonly name: string; readonly client: string; readonly tape: Tape }

/**
 * Quotes a CSV cell. Spreadsheets run text that starts with `=`, `+`, `-`, `@`, a tab
 * or a carriage return as a formula. An apostrophe prevents that.
 */
const textCell = (text: string): string =>
  `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`

const PLAIN: NumberFormat = { separators: 'comma-point', parentheses: false }

/** Removes separators and the minus sign U+2212, which spreadsheets cannot read. */
const numberCell = (value: DecimalText, tape: Tape): string =>
  formatAmount(value, tape.decimals, PLAIN).replaceAll(',', '').replaceAll('−', '-')

const rowsOf = (tape: Tape) => {
  const result = calculate(tape)
  return result.ok ? result : { rows: [], total: '0' }
}

export const toCsv = ({ tape }: Printable): string => {
  const { rows, total } = rowsOf(tape)
  return [
    ['Line', 'Note', 'Calculation', 'Amount', 'Subtotal'].join(','),
    ...rows.map(({ line, amount, subtotal }, index) =>
      [
        String(index + 1),
        textCell(line.note),
        textCell(describeLine(line, PLAIN)),
        numberCell(amount, tape),
        numberCell(subtotal, tape),
      ].join(','),
    ),
    ['', textCell('Total'), '', numberCell(total, tape), numberCell(total, tape)].join(','),
    '',
  ].join('\r\n')
}

export const toPlainText = ({ name, client, tape }: Printable, format: NumberFormat): string => {
  const { rows, total } = rowsOf(tape)
  const lines = rows.map(({ line, amount }) => ({
    label: line.note || describeLine(line, format),
    amount: formatAmount(amount, tape.decimals, format),
  }))
  const totalText = formatAmount(total, tape.decimals, format)
  const width = Math.max(...lines.map((line) => line.amount.length), totalText.length)
  return [
    ...[name, client].filter(Boolean),
    ...lines.map((line) => `${line.amount.padStart(width)}  ${line.label}`),
    '='.repeat(width),
    `${totalText.padStart(width)}  Total`,
  ].join('\n')
}

export const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

export const toHtml = (
  { name, client, tape }: Printable,
  format: NumberFormat,
  date: string,
): string => {
  const { rows, total } = rowsOf(tape)
  const body = rows
    .map(({ line, amount, subtotal }) => {
      const detail = escapeHtml(lineDetail(line, format) ?? '')
      const label = line.note
        ? `${escapeHtml(line.note)}${detail && `<small>${detail}</small>`}`
        : detail
      return `<tr><td>${label}</td><td>${formatAmount(amount, tape.decimals, format)}</td><td>${formatAmount(subtotal, tape.decimals, format)}</td></tr>`
    })
    .join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(name || 'Calculation')}</title><style>
@page { margin: 18mm }
body { margin: 0; color: #0b1d5c; font: 500 11pt Helvetica, Arial, sans-serif }
h1 { margin: 0; font-size: 24pt; font-weight: 900; font-style: italic }
p { margin: 4pt 0 0 }
table { width: 100%; margin-top: 18pt; border-collapse: collapse }
th, td { padding: 6pt 0; border-bottom: 1pt solid #0b1d5c; text-align: right; vertical-align: top; font-variant-numeric: tabular-nums }
th:first-child, td:first-child { text-align: left }
th { border-bottom-width: 2pt }
tr { break-inside: avoid }
small { display: block; font-size: 9pt }
tfoot td { border-bottom: 4pt double #0b1d5c; font-size: 14pt; font-weight: 800 }
</style></head><body><h1>${escapeHtml(name || 'Calculation')}</h1><p>${escapeHtml([client, date].filter(Boolean).join(', '))}</p>
<table><thead><tr><th>Item</th><th>Amount</th><th>Subtotal</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>Total</td><td>${formatAmount(total, tape.decimals, format)}</td><td></td></tr></tfoot></table></body></html>`
}
