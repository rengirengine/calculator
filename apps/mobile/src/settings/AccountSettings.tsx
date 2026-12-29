import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  cloudStore,
  deleteAccount,
  requestCode,
  signIn,
  signOut,
  type ActionResult,
} from '../state/cloud'
import { useStore } from '../state/store'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { Sheet } from '../ui/Sheet'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'

/** Runs one action at a time and stores its error message. */
const useAction = () => {
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (action: () => ActionResult, onSuccess: () => void = () => undefined) => {
    setIsRunning(true)
    setError(null)
    const message = await action()
    setIsRunning(false)
    setError(message)
    if (message === null) onSuccess()
  }
  return { isRunning, error, run }
}

export const AccountSettings = () => {
  const { account } = useStore(cloudStore)
  return account ? <SignedIn email={account.email} /> : <SignIn />
}

const SignIn = () => {
  const styles = useStyles()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [isCodeSent, setIsCodeSent] = useState(false)
  const { isRunning, error, run } = useAction()

  const send = () => {
    if (!isRunning)
      void run(
        () => requestCode(email),
        () => setIsCodeSent(true),
      )
  }
  const confirm = () => {
    if (!isRunning) void run(() => signIn(email, code))
  }

  return (
    <>
      <Label style={styles.text}>
        {isCodeSent
          ? `Enter the code sent to ${email.trim()}.`
          : 'Sign in to open your calculations on any device.'}
      </Label>
      <View style={styles.line} />
      {isCodeSent ? (
        <Field
          key="code"
          label="Code"
          value={code}
          onChangeText={setCode}
          onSubmitEditing={confirm}
          autoFocus
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
        />
      ) : (
        <Field
          key="email"
          label="Email"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={send}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
        />
      )}
      <ErrorMessage message={error} />
      <View style={styles.buttons}>
        {isCodeSent ? (
          <>
            <Button label="Change email" onPress={() => setIsCodeSent(false)} />
            <Button
              label="Sign in"
              look="primary"
              disabled={isRunning || code.trim().length !== 6}
              onPress={confirm}
            />
          </>
        ) : (
          <Button
            label="Send code"
            look="primary"
            disabled={isRunning || !email.includes('@')}
            onPress={send}
          />
        )}
      </View>
    </>
  )
}

const SignedIn = ({ email }: { readonly email: string }) => {
  const styles = useStyles()
  const [isDeleting, setIsDeleting] = useState(false)
  const { isRunning, error, run } = useAction()
  return (
    <>
      <Label style={styles.text}>Signed in as {email}</Label>
      <ErrorMessage message={error} />
      <View style={styles.buttons}>
        <Button label="Sign out" disabled={isRunning} onPress={() => void run(signOut)} />
        <Button label="Delete account" look="danger" onPress={() => setIsDeleting(true)} />
      </View>
      {isDeleting ? (
        <Sheet title="Delete account" onClose={() => setIsDeleting(false)}>
          <Label style={styles.text}>
            This deletes your email address and all your calculations from the cloud. You can’t undo
            it. Calculations on this device are kept.
          </Label>
          <ErrorMessage message={error} />
          <View style={styles.buttons}>
            <Button
              label="Delete account"
              look="danger"
              disabled={isRunning}
              onPress={() => void run(deleteAccount)}
            />
          </View>
        </Sheet>
      ) : null}
    </>
  )
}

const ErrorMessage = ({ message }: { readonly message: string | null }) => {
  const styles = useStyles()
  return message === null ? null : (
    <Label role="alert" style={styles.error}>
      {message}
    </Label>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    text: { padding: INSET, paddingBottom: 14 },
    line: { height: RULE, backgroundColor: colors.ink },
    error: {
      margin: INSET,
      marginBottom: 0,
      padding: 12,
      backgroundColor: colors.alert,
      color: colors.paper,
    },
    buttons: { padding: INSET, paddingTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  }),
)
