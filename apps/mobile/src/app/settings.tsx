import {
  decimalSeparator,
  editNumber,
  parseNumber,
  type NumberFormat,
  type Separators,
} from '@accountant-calculator/core'
import Constants from 'expo-constants'
import * as Linking from 'expo-linking'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { AccountSettings } from '../settings/AccountSettings'
import { changeSettings } from '../state/calculator'
import { API_URL } from '../state/cloud'
import { numberFormat, settingsStore } from '../state/settings'
import { useStore } from '../state/store'
import { Choice } from '../ui/Choice'
import { Field } from '../ui/Field'
import { Label } from '../ui/Label'
import { GroupHeading, Row } from '../ui/Row'
import { Screen } from '../ui/Screen'
import { INSET, RULE } from '../ui/theme'
import { themed } from '../ui/themed'
import { THEME_NAMES, THEMES } from '../ui/themes'

const SEPARATORS: readonly { readonly value: Separators; readonly label: string }[] = [
  { value: 'comma-point', label: '1,234,567.89' },
  { value: 'point-comma', label: '1.234.567,89' },
  { value: 'space-comma', label: '1 234 567,89' },
  { value: 'apostrophe-point', label: '1’234’567.89' },
  { value: 'indian', label: '12,34,567.89' },
]

export default function SettingsScreen() {
  const styles = useStyles()
  return (
    <Screen title="Settings">
      <GroupHeading>Account</GroupHeading>
      <AccountSettings />
      <GroupHeading>Color theme</GroupHeading>
      <ThemeSettings />
      <GroupHeading>Tape</GroupHeading>
      <TapeSettings />
      <GroupHeading>Number format</GroupHeading>
      <NumberSettings />
      <GroupHeading>About</GroupHeading>
      <LinkRow label="Privacy" path="/privacy" />
      <LinkRow label="Support" path="/support" />
      <Row>
        <Label style={styles.flex}>Version</Label>
        <Label look="strong">{Constants.expoConfig?.version ?? ''}</Label>
      </Row>
    </Screen>
  )
}

/** Each row has the colors of its own theme. */
const ThemeSettings = () => {
  const styles = useStyles()
  const { theme } = useStore(settingsStore)
  return (
    <View role="radiogroup" aria-label="Color theme">
      {THEME_NAMES.map((name) => {
        const { label, colors } = THEMES[name]
        const isSelected = name === theme
        const face = isSelected ? colors.accent : colors.paper
        return (
          <Pressable
            key={name}
            role="radio"
            aria-checked={isSelected}
            aria-label={label}
            onPress={() => changeSettings({ theme: name })}
          >
            <Row style={[styles.theme, { backgroundColor: face, borderColor: colors.ink }]}>
              <Label look="strong" style={[styles.flex, styles.themeName, { color: colors.ink }]}>
                {label}
              </Label>
              {isSelected ? <CheckMark color={colors.ink} /> : null}
              {[colors.tint, colors.accent, colors.ink].map((color) => (
                <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
              ))}
            </Row>
          </Pressable>
        )
      })}
    </View>
  )
}

const CheckMark = ({ color }: { readonly color: string }) => (
  <Svg width={24} height={24} viewBox="0 0 32 32" style={{ marginRight: 12 }}>
    <Path d="M5 17l8 8L27 8" fill="none" stroke={color} strokeWidth={4.5} />
  </Svg>
)

const TapeSettings = () => {
  const styles = useStyles()
  const settings = useStore(settingsStore)
  const { decimals, rounding, addMode } = settings
  const format = numberFormat(settings)
  return (
    <>
      <Label style={styles.label}>Decimal places</Label>
      <Choice
        name="Decimal places"
        value={decimals}
        onChange={(value) => changeSettings({ decimals: value })}
        options={[
          { value: 'floating', label: 'All' },
          { value: 0, label: '0' },
          { value: 2, label: '2' },
          { value: 3, label: '3' },
          { value: 4, label: '4' },
        ]}
        style={styles.choice}
      />
      <Label style={styles.label}>Rounding</Label>
      <Choice
        name="Rounding"
        value={rounding}
        onChange={(value) => changeSettings({ rounding: value })}
        options={[
          { value: 'half-up', label: 'Half up' },
          { value: 'half-even', label: 'Half even' },
          { value: 'down', label: 'Down' },
          { value: 'up', label: 'Up' },
        ]}
        style={styles.choice}
      />
      <Label style={styles.label}>
        Add mode: typing 1234 enters {`12${decimalSeparator(format)}34`}
      </Label>
      <Choice
        name="Add mode"
        value={addMode ? 'on' : 'off'}
        onChange={(value) => changeSettings({ addMode: value === 'on' })}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'on', label: 'On' },
        ]}
        style={styles.choice}
      />
      {/* The key updates the text after the format was changed. */}
      <TaxRateField key={format.separators} format={format} />
    </>
  )
}

const TaxRateField = ({ format }: { readonly format: NumberFormat }) => {
  const { taxRate } = useStore(settingsStore)
  const [rate, setRate] = useState(editNumber(taxRate, format))
  return (
    <Field
      label="Tax rate"
      unit="%"
      value={rate}
      keyboardType="decimal-pad"
      onChangeText={(text) => {
        setRate(text)
        const parsed = parseNumber(text, format)
        if (parsed !== null && !parsed.startsWith('-')) changeSettings({ taxRate: parsed })
      }}
    />
  )
}

const NumberSettings = () => {
  const styles = useStyles()
  const { separators, parentheses } = useStore(settingsStore)
  return (
    <>
      {SEPARATORS.map(({ value, label }) => (
        <Pressable
          key={value}
          role="radio"
          aria-checked={value === separators}
          aria-label={label}
          onPress={() => changeSettings({ separators: value })}
        >
          <Row style={value === separators ? styles.selected : null}>
            <Label look="amount" style={value === separators ? styles.selectedLabel : null}>
              {label}
            </Label>
          </Row>
        </Pressable>
      ))}
      <Label style={styles.label}>Negative amounts</Label>
      <Choice
        name="Negative amounts"
        value={parentheses ? 'parentheses' : 'minus'}
        onChange={(value) => changeSettings({ parentheses: value === 'parentheses' })}
        options={[
          { value: 'minus', label: '−12.50' },
          { value: 'parentheses', label: '(12.50)' },
        ]}
        style={styles.choice}
      />
    </>
  )
}

const LinkRow = ({ label, path }: { readonly label: string; readonly path: string }) => (
  <Pressable role="link" onPress={() => void Linking.openURL(`${API_URL}${path}`)}>
    <Row>
      <Label look="strong">{label}</Label>
    </Row>
  </Pressable>
)

const useStyles = themed((colors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    theme: { gap: 0, paddingRight: 0 },
    themeName: { paddingRight: 12 },
    swatch: { width: 48, alignSelf: 'stretch' },
    label: { paddingHorizontal: INSET, paddingTop: 14, paddingBottom: 8 },
    choice: { borderTopWidth: RULE, borderBottomWidth: RULE, borderColor: colors.ink },
    selected: { backgroundColor: colors.ink },
    selectedLabel: { color: colors.accent },
  }),
)
