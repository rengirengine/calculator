import { MAX_NAME } from '@accountant-calculator/core'
import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { calculatorStore } from '../state/calculator'
import { cloudStore, sync } from '../state/cloud'
import { deleteCalculation, saveCalculation } from '../state/library'
import { useStore } from '../state/store'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { Sheet } from '../ui/Sheet'
import { INSET } from '../ui/theme'

/** Form for the name and the client. */
export const SaveSheet = ({ onClose }: { readonly onClose: () => void }) => {
  const { document } = useStore(calculatorStore)
  const { account } = useStore(cloudStore)
  const [name, setName] = useState(document?.name ?? '')
  const [client, setClient] = useState(document?.client ?? '')
  const [isDeleting, setIsDeleting] = useState(false)
  const isValid = name.trim() !== ''

  const save = () => {
    if (!isValid) return
    saveCalculation(name.trim(), client.trim())
    void sync()
    onClose()
  }

  const remove = () => {
    if (!document) return
    deleteCalculation(document.id)
    void sync()
    onClose()
  }

  return (
    <Sheet title={document ? 'Saved calculation' : 'Save calculation'} onClose={onClose}>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        onSubmitEditing={save}
        maxLength={MAX_NAME}
        autoFocus={document === null}
      />
      <Field
        label="Client"
        placeholder="Optional"
        value={client}
        onChangeText={setClient}
        onSubmitEditing={save}
        maxLength={MAX_NAME}
      />
      {account ? null : (
        <View style={styles.message}>
          <Label>Until you sign in, calculations are saved only on this device.</Label>
          <Button
            label="Sign in"
            onPress={() => {
              onClose()
              router.navigate('/settings')
            }}
            style={styles.signIn}
          />
        </View>
      )}
      <View style={styles.buttons}>
        {document === null ? null : (
          <Button
            label={isDeleting ? 'Confirm deletion' : 'Delete'}
            look="danger"
            onPress={isDeleting ? remove : () => setIsDeleting(true)}
          />
        )}
        <Button
          label="Save"
          look="primary"
          disabled={!isValid}
          onPress={save}
          style={styles.save}
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  message: { padding: INSET, paddingBottom: 0, gap: 12 },
  signIn: { alignSelf: 'flex-start' },
  buttons: { padding: INSET, flexDirection: 'row', gap: 12 },
  save: { flex: 1 },
})
