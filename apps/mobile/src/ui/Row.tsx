import type { ReactNode } from 'react'
import { StyleSheet, View, type ViewProps } from 'react-native'
import { Label } from './Label'
import { INSET, RULE } from './theme'
import { themed } from './themed'

/** White row with a line below it. */
export const Row = ({ style, ...props }: ViewProps) => {
  const styles = useStyles()
  return <View {...props} style={[styles.row, style]} />
}

export const GroupHeading = ({ children }: { readonly children: ReactNode }) => {
  const styles = useStyles()
  return (
    <Label role="heading" aria-level={2} look="heading" style={styles.heading}>
      {children}
    </Label>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    row: {
      minHeight: 54,
      paddingHorizontal: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderBottomWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.paper,
    },
    heading: {
      paddingHorizontal: INSET,
      paddingTop: 26,
      paddingBottom: 10,
      borderBottomWidth: RULE,
      borderColor: colors.ink,
    },
  }),
)
