import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Label } from './Label'
import { RULE } from './theme'
import { themed } from './themed'

type Props<Value extends string | number> = {
  readonly name: string
  readonly options: readonly { readonly value: Value; readonly label: string }[]
  readonly value: Value
  readonly onChange: (value: Value) => void
  /** Equal widths, widths that fit the labels, or two options per row. */
  readonly layout?: 'equal' | 'fit' | 'grid'
  readonly style?: StyleProp<ViewStyle>
}

/** A row of options with one selected. */
export const Choice = <Value extends string | number>({
  name,
  options,
  value,
  onChange,
  layout = 'equal',
  style,
}: Props<Value>) => {
  const styles = useStyles()
  return (
    <View role="radiogroup" aria-label={name} style={[styles.row, style]}>
      {options.map((option) => {
        const isSelected = option.value === value
        return (
          <Pressable
            key={option.value}
            role="radio"
            aria-checked={isSelected}
            aria-label={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.option, styles[layout], isSelected ? styles.selected : null]}
          >
            <Label
              look="strong"
              numberOfLines={layout === 'fit' ? 1 : 2}
              style={[styles.label, isSelected ? styles.selectedLabel : null]}
            >
              {option.label}
            </Label>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    // The background shows through the gaps as lines.
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: RULE, backgroundColor: colors.ink },
    option: {
      flexGrow: 1,
      minHeight: 46,
      paddingHorizontal: 6,
      paddingVertical: 6,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.paper,
    },
    equal: { flexShrink: 1, flexBasis: 0 },
    fit: { flexShrink: 0, flexBasis: 'auto' },
    grid: { flexShrink: 1, flexBasis: '40%' },
    selected: { backgroundColor: colors.ink },
    label: { fontSize: 15, lineHeight: 18, textAlign: 'center' },
    selectedLabel: { color: colors.accent },
  }),
)
