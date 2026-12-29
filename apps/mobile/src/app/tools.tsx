import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { DepreciationTool } from '../tools/DepreciationTool'
import { InstallmentTool } from '../tools/InstallmentTool'
import { MarginTool } from '../tools/MarginTool'
import { TaxTool } from '../tools/TaxTool'
import { Choice } from '../ui/Choice'
import { Screen } from '../ui/Screen'
import { RULE } from '../ui/theme'
import { themed } from '../ui/themed'

const TOOLS = {
  tax: TaxTool,
  margin: MarginTool,
  installments: InstallmentTool,
  depreciation: DepreciationTool,
}

export default function ToolsScreen() {
  const styles = useStyles()
  const [tool, setTool] = useState<keyof typeof TOOLS>('tax')
  const { separators } = useStore(settingsStore)
  const Tool = TOOLS[tool]
  return (
    <Screen
      title="Tools"
      header={
        <Choice
          name="Tool"
          value={tool}
          onChange={setTool}
          options={[
            { value: 'tax', label: 'Tax' },
            { value: 'margin', label: 'Margin' },
            { value: 'installments', label: 'Installments' },
            { value: 'depreciation', label: 'Depreciation' },
          ]}
          layout="fit"
          style={styles.choice}
        />
      }
    >
      {/* The key clears the inputs, because another format can read them as other numbers. */}
      <Tool key={separators} />
    </Screen>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    choice: { borderTopWidth: RULE, borderColor: colors.ink },
  }),
)
