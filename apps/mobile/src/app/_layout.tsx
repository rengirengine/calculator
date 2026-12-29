import { useFonts } from 'expo-font'
import { SplashScreen } from 'expo-router'
import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { AppState, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { sync } from '../state/cloud'
import { Label } from '../ui/Label'
import { RULE } from '../ui/theme'
import { themed, useTheme } from '../ui/themed'

void SplashScreen.preventAutoHideAsync()

const TABS = [
  { name: 'index', href: '/', label: 'Calculator' },
  { name: 'saved', href: '/saved', label: 'Saved' },
  { name: 'tools', href: '/tools', label: 'Tools' },
  { name: 'settings', href: '/settings', label: 'Settings' },
] as const

export default function Layout() {
  const styles = useStyles()
  const { isDark, colors } = useTheme()
  const [isLoaded, fontError] = useFonts({
    'Aileron-Medium': require('../../assets/fonts/Aileron-Medium.ttf') as number,
    'Aileron-ExtraBold': require('../../assets/fonts/Aileron-ExtraBold.ttf') as number,
    'Aileron-BlackItalic': require('../../assets/fonts/Aileron-BlackItalic.ttf') as number,
    'AileronWide-ExtraBold': require('../../assets/fonts/AileronWide-ExtraBold.ttf') as number,
    'AileronWide-BlackItalic': require('../../assets/fonts/AileronWide-BlackItalic.ttf') as number,
    'AileronNumber-62': require('../../assets/fonts/AileronNumber-62.ttf') as number,
    'AileronNumber-75': require('../../assets/fonts/AileronNumber-75.ttf') as number,
    'AileronNumber-87': require('../../assets/fonts/AileronNumber-87.ttf') as number,
    'AileronNumber-100': require('../../assets/fonts/AileronNumber-100.ttf') as number,
    'AileronNumber-112': require('../../assets/fonts/AileronNumber-112.ttf') as number,
    'AileronNumber-125': require('../../assets/fonts/AileronNumber-125.ttf') as number,
  })
  const isReady = isLoaded || fontError !== null

  useEffect(() => {
    if (isReady) void SplashScreen.hideAsync()
  }, [isReady])

  // The system shows this color while the device rotates.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.paper)
  }, [colors])

  // Downloads changes at the start and when the user returns to the app.
  useEffect(() => {
    void sync()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync()
    })
    return () => subscription.remove()
  }, [])

  if (!isReady) return null
  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs style={styles.tabs}>
        <View style={styles.screen}>
          <TabSlot />
        </View>
        <TabList asChild>
          <TabBar>
            {TABS.map(({ name, href, label }) => (
              <TabTrigger key={name} name={name} href={href} asChild>
                <Tab label={label} />
              </TabTrigger>
            ))}
          </TabBar>
        </TabList>
      </Tabs>
    </SafeAreaProvider>
  )
}

const TabBar = ({ children }: React.ComponentProps<typeof View>) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <View role="tablist" style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {children}
    </View>
  )
}

const Tab = ({
  label,
  isFocused = false,
  ...props
}: Omit<TabTriggerSlotProps, 'ref'> & { readonly label: string }) => {
  const styles = useStyles()
  return (
    <Pressable
      {...props}
      role="tab"
      aria-label={label}
      aria-selected={isFocused}
      style={[styles.tab, isFocused ? styles.selected : null]}
    >
      <Label
        look="strong"
        numberOfLines={1}
        style={[styles.label, isFocused ? styles.selectedLabel : null]}
      >
        {label}
      </Label>
    </Pressable>
  )
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    tabs: { flex: 1, backgroundColor: colors.paper },
    screen: { flex: 1 },
    bar: {
      flexDirection: 'row',
      borderTopWidth: RULE,
      borderColor: colors.ink,
      backgroundColor: colors.paper,
    },
    tab: { flex: 1, height: 50, alignItems: 'center', justifyContent: 'center' },
    selected: { backgroundColor: colors.ink },
    label: { fontSize: 14 },
    selectedLabel: { color: colors.accent },
  }),
)
