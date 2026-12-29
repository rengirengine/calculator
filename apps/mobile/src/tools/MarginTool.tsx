import {
  formatNumber,
  margin,
  type DecimalText,
  type MarginBasis,
} from '@accountant-calculator/core'
import { useState } from 'react'
import { Choice } from '../ui/Choice'
import { NumberField, ResultRow, Results, useMoney, useOutcome } from './ToolForm'
import { useToolStyles } from './styles'

const LABELS: Readonly<Record<MarginBasis, string>> = {
  price: 'Price',
  margin: 'Margin',
  markup: 'Markup',
}

export const MarginTool = () => {
  const styles = useToolStyles()
  const { format, money } = useMoney()
  const [cost, setCost] = useState('')
  const [value, setValue] = useState('')
  const [basis, setBasis] = useState<MarginBasis>('margin')
  const outcome = useOutcome({ cost, value }, (numbers) => margin({ ...numbers, basis }))
  const percent = (share: DecimalText | null) =>
    share === null ? 'Undefined' : `${formatNumber(share, format)}%`
  return (
    <>
      <Choice
        name="Known value"
        value={basis}
        onChange={setBasis}
        options={[
          { value: 'margin', label: LABELS.margin },
          { value: 'markup', label: LABELS.markup },
          { value: 'price', label: LABELS.price },
        ]}
        style={styles.choice}
      />
      <NumberField label="Cost" value={cost} onChange={setCost} />
      <NumberField
        label={LABELS[basis]}
        value={value}
        onChange={setValue}
        {...(basis === 'price' ? {} : { unit: '%' })}
      />
      <Results outcome={outcome}>
        {(result) => (
          <>
            <ResultRow label="Selling price" value={money(result.price)} amount={result.price} />
            <ResultRow label="Profit" value={money(result.profit)} amount={result.profit} />
            <ResultRow label="Margin (% of price)" value={percent(result.margin)} />
            <ResultRow label="Markup (% of cost)" value={percent(result.markup)} />
          </>
        )}
      </Results>
    </>
  )
}
