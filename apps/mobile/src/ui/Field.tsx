import { useId, useState } from 'react'
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { Label } from './Label'
import { fonts, INSET, MAX_FONT_SCALE, RULE } from './theme'
import { themed, useTheme } from './themed'

type Props = Omit<TextInputProps, 'style' | 'onFocus' | 'onBlur'> & {
  readonly label: string
  /** Unit after the value, such as "%". */
  readonly unit?: string
}

/** Label on the left, input on the right. */
export const Field = ({ label, unit, ...props }: Props) => {
  const styles = useStyles()
  const { colors, isDark } = useTheme()
  const id = useId()
  const [isFocused, setIsFocused] = useState(false)
  return (
    <View style={[styles.row, isFocused ? styles.focused : null]}>
      <Label nativeID={id} style={styles.label}>
        {label}
      </Label>
      <TextInput
        aria-label={label}
        aria-labelledby={id}
        placeholderTextColor={colors.ink}
        selectionColor={colors.ink}
        keyboardAppearance={isDark ? 'dark' : 'light'}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        {...props}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={[styles.input, props.value === '' ? styles.empty : null]}
      />
      {unit === undefined ? null : <Label look="strong">{unit}</Label>}
    </View>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    row: {
      minHeight: 54,
      paddingHorizontal: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderBottomWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.paper,
    },
    // Replaces the focus ring, which public/index.html removes.
    focused: { backgroundColor: colors.tint },
    label: { flexShrink: 1 },
    input: {
      flex: 1,
      minWidth: 80,
      alignSelf: 'stretch',
      paddingVertical: 0,
      color: colors.ink,
      fontFamily: fonts.extraBold,
      fontSize: 18,
      textAlign: 'right',
    },
    // Makes placeholders look different from values.
    empty: { fontFamily: fonts.medium },
  }),
)
