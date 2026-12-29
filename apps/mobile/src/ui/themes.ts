export type Colors = {
  /** Text, lines and operator keys. */
  readonly ink: string
  /** Rows and function keys. */
  readonly paper: string
  /** Screens and digit keys. */
  readonly tint: string
  /** Display, titles and text on ink. */
  readonly accent: string
  /** Errors and deletion. */
  readonly alert: string
  /** Covers the screen behind an open panel. */
  readonly backdrop: string
}

type Theme = { readonly label: string; readonly isDark: boolean; readonly colors: Colors }

export const THEME_NAMES = ['sky', 'ledger', 'lilac', 'night', 'contrast'] as const
export type ThemeName = (typeof THEME_NAMES)[number]

/** test/themes.test.ts checks the contrast of all text colors. */
export const THEMES: Readonly<Record<ThemeName, Theme>> = {
  sky: {
    label: 'Sky',
    isDark: false,
    colors: {
      ink: '#0b1d5c',
      paper: '#ffffff',
      tint: '#88cfff',
      accent: '#eaff3d',
      alert: '#e5261a',
      backdrop: '#0b1d5c',
    },
  },
  ledger: {
    label: 'Ledger green',
    isDark: false,
    colors: {
      ink: '#063b23',
      paper: '#ffffff',
      tint: '#a6e3b0',
      accent: '#ffe14d',
      alert: '#a8101a',
      backdrop: '#063b23',
    },
  },
  lilac: {
    label: 'Lilac',
    isDark: false,
    colors: {
      ink: '#2a0f5e',
      paper: '#ffffff',
      tint: '#cdb8ff',
      accent: '#b8ff5c',
      alert: '#a8101a',
      backdrop: '#2a0f5e',
    },
  },
  night: {
    label: 'Night',
    isDark: true,
    colors: {
      ink: '#ffffff',
      paper: '#080d1f',
      tint: '#1b2a5e',
      accent: '#1f3fd6',
      alert: '#ff8a80',
      backdrop: '#000000',
    },
  },
  contrast: {
    label: 'High contrast',
    isDark: false,
    colors: {
      ink: '#000000',
      paper: '#ffffff',
      tint: '#e3e3e3',
      accent: '#ffe600',
      alert: '#b00000',
      backdrop: '#000000',
    },
  },
}
