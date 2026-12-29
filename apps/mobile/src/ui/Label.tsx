import { StyleSheet, Text, type TextProps } from 'react-native'
import { fonts, MAX_FONT_SCALE } from './theme'
import { themed } from './themed'

type Props = TextProps & { readonly look?: keyof ReturnType<typeof useLooks> }

/** Text in one of the styles of the app. */
export const Label = ({ look = 'body', style, ...props }: Props) => {
  const looks = useLooks()
  return <Text maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} style={[looks[look], style]} />
}

const useLooks = themed((colors) =>
  StyleSheet.create({
    title: {
      color: colors.ink,
      fontFamily: fonts.wideBlackItalic,
      fontSize: 34,
      lineHeight: 40,
    },
    heading: {
      color: colors.ink,
      fontFamily: fonts.wideBlackItalic,
      fontSize: 20,
      lineHeight: 26,
    },
    body: { color: colors.ink, fontFamily: fonts.medium, fontSize: 16, lineHeight: 23 },
    small: { color: colors.ink, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
    strong: { color: colors.ink, fontFamily: fonts.extraBold, fontSize: 16, lineHeight: 23 },
    amount: { color: colors.ink, fontFamily: fonts.blackItalic, fontSize: 19, lineHeight: 25 },
  }),
)
