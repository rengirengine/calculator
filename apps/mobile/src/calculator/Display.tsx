import { caption, readout, type CalculatorState } from '@accountant-calculator/core'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { numberFormat, type Settings } from '../state/settings'
import { fit } from '../ui/fit'
import { Label } from '../ui/Label'
import { INSET } from '../ui/theme'
import { themed, useTheme } from '../ui/themed'

type Props = {
  readonly state: CalculatorState
  readonly settings: Settings
  readonly addMode: boolean
  /** Maximum font size. */
  readonly maxSize: number
  /** If true, the caption is beside the number. */
  readonly isShort: boolean
}

const LINE_HEIGHT = 1.2

/** The number, with the calculation or an error above it. */
export const Display = ({ state, settings, addMode, maxSize, isShort }: Props) => {
  const styles = useStyles()
  const { colors } = useTheme()
  const [size, setSize] = useState({ width: 0, height: 0 })
  const format = numberFormat(settings)
  const number = readout(state, addMode, format)
  const { fontFamily, fontSize } = fit(
    number,
    size.width,
    Math.min(maxSize, size.height / LINE_HEIGHT),
  )
  const hasError = state.error !== null
  const color = hasError ? colors.paper : colors.ink
  return (
    <View
      role="region"
      aria-label="Display"
      style={[styles.display, isShort ? styles.short : null, hasError ? styles.failed : null]}
    >
      <View style={[styles.header, isShort ? styles.headerShort : null]}>
        {state.memory === null ? null : (
          <Label look="strong" aria-label="Memory in use" style={{ color }}>
            M
          </Label>
        )}
        <Label
          role={hasError ? 'alert' : undefined}
          testID="caption"
          numberOfLines={1}
          style={[styles.caption, isShort ? styles.captionShort : null, { color }]}
        >
          {state.error ?? caption(state, format)}
        </Label>
      </View>
      <View
        style={[styles.number, isShort ? styles.numberShort : null]}
        onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}
      >
        {size.width === 0 ? null : (
          <Text
            testID="readout"
            aria-live="polite"
            allowFontScaling={false}
            numberOfLines={1}
            style={{ color, fontFamily, fontSize, lineHeight: fontSize * LINE_HEIGHT }}
          >
            {number}
          </Text>
        )}
      </View>
    </View>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    display: {
      flex: 1,
      paddingHorizontal: INSET,
      paddingTop: 10,
      paddingBottom: 8,
      backgroundColor: colors.accent,
    },
    short: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4, paddingBottom: 4 },
    failed: { backgroundColor: colors.alert },
    header: { minHeight: 24, flexDirection: 'row', gap: 12 },
    headerShort: { flex: 2 },
    caption: { flex: 1, textAlign: 'right' },
    captionShort: { textAlign: 'left' },
    number: { flex: 1, minHeight: 0, alignItems: 'flex-end', justifyContent: 'flex-end' },
    numberShort: { flex: 3, alignSelf: 'stretch', justifyContent: 'center' },
  }),
)
