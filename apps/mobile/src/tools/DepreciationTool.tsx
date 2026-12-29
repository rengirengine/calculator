import { depreciation, MACRS, type DepreciationMethod } from '@accountant-calculator/core'
import { useState } from 'react'
import { Choice } from '../ui/Choice'
import { Label } from '../ui/Label'
import { NumberField, Results, Schedule, useOutcome } from './ToolForm'
import { useToolStyles } from './styles'

const FULL_FIRST_YEAR = 'The first year counts as 12 months, whatever the purchase date.'

const DESCRIPTIONS: Readonly<Record<DepreciationMethod, string>> = {
  'straight-line': `The expense is the same every year. ${FULL_FIRST_YEAR}`,
  'declining-balance': `Uses twice the straight-line rate on the remaining book value, until straight line gives a higher expense. ${FULL_FIRST_YEAR}`,
  'sum-of-years': `The expense decreases by the same amount every year. ${FULL_FIRST_YEAR}`,
  macrs:
    'US tax depreciation from IRS Publication 946. The first and the last year count as 6 months each.',
}

export const DepreciationTool = () => {
  const styles = useToolStyles()
  const [method, setMethod] = useState<DepreciationMethod>('straight-line')
  const [cost, setCost] = useState('')
  const [salvage, setSalvage] = useState('0')
  const [years, setYears] = useState('5')
  const isMacrs = method === 'macrs'
  const outcome = useOutcome({ cost, salvage: isMacrs ? '0' : salvage, years }, (numbers) =>
    depreciation({ ...numbers, method }),
  )
  return (
    <>
      <Choice
        name="Method"
        layout="grid"
        value={method}
        onChange={(next) => {
          setMethod(next)
          if (next === 'macrs' && MACRS[years] === undefined) setYears('5')
        }}
        options={[
          { value: 'straight-line', label: 'Straight line' },
          { value: 'declining-balance', label: 'Double declining' },
          { value: 'sum-of-years', label: 'Sum of years’ digits' },
          { value: 'macrs', label: 'MACRS' },
        ]}
        style={styles.choice}
      />
      <Label style={styles.note}>{DESCRIPTIONS[method]}</Label>
      <NumberField label="Cost" value={cost} onChange={setCost} />
      {isMacrs ? (
        <>
          <Label style={styles.label}>Recovery period in years</Label>
          <Choice
            name="Recovery period in years"
            value={years}
            onChange={setYears}
            options={Object.keys(MACRS).map((value) => ({ value, label: value }))}
            style={styles.period}
          />
        </>
      ) : (
        <>
          <NumberField label="Salvage value" value={salvage} onChange={setSalvage} />
          <NumberField label="Useful life" unit="years" value={years} onChange={setYears} />
        </>
      )}
      <Results outcome={outcome}>
        {(rows) => (
          <Schedule
            fileName="Depreciation"
            columns={['Year', 'Expense', 'Accumulated', 'Book value']}
            rows={rows.map((row) => [row.year, row.expense, row.accumulated, row.bookValue])}
          />
        )}
      </Results>
    </>
  )
}
