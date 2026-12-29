import { editNumber, salesTax } from '@accountant-calculator/core'
import { useState } from 'react'
import { settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { Choice } from '../ui/Choice'
import { NumberField, ResultRow, Results, useMoney, useOutcome } from './ToolForm'
import { useToolStyles } from './styles'

export const TaxTool = () => {
  const styles = useToolStyles()
  const { taxRate } = useStore(settingsStore)
  const { format, money } = useMoney()
  const [amount, setAmount] = useState('')
  const [editedRate, setRate] = useState<string | null>(null)
  const rate = editedRate ?? editNumber(taxRate, format)
  const [basis, setBasis] = useState<'net' | 'gross'>('net')
  const outcome = useOutcome({ amount, rate }, (numbers) =>
    salesTax({ ...numbers, included: basis === 'gross' }),
  )
  return (
    <>
      <Choice
        name="Amount type"
        value={basis}
        onChange={setBasis}
        options={[
          { value: 'net', label: 'Before tax' },
          { value: 'gross', label: 'Tax included' },
        ]}
        style={styles.choice}
      />
      <NumberField label="Amount" value={amount} onChange={setAmount} />
      <NumberField label="Tax rate" unit="%" value={rate} onChange={setRate} />
      <Results outcome={outcome}>
        {({ net, tax, gross }) => (
          <>
            <ResultRow label="Net amount" value={money(net)} amount={net} />
            <ResultRow label="Tax" value={money(tax)} amount={tax} />
            <ResultRow label="Gross amount" value={money(gross)} amount={gross} />
          </>
        )}
      </Results>
    </>
  )
}
