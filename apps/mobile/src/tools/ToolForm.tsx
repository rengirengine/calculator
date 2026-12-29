import {
  formatAmount,
  parseNumber,
  scheduleCsv,
  type DecimalText,
  type Line,
  type Outcome,
} from '@accountant-calculator/core'
import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { shareCsv } from '../calculator/share'
import { addToTape } from '../state/calculator'
import { numberFormat, settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { GroupHeading, Row } from '../ui/Row'
import { INSET } from '../ui/theme'
import { themed } from '../ui/themed'

/** Returns the number format and a formatter for two decimals. */
export const useMoney = () => {
  const format = numberFormat(useStore(settingsStore))
  return { format, money: (value: DecimalText) => formatAmount(value, 2, format) }
}

type NumberFieldProps = {
  readonly label: string
  readonly unit?: string
  readonly value: string
  readonly onChange: (text: string) => void
}

export const NumberField = ({ onChange, ...props }: NumberFieldProps) => (
  <Field {...props} onChangeText={onChange} keyboardType="decimal-pad" placeholder="0" />
)

/** Calculates the result from the inputs. Returns null while an input is empty. */
export const useOutcome = <Name extends string, Value>(
  inputs: Readonly<Record<Name, string>>,
  calculate: (numbers: Readonly<Record<Name, DecimalText>>) => Outcome<Value>,
): Outcome<Value> | null => {
  const { format } = useMoney()
  const entries = Object.entries<string>(inputs)
  if (entries.some(([, text]) => text.trim() === '')) return null
  const numbers = entries.map(([name, text]) => [name, parseNumber(text, format)] as const)
  return numbers.some(([, number]) => number === null)
    ? { ok: false, message: 'Enter numbers only' }
    : calculate(Object.fromEntries(numbers) as Record<Name, DecimalText>)
}

type ResultsProps<Value> = {
  readonly outcome: Outcome<Value> | null
  readonly children: (value: Value) => React.ReactNode
}

/** The results, or why they cannot be calculated. */
export const Results = <Value,>({ outcome, children }: ResultsProps<Value>) => {
  const styles = useStyles()
  if (outcome === null) return null
  return outcome.ok ? (
    <>
      <GroupHeading>Result</GroupHeading>
      {children(outcome.value)}
    </>
  ) : (
    <Label role="alert" style={styles.error}>
      {outcome.message}
    </Label>
  )
}

type ResultRowProps = {
  readonly label: string
  readonly value: string
  /** Amount for the "Add to tape" button, which is hidden without it. */
  readonly amount?: DecimalText
}

export const ResultRow = ({ label, value, amount }: ResultRowProps) => {
  const styles = useStyles()
  return (
    <Row role="group" aria-label={label}>
      <Label style={styles.label}>{label}</Label>
      <Label look="amount">{value}</Label>
      {amount === undefined ? null : (
        <Button
          label="Add to tape"
          name={`Add ${label.toLowerCase()} to tape`}
          onPress={() => {
            addToTape(lineFor(amount, label))
            router.navigate('/')
          }}
          style={styles.add}
        />
      )}
    </Row>
  )
}

const lineFor = (amount: DecimalText, note: string): Line => ({
  kind: 'amount',
  sign: amount.startsWith('-') ? 'subtract' : 'add',
  factors: [{ operator: 'multiply', value: amount.replace('-', ''), percent: false }],
  note,
})

type ScheduleProps = {
  readonly fileName: string
  readonly columns: readonly string[]
  /** A month or year, followed by its amounts. */
  readonly rows: readonly (readonly [number, ...DecimalText[]])[]
}

/** A table with a button that shares it as a CSV file. */
export const Schedule = ({ fileName, columns, rows }: ScheduleProps) => {
  const styles = useStyles()
  const { money } = useMoney()
  const cells = rows.map(([period, ...amounts]) => [String(period), ...amounts.map(money)])
  return (
    <>
      <View role="table" aria-label="Schedule" style={styles.table}>
        {[columns, ...cells].map((row, rowIndex) => (
          <View key={rowIndex} role="row" style={[styles.row, rowIndex === 0 && styles.header]}>
            {row.map((cell, index) => (
              <Label
                key={index}
                role={rowIndex === 0 ? 'columnheader' : 'cell'}
                look="small"
                numberOfLines={1}
                style={index === 0 ? styles.first : styles.cell}
              >
                {cell}
              </Label>
            ))}
          </View>
        ))}
      </View>
      <Button
        label="Share as CSV"
        onPress={() => void shareCsv(fileName, scheduleCsv(columns, rows))}
        style={styles.share}
      />
    </>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    error: { margin: INSET, padding: 12, backgroundColor: colors.alert, color: colors.paper },
    label: { flex: 1 },
    add: { minHeight: 38, marginRight: -8, paddingHorizontal: 12 },
    table: { backgroundColor: colors.paper, paddingVertical: 6 },
    header: { borderBottomWidth: 1, borderColor: colors.ink },
    row: { flexDirection: 'row', gap: 8, paddingHorizontal: INSET, paddingVertical: 5 },
    first: { width: 44 },
    cell: { flex: 1, textAlign: 'right' },
    share: { margin: INSET, alignSelf: 'flex-start' },
  }),
)
