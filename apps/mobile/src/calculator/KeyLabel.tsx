import { StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { fonts } from '../ui/theme'
import type { Keycap } from './keycaps'

/** Drawings of signs that Aileron does not have or draws too small. */
const DRAWINGS: Readonly<Record<string, string>> = {
  '√': 'M3 16h5l5 10 7-22h10',
  '±': 'M16 5v16M8 13h16M8 26.5h16',
  '⌫': 'M11 6h18v20H11L3 16zM16 12.5l7 7M23 12.5l-7 7',
}

const MAX_WORD_SIZE = 16
const MAX_SIZES: Readonly<Record<Keycap['look'], number>> = {
  digit: 32,
  function: 22,
  operator: 36,
  equals: 36,
}

type Props = {
  readonly keycap: Keycap
  readonly label: string
  readonly color: string
  readonly rowHeight: number
}

/** The size depends on the row height. */
export const KeyLabel = ({ keycap, label, color, rowHeight }: Props) => {
  const drawing = DRAWINGS[label]
  if (drawing !== undefined) {
    const size = Math.min(28, rowHeight * 0.48)
    return (
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path d={drawing} fill="none" stroke={color} strokeWidth={3.5} />
      </Svg>
    )
  }
  if (label === 'xʸ') return <PowerLabel color={color} rowHeight={rowHeight} />
  const isWord = label.length > 2
  const fontSize = Math.min(isWord ? MAX_WORD_SIZE : MAX_SIZES[keycap.look], rowHeight * 0.52)
  return (
    <Text
      allowFontScaling={false}
      style={[
        isWord ? styles.word : styles.label,
        { color, fontSize, lineHeight: fontSize * 1.2 },
        // These signs sit slightly too low in Aileron.
        keycap.look === 'operator' || keycap.look === 'equals'
          ? { marginBottom: fontSize * 0.06 }
          : null,
      ]}
    >
      {label}
    </Text>
  )
}

/** React Native does not support superscript. */
const PowerLabel = ({ color, rowHeight }: Pick<Props, 'color' | 'rowHeight'>) => {
  const fontSize = Math.min(MAX_SIZES.function, rowHeight * 0.52)
  return (
    <View style={styles.power}>
      <Text allowFontScaling={false} style={[styles.label, { color, fontSize }]}>
        x
      </Text>
      <Text
        allowFontScaling={false}
        style={[styles.label, { color, fontSize: fontSize * 0.62, marginTop: -fontSize * 0.12 }]}
      >
        y
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.wideExtraBold },
  power: { flexDirection: 'row', alignItems: 'flex-start' },
  word: { fontFamily: fonts.extraBold },
})
