import {
  calculate,
  formatAmount,
  lineDetail,
  type NumberFormat,
  type Row,
  type Tape,
} from '@accountant-calculator/core'
import { useRef } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { Label } from '../ui/Label'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'

type Props = {
  readonly tape: Tape
  readonly format: NumberFormat
  /** If true, the total follows the last line. */
  readonly isFinished: boolean
  readonly onSelect: (index: number) => void
}

/** The lines of the tape, newest at the bottom. */
export const TapeList = ({ tape, format, isFinished, onSelect }: Props) => {
  const styles = useStyles()
  const list = useRef<FlatList<Row>>(null)
  const result = calculate(tape)
  const rows = result.ok ? result.rows : []
  const amount = (value: string) => formatAmount(value, tape.decimals, format)
  return (
    <FlatList
      ref={list}
      aria-label="Tape"
      data={rows}
      keyExtractor={(_, index) => String(index)}
      style={styles.list}
      contentContainerStyle={rows.length === 0 ? styles.empty : styles.content}
      initialNumToRender={30}
      onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
      onLayout={() => list.current?.scrollToEnd({ animated: false })}
      renderItem={({ item, index }) => (
        <TapeRow
          index={index}
          row={item}
          format={format}
          amount={amount(item.amount)}
          onSelect={onSelect}
        />
      )}
      ListEmptyComponent={
        <Label style={styles.hint}>
          Amounts you add appear here. Select one to correct it or add a note.
        </Label>
      }
      ListFooterComponent={
        result.ok && isFinished && rows.length > 0 ? (
          <View style={styles.total} aria-label={`Total ${amount(result.total)}`}>
            <Label look="strong">Total</Label>
            <View>
              <Label look="amount">{amount(result.total)}</Label>
              <View style={styles.underline} />
              <View style={styles.underline} />
            </View>
          </View>
        ) : undefined
      }
    />
  )
}

type TapeRowProps = {
  readonly index: number
  readonly row: Row
  readonly format: NumberFormat
  readonly amount: string
  readonly onSelect: (index: number) => void
}

const TapeRow = ({ index, row, format, amount, onSelect }: TapeRowProps) => {
  const styles = useStyles()
  const { line } = row
  const detail = lineDetail(line, format)
  return (
    <Pressable
      role="button"
      aria-label={[`Line ${String(index + 1)}`, line.note, detail, amount]
        .filter(Boolean)
        .join(', ')}
      onPress={() => onSelect(index)}
      style={styles.row}
    >
      <View style={styles.description}>
        {line.note ? (
          <Label look="strong" numberOfLines={1} style={styles.note}>
            {line.note}
          </Label>
        ) : null}
        {detail ? (
          <Label numberOfLines={1} style={styles.detail}>
            {detail}
          </Label>
        ) : null}
      </View>
      <Label look="amount" numberOfLines={1}>
        {amount}
      </Label>
    </Pressable>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    list: { flex: 1, backgroundColor: colors.paper },
    content: { flexGrow: 1, justifyContent: 'flex-end' },
    empty: { flexGrow: 1, justifyContent: 'center' },
    hint: { maxWidth: 420, paddingHorizontal: INSET, paddingVertical: 12 },
    row: {
      minHeight: 40,
      paddingHorizontal: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderTopWidth: 1,
      borderColor: colors.tint,
    },
    description: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    note: { flexShrink: 1 },
    detail: { flexShrink: 1, fontSize: 15 },
    total: {
      minHeight: 48,
      paddingHorizontal: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: RULE,
      borderColor: colors.ink,
    },
    // Accounting marks a final total with a double line.
    underline: { height: RULE, marginBottom: RULE, backgroundColor: colors.ink },
  }),
)
