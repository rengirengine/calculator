# Release guide

How to publish the web version, the App Store version and the Google Play version, in this order.

## What takes time

| Version     | Earliest release                                                                              |
| ----------- | --------------------------------------------------------------------------------------------- |
| Web         | The same day                                                                                  |
| App Store   | After Apple's review. A new developer account must be approved first, which can take days.    |
| Google Play | After about two weeks with a new personal account. It needs a closed test before the release. |

## 1. Create the accounts

Only you can do this step, because it requires your identity or your payment details.

| Account                                                          | Purpose                            |
| ---------------------------------------------------------------- | ---------------------------------- |
| [Apple Developer Program](https://developer.apple.com/programs/) | App Store, yearly fee              |
| [Google Play Console](https://play.google.com/console/signup)    | Google Play, one-time fee          |
| [Expo](https://expo.dev/signup)                                  | Builds and uploads the apps        |
| [Render](https://dashboard.render.com/register)                  | Runs the server and database, paid |
| Email provider with SMTP                                         | Sends the sign-in codes            |

## 2. Start the server

1. Push the code to GitHub.
2. In Render, select **New > Blueprint** and choose the repository and the branch. Render reads
   [render.yaml](render.yaml).
3. Enter the values in this table.
4. When the deployment is finished, open the address that ends in `onrender.com`.

| Variable         | Value                                                          |
| ---------------- | -------------------------------------------------------------- |
| `SMTP_URL`       | Email server, such as `smtps://user:password@smtp.example.com` |
| `MAIL_FROM`      | Sender, such as `Accountant Calculator <codes@example.com>`    |
| `PUBLISHER_NAME` | Your name or company, shown on the page Privacy                |
| `SUPPORT_EMAIL`  | Public support address                                         |
| `REVIEW_EMAIL`   | Email address of the demo account for the reviewers            |
| `REVIEW_CODE`    | Its fixed 6-digit code                                         |

In `SMTP_URL`, write `@` in the user name as `%40`.

**Check before you continue:**

- Sign in with your own email address, save a calculation and open it in a second browser.
- Sign in with the demo account.
- Read `/privacy` and check that it describes the data that the app stores.

## 3. Build the iPhone app

The app ID is `com.accountantcalculator.app` in [app.config.ts](apps/mobile/app.config.ts). **You can't
change it after the first upload.**

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init
```

`init` shows a project ID. Add it to `app.config.ts` as `extra: { eas: { projectId: '…' } }`. Then use
the address of your server in the next command.

```bash
npx eas-cli env:set production --name EXPO_PUBLIC_API_URL --value https://calculator.example.com --visibility plaintext
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --latest
```

`submit` creates the app in App Store Connect. App names are unique there. If "Accountant Calculator" is
taken, you have to choose another name.

## 4. Test on a real iPhone

The automated tests only cover the web version. Install the build with TestFlight and check:

- Key vibration
- Spacing around the camera and the home indicator
- All color themes, including the status bar and the keyboard
- Sharing a PDF and a CSV file
- Signing in with an emailed code
- Saving offline
- Reopening the app after closing it
- VoiceOver

## 5. Submit the App Store version

The listing is in [store.config.js](apps/mobile/store/store.config.js). Set these variables in the
terminal first: `EXPO_PUBLIC_API_URL`, `SUPPORT_EMAIL`, `REVIEW_EMAIL`, `REVIEW_CODE`, `REVIEW_FIRST_NAME`,
`REVIEW_LAST_NAME` and `REVIEW_PHONE`.

```bash
npx eas-cli metadata:lint --profile production
npx eas-cli metadata:push --profile production
```

Then open the app in [App Store Connect](https://appstoreconnect.apple.com):

1. Compare the screenshots with the app on your iPhone. They show the web version, and Apple requires
   screenshots of the app.
2. Answer the privacy questions with the table at the end of
   [google-play.md](apps/mobile/store/google-play.md).
3. Set the price and the countries.
4. Select whether you are a trader. Without an answer, the app does not appear in the App Store in the
   European Union.
5. Select the build and submit it for review.
6. After the approval, select **Release this version**.

This command renders the screenshots again.

```bash
npm run build:web && npm run screenshots --workspace apps/mobile
```

## 6. Publish on Google Play

```bash
cd apps/mobile
npx eas-cli build --platform android --profile production
```

1. Create the app in the Play Console and copy the listing from
   [google-play.md](apps/mobile/store/google-play.md).
2. Upload the first build by hand to the internal test track. Google accepts uploads from tools only for
   existing apps.
3. Repeat the checks of step 4 on an Android phone, with TalkBack instead of VoiceOver.
4. Personal accounts created after November 13, 2023 need a closed test with at least 12 testers for 14
   days in a row ([requirements](https://support.google.com/googleplay/android-developer/answer/14151465)).
   Apply for production access after that.

## 7. Publish updates

1. Change `version` in `app.config.ts`.
2. Push a tag such as `v1.0.1`.
3. In GitHub, open **Actions > Store release**, select **Run workflow** and choose the tag. The tests run
   before the builds.

The workflow needs the repository secret `EXPO_TOKEN` and the
[Google service account key](https://docs.expo.dev/submit/android/) in Expo. **Run workflow** appears only
after `store-release.yml` is on the default branch.

## Other hosts

The [Dockerfile](Dockerfile) runs on any container host with HTTPS and Postgres. Set these variables in
addition to the table in step 2.

| Variable                | Value                                                                      |
| ----------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`          | Postgres address                                                           |
| `CODE_SECRET`           | Random secret, for example from `openssl rand -hex 32`                     |
| `CLIENT_ADDRESS_HEADER` | Header in which the proxy sends the user's IP address. It limits sign-ins. |

The server creates its tables on startup. `/healthz` returns `ok` when the database is available. The
page Privacy says that database backups are kept for up to 7 days. Change it if your host keeps them
longer.
