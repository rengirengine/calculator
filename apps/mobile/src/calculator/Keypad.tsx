import { Pressable, StyleSheet, View } from 'react-native'
import { RULE } from '../ui/theme'
import { themed } from '../ui/themed'
import { KeyLabel } from './KeyLabel'
import { ACCOUNTANT, STANDARD, type Action, type Keycap } from './keycaps'

type KeypadProps = {
  /** Height of a digit row. */
  readonly rowHeight: number
  /** "C" while it clears only the entry, otherwise "AC". */
  readonly clearLabel: string
  /** Key whose shortcut is held down. */
  readonly held: Keycap | null
  readonly onPress: (action: Action) => void
}

type Face = { readonly face: string; readonly mark: string }

const useFaces = themed((colors): Readonly<Record<Keycap['look'], Face>> => ({
  digit: { face: colors.tint, mark: colors.ink },
  function: { face: colors.paper, mark: colors.ink },
  operator: { face: colors.ink, mark: colors.accent },
  equals: { face: colors.accent, mark: colors.ink },
}))

type KeyProps = Omit<KeypadProps, 'rowHeight'> & {
  readonly keycap: Keycap
  readonly height: number
}

/** A tap does not change the look of a key, because browsers show that change inconsistently. */
const KeyButton = ({ keycap, height, clearLabel, held, onPress }: KeyProps) => {
  const styles = useStyles()
  const { face, mark } = useFaces()[keycap.look]
  const isHeld = keycap === held
  const columns = keycap.columns ?? 1
  const label = keycap.action.kind === 'clear' ? clearLabel : keycap.label
  return (
    <Pressable
      role="button"
      aria-label={label === 'C' ? 'Clear entry' : keycap.name}
      onPress={() => onPress(keycap.action)}
      style={[
        styles.key,
        {
          flexGrow: columns,
          // Includes the lines between the covered columns.
          flexBasis: (columns - 1) * RULE,
          backgroundColor: isHeld ? mark : face,
        },
      ]}
    >
      <KeyLabel keycap={keycap} label={label} color={isHeld ? face : mark} rowHeight={height} />
    </Pressable>
  )
}

type KeyRowProps = Omit<KeyProps, 'keycap'> & { readonly keycaps: readonly Keycap[] }

const KeyRow = ({ keycaps, height, ...props }: KeyRowProps) => {
  const styles = useStyles()
  return (
    <View style={[styles.row, { height }]}>
      {keycaps.map((keycap) => (
        <KeyButton key={keycap.name} keycap={keycap} height={height} {...props} />
      ))}
    </View>
  )
}

export const StandardKeypad = ({ rowHeight, ...props }: KeypadProps) => {
  const styles = useStyles()
  return (
    <View role="group" aria-label="Keypad" style={styles.rows}>
      {STANDARD.map((row, index) => (
        <KeyRow key={index} keycaps={row} height={rowHeight} {...props} />
      ))}
    </View>
  )
}

/** Height of a function row relative to a digit row. */
export const FUNCTION_ROW = 0.8

export const AccountantKeypad = ({ rowHeight, ...props }: KeypadProps) => {
  const styles = useStyles()
  const functionHeight = Math.round(rowHeight * FUNCTION_ROW)
  return (
    <View role="group" aria-label="Keypad" style={styles.rows}>
      {ACCOUNTANT.functions.map((row, index) => (
        <KeyRow key={index} keycaps={row} height={functionHeight} {...props} />
      ))}
      <View style={styles.row}>
        <View style={[styles.rows, styles.digits]}>
          {ACCOUNTANT.digits.map((row, index) => (
            <KeyRow key={index} keycaps={row} height={rowHeight} {...props} />
          ))}
        </View>
        {ACCOUNTANT.operators.map((column, index) => (
          <View key={index} style={[styles.rows, styles.operators]}>
            {column.map((keycap, row) => (
              // The third key is two rows tall.
              <View
                key={keycap.name}
                style={[styles.row, { height: row === 2 ? 2 * rowHeight + RULE : rowHeight }]}
              >
                <KeyButton keycap={keycap} height={rowHeight} {...props} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    // The background shows through the gaps as lines.
    rows: { gap: RULE, backgroundColor: colors.ink },
    row: { flexDirection: 'row', gap: RULE, backgroundColor: colors.ink },
    // Three of the five columns, with the two lines between them.
    digits: { flexGrow: 3, flexShrink: 1, flexBasis: 2 * RULE },
    operators: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
    key: { flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  }),
)
