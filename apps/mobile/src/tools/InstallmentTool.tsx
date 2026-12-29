import { installments } from '@accountant-calculator/core'
import { useState } from 'react'
import { Label } from '../ui/Label'
import { GroupHeading } from '../ui/Row'
import { NumberField, ResultRow, Results, Schedule, useMoney, useOutcome } from './ToolForm'
import { useToolStyles } from './styles'

export const InstallmentTool = () => {
  const styles = useToolStyles()
  const { money } = useMoney()
  const [amount, setAmount] = useState('')
  const [months, setMonths] = useState('')
  const outcome = useOutcome({ amount, months }, installments)
  return (
    <>
      <NumberField label="Amount" value={amount} onChange={setAmount} />
      <NumberField label="Number of payments" value={months} onChange={setMonths} />
      <Results outcome={outcome}>
        {(rows) => {
          const first = rows[0]?.payment ?? '0'
          const last = rows.at(-1)?.payment ?? '0'
          const higher = rows.filter(({ payment }) => payment !== last).length
          return (
            <>
              <ResultRow label="Monthly payment" value={money(first)} amount={first} />
              {higher === 0 ? null : (
                <Label style={styles.note}>
                  {`${String(higher)} × ${money(first)}, then ${String(rows.length - higher)} × ${money(last)}`}
                </Label>
              )}
              <GroupHeading>Payments</GroupHeading>
              <Schedule
                fileName="Installments"
                columns={['Month', 'Payment', 'Remaining']}
                rows={rows.map((row) => [row.month, row.payment, row.remaining])}
              />
            </>
          )
        }}
      </Results>
    </>
  )
}
