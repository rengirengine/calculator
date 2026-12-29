# Accountant Calculator

A calculator with a tape for iPhone, iPad, Android and the browser. It also has a standard mode.
Signed-in users can open their saved calculations on any device.

| Directory                              | Content                                            |
| -------------------------------------- | -------------------------------------------------- |
| [packages/core](packages/core)         | Arithmetic, tape, tools, formats, exports and sync |
| [apps/api](apps/api)                   | REST API with Node.js, Hono and Postgres           |
| [apps/mobile](apps/mobile)             | React Native app with Expo                         |
| [apps/mobile/store](apps/mobile/store) | App Store and Google Play listings and images      |

The app and the API share `packages/core`. The API therefore accepts exactly what the app can create.

To publish the app, follow the [release guide](RELEASE.md).

## Development

Requires Node.js 24 or later.

```bash
npm install
npm run build:web
WEB_ROOT=apps/mobile/dist npm run api
```

Open [http://localhost:8787](http://localhost:8787/).

- Without `DATABASE_URL`, data is stored in `apps/api/.data` with an embedded Postgres database.
- Without `SMTP_URL`, sign-in codes are printed in the terminal.

To run the app in a simulator or on a phone in the same network, start Expo with the address of your computer.

```bash
EXPO_PUBLIC_API_URL=http://192.0.2.10:8787 npm run app
```

## Tests

| Command                            | Checks                                                  |
| ---------------------------------- | ------------------------------------------------------- |
| `npm run coverage`                 | Core, API and theme contrast, with Vitest               |
| `npm run build:web && npm run e2e` | Web version on desktop and phone sizes, with Playwright |
| `npm run typecheck`                | Types                                                   |
| `npm run lint`                     | Code, with ESLint                                       |
| `npm run format:check`             | Formatting, with Prettier                               |

The Playwright tests open several browsers as the devices of one user.

The [CI workflow](.github/workflows/ci.yml) runs all of these checks. It also runs the Playwright tests
against the container image with Postgres and an email server. To start the same containers locally,
use [compose.yaml](compose.yaml).

```bash
docker compose up --build --detach --wait
```

## Rounding

Each amount is rounded before it is added. The total therefore always equals the sum of the printed
amounts. Calculators that round only the total can differ from that sum by a few cents. In the decimal
arithmetic of the app, 0.1 + 0.2 is exactly 0.3.

## Sync

- The app works offline, because calculations are stored on the device first.
- Every change in an account gets the next revision number.
- An upload names the revision it is based on. If another device has changed the calculation since, the
  API returns 409 and the app keeps both versions. The second one has "(copy)" in its name.

## REST API

All paths start with `/v1`. Except for the first two, requests need the header
`Authorization: Bearer <token>`.

| Request                                   | Purpose                             |
| ----------------------------------------- | ----------------------------------- |
| `POST /sign-in-codes`                     | Email a sign-in code                |
| `POST /sessions`                          | Exchange the code for a token       |
| `DELETE /sessions/current`                | Sign out                            |
| `GET /account`                            | Get the email address               |
| `DELETE /account`                         | Delete the account and all its data |
| `GET /calculations?after=<revision>`      | List changes, 100 per page          |
| `GET /calculations/<id>`                  | Get a calculation                   |
| `PUT /calculations/<id>`                  | Create or change a calculation      |
| `DELETE /calculations/<id>?baseRevision=` | Delete a calculation                |
