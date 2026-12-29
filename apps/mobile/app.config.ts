import type { ExpoConfig } from 'expo/config'

// Without this variable, the app cannot find the API.
if (process.env['EAS_BUILD'] === 'true' && !process.env['EXPO_PUBLIC_API_URL'])
  throw new Error('Set EXPO_PUBLIC_API_URL to the address of the API')

const config: ExpoConfig = {
  name: 'Accountant Calculator',
  slug: 'accountant-calculator',
  scheme: 'accountantcalculator',
  version: '1.0.0',
  orientation: 'default',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  backgroundColor: '#ffffff',
  ios: {
    // Permanent after the first release.
    bundleIdentifier: 'com.accountantcalculator.app',
    supportsTablet: true,
    infoPlist: {
      // The app only uses HTTPS. Apple then skips its encryption questions for each build.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    // Permanent after the first release.
    package: 'com.accountantcalculator.app',
    adaptiveIcon: {
      backgroundColor: '#eaff3d',
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
    },
    // Requested by libraries, but not used.
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  web: { output: 'single', favicon: './assets/favicon.png', bundler: 'metro' },
  plugins: [
    // Loads all screens at the start. Otherwise, each one is blank for a moment on the
    // first visit.
    ['expo-router', { asyncRoutes: false }],
    'expo-localization',
    'expo-sqlite',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-sharing',
    [
      'expo-splash-screen',
      { backgroundColor: '#eaff3d', image: './assets/splash-icon.png', imageWidth: 180 },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
}

export default config
