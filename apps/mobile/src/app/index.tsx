import { useIsFocused } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { clearsEntry, hasUnsavedChanges, isBlank } from '@accountant-calculator/core'
import { Display } from '../calculator/Display'
import { tapFeedback } from '../calculator/haptics'
import { KEYPADS, type Action } from '../calculator/keycaps'
import { AccountantKeypad, FUNCTION_ROW, StandardKeypad } from '../calculator/Keypad'
import { LineSheet } from '../calculator/LineSheet'
import { SaveSheet } from '../calculator/SaveSheet'
import { ShareSheet } from '../calculator/ShareSheet'
import { TapeList } from '../calculator/TapeList'
import { useKeyboard } from '../calculator/useKeyboard'
import { calculatorStore, changeSettings, pressKey } from '../state/calculator'
import { calculatorSettings, numberFormat, settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { Choice } from '../ui/Choice'
import { Label } from '../ui/Label'
import { INSET, RULE, TWO_COLUMNS } from '../ui/theme'
import { themed } from '../ui/themed'

type OpenSheet =
  { readonly kind: 'save' | 'share' } | { readonly kind: 'line'; readonly index: number }

const TAB_BAR = 52
const HEADER = 48
/** Height of the display above the keypad. */
const DISPLAY = 112
/** Phones in landscape are lower than this. */
const SHORT_WINDOW = 480

/** Returns the height of a digit row. On phones, the keypad covers about half of the window. */
const rowHeightFor = (available: number, isStandard: boolean, isWide: boolean): number => {
  const rows = isStandard ? 6 : 4 + 2 * FUNCTION_ROW
  const share = isWide ? 0.72 : isStandard ? 0.66 : 0.55
  return Math.floor(Math.max(38, Math.min((available * share) / rows, isWide ? 104 : 84)))
}

export default function CalculatorScreen() {
  const styles = useStyles()
  const state = useStore(calculatorStore)
  const settings = useStore(settingsStore)
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const [sheet, setSheet] = useState<OpenSheet | null>(null)
  const closeSheet = () => setSheet(null)

  const { tape, draft, document, finished } = state
  const isStandard = settings.mode === 'standard'
  const isWide = window.width >= TWO_COLUMNS
  const format = numberFormat(settings)
  const lastLine = tape.lines.length - 1

  const handlePress = (action: Action): void => {
    tapFeedback()
    if (action.kind !== 'note') return pressKey(action)
    // Adds the unfinished line first.
    if (!isBlank(draft)) {
      pressKey({ kind: 'equals' })
      if (calculatorStore.get().error !== null) return
    }
    const { length } = calculatorStore.get().tape.lines
    if (length > 0) setSheet({ kind: 'line', index: length - 1 })
  }

  const held = useKeyboard(KEYPADS[settings.mode], isFocused && sheet === null, handlePress)

  const available =
    window.height -
    insets.top -
    insets.bottom -
    TAB_BAR -
    (isWide || isStandard ? HEADER : 2 * HEADER)
  const keypadProps = {
    rowHeight: rowHeightFor(available, isStandard, isWide),
    clearLabel: clearsEntry(state) ? 'C' : 'AC',
    held,
    onPress: handlePress,
  }

  const calculator = (
    <View style={isWide || isStandard ? styles.calculatorTall : styles.calculator}>
      <View style={isWide || isStandard ? styles.displayTall : styles.display}>
        <Display
          state={state}
          settings={settings}
          addMode={calculatorSettings(settings).addMode}
          maxSize={isWide ? 132 : isStandard ? 112 : 56}
          isShort={window.height < SHORT_WINDOW}
        />
      </View>
      {isStandard ? <StandardKeypad {...keypadProps} /> : <AccountantKeypad {...keypadProps} />}
    </View>
  )

  const showsTape = isWide || !isStandard
  const line = sheet?.kind === 'line' ? tape.lines[sheet.index] : undefined

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Choice
        name="Mode"
        value={settings.mode}
        onChange={(mode) => changeSettings({ mode })}
        options={[
          { value: 'accountant', label: 'Accountant' },
          { value: 'standard', label: 'Standard' },
        ]}
        style={styles.modes}
      />
      <View style={isWide ? styles.columns : styles.stack}>
        {showsTape ? (
          <View style={isWide ? styles.tapeColumn : styles.tape}>
            <View style={styles.header}>
              <Label
                role="heading"
                aria-level={1}
                look="heading"
                numberOfLines={1}
                style={styles.name}
              >
                {document?.name ?? 'New tape'}
              </Label>
              <HeaderButton
                label={document && !hasUnsavedChanges(state) ? 'Edit' : 'Save'}
                disabled={lastLine < 0}
                onPress={() => setSheet({ kind: 'save' })}
              />
              <HeaderButton
                label="Share"
                disabled={lastLine < 0}
                onPress={() => setSheet({ kind: 'share' })}
              />
            </View>
            <TapeList
              tape={tape}
              format={format}
              isFinished={finished}
              onSelect={(index) => setSheet({ kind: 'line', index })}
            />
          </View>
        ) : null}
        {calculator}
      </View>
      {sheet?.kind === 'save' ? <SaveSheet onClose={closeSheet} /> : null}
      {sheet?.kind === 'share' ? (
        <ShareSheet state={state} format={format} onClose={closeSheet} />
      ) : null}
      {sheet?.kind === 'line' && line ? (
        <LineSheet index={sheet.index} line={line} format={format} onClose={closeSheet} />
      ) : null}
    </View>
  )
}

type HeaderButtonProps = {
  readonly label: string
  readonly disabled: boolean
  readonly onPress: () => void
}

const HeaderButton = ({ label, disabled, onPress }: HeaderButtonProps) => {
  const styles = useStyles()
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={styles.headerButton}
    >
      <Label look="strong" style={disabled ? styles.disabled : null}>
        {label}
      </Label>
    </Pressable>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    // The router containers grow with their content. The absolute position makes a long
    // tape scroll instead of pushing the keypad down.
    screen: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
    modes: { borderBottomWidth: RULE, borderColor: colors.ink },
    stack: { flex: 1 },
    columns: { flex: 1, flexDirection: 'row' },
    tape: { flex: 1, minHeight: 0 },
    tapeColumn: { flex: 2, minWidth: 0, borderRightWidth: RULE, borderColor: colors.ink },
    calculator: { borderTopWidth: RULE, borderColor: colors.ink },
    calculatorTall: { flex: 3, minWidth: 0 },
    display: { height: DISPLAY, borderBottomWidth: RULE, borderColor: colors.ink },
    displayTall: { flex: 1, borderBottomWidth: RULE, borderColor: colors.ink },
    header: {
      height: HEADER,
      paddingLeft: INSET,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.paper,
    },
    name: { flex: 1 },
    headerButton: {
      alignSelf: 'stretch',
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderLeftWidth: RULE,
      borderColor: colors.ink,
    },
    disabled: { opacity: 0.4 },
  }),
)
