# Google Play listing

Copy these answers into the Play Console.

## Store listing

| Field              | Value                                                                     |
| ------------------ | ------------------------------------------------------------------------- |
| App name           | Accountant Calculator                                                     |
| Short description  | Tape calculator for accountants. Open saved calculations on every device. |
| Full description   | `description` in [store.config.js](store.config.js)                       |
| App icon           | [google-play-icon.png](google-play-icon.png)                              |
| Feature graphic    | [google-play-feature.png](google-play-feature.png)                        |
| Phone screenshots  | `screenshots/android-1.png` to `android-5.png`                            |
| Tablet screenshots | `screenshots/ipad-1.png` to `ipad-5.png`                                  |
| Category           | Business                                                                  |

## App content

| Question           | Answer                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------- |
| Privacy page       | `/privacy` on your server                                                               |
| Account deletion   | `/delete-account` on your server                                                        |
| App access         | Some features need an account. Enter `REVIEW_EMAIL`, `REVIEW_CODE` and the steps below. |
| Ads                | No                                                                                      |
| Target audience    | 18 and over                                                                             |
| Financial features | None. The app only calculates.                                                          |

Steps for the reviewers:

1. Open Settings.
2. Enter the email address and select "Send code".
3. Enter the code. This account always uses the same code and receives no emails.

## Data safety

| Question                   | Answer                         |
| -------------------------- | ------------------------------ |
| Collects user data         | Yes, after sign-in             |
| Encrypted in transit       | Yes                            |
| Users can request deletion | Yes, in the app and on the web |
| Shared with third parties  | No                             |

| Data                                                      | Required | Purpose                               |
| --------------------------------------------------------- | -------- | ------------------------------------- |
| Personal info: email address                              | No       | App functionality, account management |
| App activity: other user-generated content (calculations) | No       | App functionality                     |

## App Store privacy

Select "Email Address" and "Other User Content" in App Store Connect. For both, choose:

- Linked to the user
- Used for app functionality
- Not used for tracking
