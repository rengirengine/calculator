import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { Label } from './Label'
import { INSET, RULE } from './theme'
import { themed } from './themed'

type Props = {
  readonly label: string
  /** Accessible name, if it differs from the label. */
  readonly name?: string
  readonly look?: 'primary' | 'plain' | 'danger'
  readonly disabled?: boolean
  readonly onPress: () => void
  readonly style?: StyleProp<ViewStyle>
}

export const Button = ({
  label,
  name = label,
  look = 'plain',
  disabled = false,
  onPress,
  style,
}: Props) => {
  const styles = useStyles()
  const textStyles = useTextStyles()
  return (
    <Pressable
      role="button"
      aria-label={name}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, styles[look], style]}
    >
      <Label
        look="strong"
        numberOfLines={1}
        style={[textStyles[look], disabled ? textStyles.disabled : null]}
      >
        {label}
      </Label>
    </Pressable>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    button: {
      minHeight: 48,
      paddingHorizontal: INSET,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: RULE,
      borderColor: colors.ink,
    },
    primary: { backgroundColor: colors.ink },
    plain: { backgroundColor: colors.paper },
    danger: { backgroundColor: colors.paper, borderColor: colors.alert },
  }),
)

const useTextStyles = themed((colors) =>
  StyleSheet.create({
    primary: { color: colors.accent },
    plain: { color: colors.ink },
    danger: { color: colors.alert },
    disabled: { opacity: 0.4 },
  }),
)
