import {
  editNumber,
  MAX_NOTE,
  parseNumber,
  removeLine,
  replaceLine,
  SYMBOLS,
  type CalculatorState,
  type Factor,
  type Line,
  type NumberFormat,
  type Sign,
} from '@accountant-calculator/core'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { calculatorStore } from '../state/calculator'
import { Button } from '../ui/Button'
import { Choice } from '../ui/Choice'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { Sheet } from '../ui/Sheet'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'

type Props = {
  readonly index: number
  readonly line: Line
  readonly format: NumberFormat
  readonly onClose: () => void
}

const numbersOf = (line: Line): readonly string[] =>
  line.kind === 'tax' ? [line.rate] : line.factors.map((factor) => factor.value)

const edited = (line: Line, numbers: readonly string[], sign: Sign, note: string): Line => {
  if (line.kind === 'tax') return { ...line, rate: numbers[0] ?? line.rate, note }
  const factors = line.factors.map((factor, i) => ({
    ...factor,
    value: numbers[i] ?? factor.value,
  }))
  return line.kind === 'amount' ? { ...line, factors, sign, note } : { ...line, factors, note }
}

const labelOf = (line: Line, index: number, factor: Factor | undefined): string => {
  if (line.kind === 'tax') return 'Tax rate'
  if (line.kind === 'amount' && index === 0) return 'Number'
  return factor ? `${SYMBOLS[factor.operator]} number` : 'Number'
}

/** Form for one line of the tape. */
export const LineSheet = ({ index, line, format, onClose }: Props) => {
  const styles = useStyles()
  const initial = numbersOf(line).map((value) => editNumber(value, format))
  const [texts, setTexts] = useState(initial)
  const [note, setNote] = useState(line.note)
  const [sign, setSign] = useState<Sign>(line.kind === 'amount' ? line.sign : 'add')
  const [error, setError] = useState<string | null>(null)

  const apply = (change: (state: CalculatorState) => CalculatorState) => {
    calculatorStore.update(change)
    const { error: message } = calculatorStore.get()
    if (message === null) onClose()
    else {
      setError(message)
      calculatorStore.update((state) => ({ ...state, error: null }))
    }
  }

  const save = (): void => {
    const previous = numbersOf(line)
    const numbers = texts.map((text, i) =>
      // An unchanged number keeps all its digits.
      text === initial[i] ? (previous[i] ?? null) : parseNumber(text, format),
    )
    if (
      numbers.some((number) => number === null || (line.kind === 'tax' && number.startsWith('-')))
    )
      return setError('Enter a number in each field.')
    const next = edited(
      line,
      numbers.filter((number) => number !== null),
      sign,
      note.trim(),
    )
    apply((state) => replaceLine(state, index, next))
  }

  return (
    <Sheet title={`Line ${String(index + 1)}`} onClose={onClose}>
      <Field
        label="Note"
        value={note}
        onChangeText={setNote}
        onSubmitEditing={save}
        maxLength={MAX_NOTE}
        autoFocus={line.note === ''}
      />
      {line.kind === 'amount' ? (
        <Choice
          name="Sign"
          value={sign}
          onChange={setSign}
          options={[
            { value: 'add', label: '+ Add' },
            { value: 'subtract', label: '− Subtract' },
          ]}
          style={styles.choice}
        />
      ) : null}
      {texts.map((text, i) => {
        const factor = line.kind === 'tax' ? undefined : line.factors[i]
        return (
          <Field
            key={i}
            label={labelOf(line, i, factor)}
            value={text}
            onChangeText={(value) => setTexts(texts.map((old, j) => (j === i ? value : old)))}
            onSubmitEditing={save}
            keyboardType="numbers-and-punctuation"
            {...(factor?.percent || line.kind === 'tax' ? { unit: '%' } : {})}
          />
        )
      })}
      {error === null ? null : (
        <Label role="alert" style={styles.error}>
          {error}
        </Label>
      )}
      <View style={styles.buttons}>
        <Button
          label="Delete line"
          look="danger"
          onPress={() => apply((state) => removeLine(state, index))}
        />
        <Button label="Save line" look="primary" onPress={save} style={styles.save} />
      </View>
    </Sheet>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    choice: { borderBottomWidth: RULE, borderColor: colors.ink },
    error: { padding: INSET, paddingBottom: 0, color: colors.alert },
    buttons: { padding: INSET, flexDirection: 'row', gap: 12 },
    save: { flex: 1 },
  }),
)
