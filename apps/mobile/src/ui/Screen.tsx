import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Label } from './Label'
import { INSET, READING_WIDTH, RULE } from './theme'
import { themed } from './themed'

type Props = {
  readonly title: string
  /** Stays in place while the screen scrolls. */
  readonly header?: ReactNode
  readonly children: ReactNode
}

/** Screen with a title and scrolling content. */
export const Screen = ({ title, header, children }: Props) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.column}>
          <Label role="heading" aria-level={1} look="title" style={styles.title}>
            {title}
          </Label>
          {header}
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.column}>{children}</View>
      </ScrollView>
    </View>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { ...StyleSheet.absoluteFill, backgroundColor: colors.tint },
    header: {
      alignItems: 'center',
      borderBottomWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.accent,
    },
    title: { paddingHorizontal: INSET, paddingTop: 18, paddingBottom: 14 },
    column: { width: '100%', maxWidth: READING_WIDTH },
    content: { alignItems: 'center', paddingBottom: 32 },
  }),
)
