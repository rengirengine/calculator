import { formatTotal, listLibrary } from '@accountant-calculator/core'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { calculatorStore, openRecent } from '../state/calculator'
import { cloudStore, sync, type Cloud } from '../state/cloud'
import { libraryStore, openCalculation } from '../state/library'
import { numberFormat, settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { Button } from '../ui/Button'
import { Choice } from '../ui/Choice'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { Row } from '../ui/Row'
import { Screen } from '../ui/Screen'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'

const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

const formatTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

const statusOf = ({ isSyncing, error, account }: Cloud): string => {
  if (error !== null) return error
  if (isSyncing) return 'Syncing'
  return account?.syncedAt ? `Synced at ${formatTime(account.syncedAt)}` : 'Not synced yet'
}

export default function SavedScreen() {
  const styles = useStyles()
  const [list, setList] = useState<'saved' | 'recent'>('saved')
  useFocusEffect(
    useCallback(() => {
      void sync()
    }, []),
  )
  return (
    <Screen
      title="Saved"
      header={
        <Choice
          name="List"
          value={list}
          onChange={setList}
          options={[
            { value: 'saved', label: 'Saved' },
            { value: 'recent', label: 'Not saved' },
          ]}
          style={styles.choice}
        />
      }
    >
      {list === 'saved' ? <SavedList /> : <RecentList />}
    </Screen>
  )
}

const SavedList = () => {
  const styles = useStyles()
  const library = useStore(libraryStore)
  const cloud = useStore(cloudStore)
  const format = numberFormat(useStore(settingsStore))
  const [search, setSearch] = useState('')
  const calculations = listLibrary(library, search)
  const isEmpty = listLibrary(library).length === 0
  return (
    <>
      {cloud.account ? (
        <Row>
          <Label role="status" style={[styles.flex, cloud.error !== null && styles.failed]}>
            {statusOf(cloud)}
          </Label>
          <Pressable role="button" onPress={() => void sync()} style={styles.sync}>
            <Label look="strong">Sync</Label>
          </Pressable>
        </Row>
      ) : (
        <View style={styles.message}>
          <Label>{cloud.error ?? 'Sign in to open your calculations on any device.'}</Label>
          <Button label="Sign in" look="primary" onPress={() => router.navigate('/settings')} />
        </View>
      )}
      {isEmpty ? (
        <Label style={styles.empty}>Calculations you save appear here.</Label>
      ) : (
        <Field
          label="Search"
          placeholder="Name or client"
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />
      )}
      {!isEmpty && calculations.length === 0 ? (
        <Label style={styles.empty}>No results for “{search.trim()}”.</Label>
      ) : null}
      {calculations.map(({ id, name, client, updatedAt, tape }) => (
        <CalculationRow
          key={id}
          name={name}
          detail={[client, formatDate(updatedAt)].filter(Boolean).join(', ')}
          total={formatTotal(tape, format)}
          onPress={() => {
            openCalculation(id)
            router.navigate('/')
          }}
        />
      ))}
    </>
  )
}

const RecentList = () => {
  const styles = useStyles()
  const { recent } = useStore(calculatorStore)
  const format = numberFormat(useStore(settingsStore))
  return (
    <>
      <Label style={styles.empty}>
        {recent.length === 0
          ? 'Tapes you clear without saving appear here.'
          : 'The last 50 tapes you cleared without saving, stored only on this device.'}
      </Label>
      {recent.length === 0 ? null : <View style={styles.line} />}
      {recent.map(({ name, tape }, index) => (
        <CalculationRow
          key={index}
          name={name || tape.lines.find((line) => line.note !== '')?.note || 'Tape'}
          detail={tape.lines.length === 1 ? '1 line' : `${String(tape.lines.length)} lines`}
          total={formatTotal(tape, format)}
          onPress={() => {
            openRecent(index)
            router.navigate('/')
          }}
        />
      ))}
    </>
  )
}

type CalculationRowProps = {
  readonly name: string
  readonly detail: string
  readonly total: string
  readonly onPress: () => void
}

const CalculationRow = ({ name, detail, total, onPress }: CalculationRowProps) => {
  const styles = useStyles()
  return (
    <Pressable role="button" aria-label={`Open ${name}, ${detail}, ${total}`} onPress={onPress}>
      <Row style={styles.calculation}>
        <View style={styles.flex}>
          <Label look="strong" numberOfLines={1}>
            {name}
          </Label>
          <Label look="small" numberOfLines={1}>
            {detail}
          </Label>
        </View>
        <Label look="amount">{total}</Label>
      </Row>
    </Pressable>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    choice: { borderTopWidth: RULE, borderColor: colors.ink },
    flex: { flex: 1 },
    failed: { color: colors.alert },
    sync: { alignSelf: 'stretch', justifyContent: 'center' },
    message: { padding: INSET, gap: 14, alignItems: 'flex-start' },
    empty: { padding: INSET },
    line: { height: RULE, backgroundColor: colors.ink },
    calculation: { minHeight: 64 },
  }),
)
