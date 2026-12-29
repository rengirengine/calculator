import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Label } from './Label'
import { INSET, RULE } from './theme'
import { themed } from './themed'

type Props = {
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
}

/** Panel above the screen. A tap outside closes it. */
export const Sheet = ({ title, onClose, children }: Props) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <Modal
      transparent
      visible
      animationType="none"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.screen}
      >
        <Pressable aria-hidden tabIndex={-1} style={styles.backdrop} onPress={onClose} />
        <View role="dialog" aria-label={title} style={styles.sheet}>
          <View style={styles.header}>
            <Label role="heading" look="heading" numberOfLines={1} style={styles.title}>
              {title}
            </Label>
            <Pressable role="button" onPress={onClose} style={styles.close}>
              <Label look="strong">Close</Label>
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop, opacity: 0.6 },
    sheet: {
      width: '100%',
      maxWidth: 560,
      maxHeight: '88%',
      backgroundColor: colors.paper,
      borderTopWidth: RULE,
      borderColor: colors.ink,
    },
    header: {
      minHeight: 58,
      paddingLeft: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.accent,
    },
    title: { flex: 1 },
    close: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: INSET },
  }),
)
