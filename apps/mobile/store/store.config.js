/**
 * App Store listing for `npx eas-cli metadata:push`. The review contact comes
 * from environment variables to keep it out of the repository.
 */

const server = process.env.EXPO_PUBLIC_API_URL ?? ''
const {
  REVIEW_FIRST_NAME,
  REVIEW_LAST_NAME,
  REVIEW_PHONE,
  REVIEW_EMAIL,
  REVIEW_CODE,
  SUPPORT_EMAIL,
} = process.env

const description = `A calculator with a tape. Every amount stays on the screen as its own line, with the total at the end.

CORRECT ANY LINE
Change a number on the tape and the total updates. You do not have to enter the rest again.

SAVE AND OPEN ANYWHERE
Save a calculation with a name and a client. Sign in to open it on your phone, your tablet and in the browser. The app works offline and uploads your changes later.

TOTALS THAT MATCH THE TAPE
Each amount is rounded before it is added. The total is always the sum of the amounts you see. Choose the decimal places and the rounding, including half even.

DESKTOP CALCULATOR KEYS
• TAX+ and TAX−, percent, memory and 00
• Add mode, which inserts the decimal point
• Keyboards with a number pad

ACCOUNTING TOOLS
• Sales tax and VAT, added or removed
• Margin and markup
• Installments with the full payment schedule
• Depreciation: straight line, declining balance, sum of the years’ digits and MACRS

NOTES AND EXPORT
Add a note to any line. Share the tape as a PDF, a CSV file for spreadsheets or text.

STANDARD CALCULATOR
Switch to a normal keypad with square root and powers.

COLOR THEMES
Choose one of five color themes, including a dark one and one with high contrast.

The calculator works without an account. The app has no ads and no tracking. You can delete your account and its data in Settings.`

const NONE = 'NONE'

const screenshots = (device) =>
  [1, 2, 3, 4, 5].map((number) => `./store/screenshots/${device}-${number}.png`)

module.exports = {
  configVersion: 0,
  apple: {
    categories: ['BUSINESS', 'FINANCE'],
    info: {
      'en-US': {
        title: 'Accountant Calculator',
        subtitle: 'Tape calculator with cloud',
        promoText: 'Correct any line on the tape and open your saved calculations on every device.',
        description,
        // 100 characters in total. Words from the title and subtitle are already
        // searchable.
        keywords: [
          'adding machine',
          'bookkeeping',
          'cpa',
          'tax',
          'vat',
          'margin',
          'markup',
          'installments',
          'depreciation',
          'macrs',
          '10 key',
          'paper',
        ],
        releaseNotes: 'First version.',
        supportUrl: `${server}/support`,
        privacyPolicyUrl: `${server}/privacy`,
        privacyChoicesUrl: `${server}/delete-account`,
        screenshots: {
          APP_IPHONE_67: screenshots('iphone'),
          APP_IPAD_PRO_3GEN_129: screenshots('ipad'),
        },
      },
    },
    advisory: {
      advertising: false,
      ageAssurance: false,
      ageRatingOverride: NONE,
      alcoholTobaccoOrDrugUseOrReferences: NONE,
      contests: NONE,
      gambling: false,
      gamblingSimulated: NONE,
      gunsOrOtherWeapons: NONE,
      healthOrWellnessTopics: false,
      horrorOrFearThemes: NONE,
      kidsAgeBand: null,
      koreaAgeRatingOverride: NONE,
      lootBox: false,
      matureOrSuggestiveThemes: NONE,
      medicalOrTreatmentInformation: NONE,
      messagingAndChat: false,
      parentalControls: false,
      profanityOrCrudeHumor: NONE,
      sexualContentGraphicAndNudity: NONE,
      sexualContentOrNudity: NONE,
      unrestrictedWebAccess: false,
      userGeneratedContent: false,
      violenceCartoonOrFantasy: NONE,
      violenceRealistic: NONE,
      violenceRealisticProlongedGraphicOrSadistic: NONE,
    },
    // After the approval, release the app by hand in App Store Connect.
    release: { automaticRelease: false },
    ...(REVIEW_FIRST_NAME && REVIEW_LAST_NAME && REVIEW_PHONE && SUPPORT_EMAIL
      ? {
          review: {
            firstName: REVIEW_FIRST_NAME,
            lastName: REVIEW_LAST_NAME,
            phone: REVIEW_PHONE,
            email: SUPPORT_EMAIL,
            demoUsername: REVIEW_EMAIL,
            demoPassword: REVIEW_CODE,
            demoRequired: true,
            notes:
              'Only the sync between devices needs an account. To sign in: 1. Open Settings. 2. Enter the demo email address and select "Send code". 3. Enter the code from the password field. This account always uses the same code and receives no emails. You can delete it under Settings.',
          },
        }
      : {}),
  },
}
