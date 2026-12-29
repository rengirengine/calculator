import { StyleSheet } from 'react-native'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'

export const useToolStyles = themed((colors) =>
  StyleSheet.create({
    choice: { borderBottomWidth: RULE, borderColor: colors.ink },
    note: { padding: INSET },
    label: { paddingHorizontal: INSET, paddingTop: 14, paddingBottom: 8 },
    period: { borderTopWidth: RULE, borderBottomWidth: RULE, borderColor: colors.ink },
  }),
)
