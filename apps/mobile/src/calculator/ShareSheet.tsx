import {
  toCsv,
  toHtml,
  toPlainText,
  type CalculatorState,
  type NumberFormat,
} from '@accountant-calculator/core'
import * as Clipboard from 'expo-clipboard'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'
import { Sheet } from '../ui/Sheet'
import { INSET } from '../ui/theme'
import { themed } from '../ui/themed'
import { shareCsv, sharePdf } from './share'

type Props = {
  readonly state: CalculatorState
  readonly format: NumberFormat
  readonly onClose: () => void
}

/** Removes characters that file names cannot contain. */
const toFileName = (name: string): string =>
  name.replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').trim() || 'Calculation'

export const ShareSheet = ({ state, format, onClose }: Props) => {
  const styles = useStyles()
  const [message, setMessage] = useState<{ readonly text: string; readonly failed: boolean }>()
  const { document, tape } = state
  const printable = { name: document?.name ?? '', client: document?.client ?? '', tape }
  const fileName = toFileName(printable.name)

  const run = (action: () => Promise<unknown>, success: string | null) => {
    action().then(
      () => (success === null ? onClose() : setMessage({ text: success, failed: false })),
      () => setMessage({ text: 'Sharing failed. Try again.', failed: true }),
    )
  }

  const today = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <Sheet title="Share calculation" onClose={onClose}>
      <View style={styles.buttons}>
        <Button
          label="PDF"
          onPress={() => run(() => sharePdf(fileName, toHtml(printable, format, today)), null)}
        />
        <Button
          label="CSV for spreadsheets"
          onPress={() => run(() => shareCsv(fileName, toCsv(printable)), null)}
        />
        <Button
          label="Copy as text"
          onPress={() =>
            run(() => Clipboard.setStringAsync(toPlainText(printable, format)), 'Copied.')
          }
        />
        {message ? (
          <Label role={message.failed ? 'alert' : 'status'} style={message.failed && styles.failed}>
            {message.text}
          </Label>
        ) : null}
      </View>
    </Sheet>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    buttons: { padding: INSET, gap: 12 },
    failed: { color: colors.alert },
  }),
)
