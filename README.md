# Calculator

This calculator consists of a React frontend written in TypeScript and a Go backend. Input and the display of results are handled in the frontend. All arithmetic is performed in the backend, which is called through a REST API.

![The calculator in a desktop browser window](docs/desktop.png)

The available operations are addition, subtraction, multiplication, division, power, square root and percentage. The backend uses decimal arithmetic, in which 0.1 + 0.2 is exactly 0.3. The same addition in binary floating point results in 0.30000000000000004.

## Setup and run

The minimum required versions are Go 1.27 and Node.js 22.12. The project was developed with Go 1.27.4 and Node.js 26.

```bash
make install
make run
```

`make install` downloads the frontend dependencies and the browser for the end-to-end tests. `make run` builds the web app and the server before it starts the server. The web app and the API are then available at [http://localhost:8080](http://localhost:8080/).

The same steps can also be performed without `make`.

```bash
cd frontend && npm ci && npm run build
cd ../backend && go build -o ../bin/calculator .
cd .. && ./bin/calculator -static frontend/dist
```

For development, the backend and the frontend are started in separate terminals. `make dev-api` serves the API on port 8080, and `make dev-web` serves the web app with hot reload at [http://localhost:5173](http://localhost:5173/). Requests to paths under `/api` are forwarded from port 5173 to port 8080.

The Docker image contains both the server and the web app.

```bash
docker build -t calculator .
docker run --rm -p 8080:8080 calculator
```

## Requirements of the assignment

| Requirement                                         | Implementation                                               |
| --------------------------------------------------- | ------------------------------------------------------------ |
| Addition, subtraction, multiplication, division     | The API operations `add`, `subtract`, `multiply` and `divide`, with the keys `+ − × ÷` |
| Optional exponentiation, square root and percentage | The API operations `power`, `sqrt` and `percentage`, with the keys `x^y`, `√` and `%` |
| Frontend UI for input and results                   | A keypad, keyboard shortcuts, a display and a history of results. See [Usage](#usage) |
| Frontend input validation and error handling        | Invalid input cannot be entered. Failures are reported by a message in the display. See [Frontend](#frontend) |
| Responsive frontend design                          | Three layouts, chosen according to the window width. See [Interface](#interface) |
| Backend REST endpoints                              | `POST /api/v1/operations/{name}` and `GET /api/v1/operations`. See [API](#api) |
| Backend input validation and edge cases             | Invalid requests are answered with an HTTP status, an error code and a message. See [Errors](#errors) |
| Backend results in JSON                             | All API responses are JSON, including error responses        |
| Unit tests and coverage report                      | `make coverage`. See [Tests](#tests) |
| Documentation                                       | [Setup and run](#setup-and-run), [API](#api), [Design decisions and assumptions](#design-decisions-and-assumptions) |
| Optional Dockerfile                                 | [`Dockerfile`](Dockerfile), for one image with the server and the web app |

## Technologies in the repository

| Technology        | Location                                                     | How to run it                                                |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| Go                | [`backend/`](backend)                 | `make run`, `make test`, `make bench`                        |
| React, TypeScript | [`frontend/src/`](frontend/src)       | `make dev-api` with `make dev-web`, `make test`              |
| Playwright        | [`frontend/e2e/`](frontend/e2e)       | `make e2e`                                                   |
| Elixir            | [`crosscheck/`](crosscheck)           | `make crosscheck`                                            |
| Docker            | [`Dockerfile`](Dockerfile), [`compose.yaml`](compose.yaml) | `make stack`                                                 |
| Loki, Grafana     | [`deploy/grafana/`](deploy/grafana), [`deploy/alloy/`](deploy/alloy) | `make stack`, then open [http://localhost:3000](http://localhost:3000/) |
| Kubernetes        | [`deploy/kubernetes/`](deploy/kubernetes) | `make cluster`                                               |
| GitLab CI/CD      | [`.gitlab-ci.yml`](.gitlab-ci.yml)    | Push the repository to a GitLab project                      |

The commands in all rows except the last were run on the development machine. `make check` runs the tests for the technologies in the first four rows. The Compose setup and the Kubernetes cluster are described in [deploy/README.md](deploy/README.md). The GitLab pipeline has never been executed, for the reasons given under [Pipeline](#pipeline). The path of a request and of the log line written for it is shown in the diagram below.

```mermaid
flowchart LR
    subgraph request ["Request"]
        direction LR
        browser["React app"] -->|"POST /api/v1/operations/{name}"| server["Go server"]
        server --> arithmetic["internal/arithmetic"]
    end

    subgraph logs ["Logs"]
        direction LR
        alloy["Alloy"] --> loki["Loki"] --> grafana["Grafana"]
    end

    server -.->|"JSON log line"| alloy
```

## Usage

The calculator can be operated with the keys on the screen or with the keyboard.

| Key on screen   | Keyboard               | Function                                           |
| --------------- | ---------------------- | -------------------------------------------------- |
| `0` to `9`, `.` | `0` to `9`, `.` or `,` | Enters a number with up to 16 digits               |
| `+ − × ÷`       | `+ - * /` or `x`       | Selects the operation                              |
| `xʸ`            | `^`                    | Raises the first number to the power of the second |
| `=`             | `Enter` or `=`         | Calculates the result                              |
| `√`             | `R`                    | Replaces the displayed number with its square root |
| `%`             | `%`                    | Calculates a percentage, as explained below        |
| `±`             |                        | Changes the sign of the displayed number           |
| `⌫`             | `Backspace`            | Deletes the last digit                             |
| `AC`            | `Esc`                  | Clears the display and keeps the history           |

Operations are evaluated in the order of entry without operator precedence, as on a simple pocket calculator. The result of `2 + 3 × 4 =` is 20.

When `%` is pressed after `+` or `−`, the displayed number is taken as a percentage of the first number. The result of `200 + 10 % =` is 220. In all other cases, the displayed number is divided by 100, and the result of `50 %` is 0.5.

The history is kept in memory and lists the last 50 calculations. Selecting an item in the history copies its result to the display.

## API

| Method | Path                        | Function                                |
| ------ | --------------------------- | --------------------------------------- |
| `GET`  | `/api/v1/operations`        | Lists the operations                    |
| `POST` | `/api/v1/operations/{name}` | Calculates one operation                |
| `GET`  | `/healthz`                  | Returns 200 while the server is running |

All operations take two operands except `sqrt`, which takes one. For the operands `a` and `b`, the result of `percentage` is `a` percent of `b`.

The request body is a JSON object with an `operands` array. Operands and results are decimal numbers written as JSON strings, because many JSON parsers convert JSON numbers to 64-bit floating-point numbers, and digits can be lost in this conversion. JSON numbers are also accepted as operands.

```bash
curl -s -X POST localhost:8080/api/v1/operations/add -d '{"operands": ["0.1", "0.2"]}'
{ "result": "0.3" }
```

More examples are given in the table below.

| Request                                         | Response                                            |
| ----------------------------------------------- | --------------------------------------------------- |
| `divide` with `{"operands": ["1", "3"]}`        | `{"result":"0.3333333333333333333333333333333333"}` |
| `sqrt` with `{"operands": ["2"]}`               | `{"result":"1.414213562373095048801688724209698"}`  |
| `power` with `{"operands": ["2", "64"]}`        | `{"result":"18446744073709551616"}`                 |
| `percentage` with `{"operands": ["15", "240"]}` | `{"result":"36"}`                                   |
| `multiply` with `{"operands": [1e20, 1.5e20]}`  | `{"result":"1.5E+40"}`                              |

### Errors

All error responses have the same format. Client programs should identify errors by the fixed value of `code`. The text in `message` is an English sentence intended for the user.

```bash
curl -s -X POST localhost:8080/api/v1/operations/divide -d '{"operands": ["1", "0"]}'
{ "error": { "code": "division_by_zero", "message": "Division by zero is undefined." } }
```

| Status | Code                  | Cause                                                        |
| ------ | --------------------- | ------------------------------------------------------------ |
| 400    | `invalid_request`     | The body is not a JSON object with exactly one field, the array `operands` |
| 404    | `unknown_operation`   | The operation named in the path does not exist               |
| 404    | `not_found`           | The path does not exist                                      |
| 405    | `method_not_allowed`  | The HTTP method is not allowed. The allowed method is given in the `Allow` header |
| 413    | `payload_too_large`   | The body is larger than 4096 bytes                           |
| 422    | `wrong_operand_count` | The number of operands does not match the operation          |
| 422    | `invalid_operand`     | At least one operand is not a decimal number or is outside the supported range |
| 422    | `division_by_zero`    | The divisor is zero, or zero is raised to a negative power   |
| 422    | `undefined_result`    | The result is not a real number, as in the square root of a negative number |
| 422    | `out_of_range`        | The absolute value of the result is greater than 9.999999999999999999999999999999999E+6144, or it is less than 1E-6143 and not zero |
| 500    | `internal_error`      | The server failed because of a defect                        |

## Design decisions and assumptions

### Numbers

Calculations are performed in decimal floating point with the [`apd`](https://github.com/cockroachdb/apd) library, which is configured with the parameters of the IEEE 754 decimal128 format. The precision is 34 significant digits, and results with more digits are rounded half to even.

Powers are calculated with a precision of 68 digits and then rounded to 34. `apd` calculates powers with 10 digits more than the given precision. For whole exponents, it uses repeated multiplication, in which the rounding error grows in proportion to the exponent. At a precision of 34 digits, the result of `1.000000000000001` raised to `9999999999999999` was incorrect from the 29th digit onward. At 68 digits, the results for 4,000 random inputs were compared with those of Python's `decimal` module at a precision of 120 digits, and all of them were correctly rounded.

Numbers are passed between the frontend and the backend as strings and are never converted to the JavaScript `number` type in the frontend.

The display is limited to 16 significant digits. The full result of up to 34 digits is stored and used as the operand of the next operation. For `1 ÷ 3 × 3`, the server returns `0.9999999999999999999999999999999999`, which is rounded to 1 on the display. Very large results and results very close to zero are shown in scientific notation. Their significand and exponent are formatted separately, because numbers above 1.8E308 are formatted as infinity by `Intl.NumberFormat`.

The percentage for the `%` key is also calculated on the server, because the assignment requires all arithmetic to be performed there.

### Frontend

The input logic is a state machine of pure functions in [`machine.ts`](frontend/src/calculator/machine.ts). `press(state, key)` returns the state after a key press, and `settle(state, calculation, outcome)` returns the state after the server has responded. For keys that require a result, `press` records the calculation in the state without sending a request. All requests are sent by one React hook in [`useCalculator.ts`](frontend/src/calculator/useCalculator.ts), which passes the outcome to `settle`. For this reason, the input logic can be tested without React and without network access.

Keys pressed during a request are queued and applied in order after the result has arrived, so that the result of a sequence such as `2 + 3 × 4 =` does not depend on the response time of the server. This is verified by a property-based test with random key sequences.

Invalid input cannot be entered. Typed numbers are decimal numbers with at most 16 digits, because `press` ignores a second decimal point and a 17th digit. The leading zero of a number is replaced by the next digit. Keys that do not have a function in the calculator are ignored by the keyboard handler, as are combinations with Ctrl, Alt or Cmd. The number format after random key sequences is checked by a property-based test. All operands are validated again on the server.

The error message of a failed calculation is added to the state, and all other values in the state are kept. The state after `8 ÷ 0 =` still contains `8 ÷` and `0`, so the user can correct the second number and press `=` again.

Failures are reported by a message in the display, which remains visible until the next key press.

| Message                                          | Cause                                                        |
| ------------------------------------------------ | ------------------------------------------------------------ |
| Can’t divide by zero                             | The API returned the error code `division_by_zero`           |
| Not a real number                                | The API returned the error code `undefined_result`           |
| Out of range                                     | The API returned the error code `out_of_range`               |
| The `message` of the API response                | The API returned another error code                          |
| Can’t reach the calculator service               | The request failed, had no response within 10 seconds, or the response body was not JSON |
| The calculator service gave an unexpected answer | The response was JSON in a format other than `{"result": "..."}` or `{"error": {...}}` |

All keys are defined in one list in [`keycaps.ts`](frontend/src/calculator/keycaps.ts), from which both the keypad buttons and the keyboard shortcuts are generated.

### Backend

The decimal library `apd` is the sole dependency of the backend. HTTP handling and logging are implemented with the Go standard library, as are the tests.

The operations are defined in one slice in [`arithmetic.go`](backend/internal/arithmetic/arithmetic.go). This slice is read by the handlers of `POST /api/v1/operations/{name}` and `GET /api/v1/operations`. New operations are added with one line in the slice.

The web app and the API are served by one process. CORS headers are unnecessary, because the page and the API have the same origin.

The processing time of requests is limited by a maximum body size of 4096 bytes and by the rounding of operands to 34 digits during parsing. Without this rounding, a power with two 1000-digit operands took 60 milliseconds in one measurement. With the rounding, the times measured by `make bench` on an Apple M1 Pro are between 0.5 and 2.6 microseconds for the basic operations and 0.4 milliseconds for powers with fractional exponents. The slowest input found in manual tests is `1E-6143` raised to `0.999999999`, which is calculated in 4.5 milliseconds.

### Interface

The interface is limited to the colors in the table below.

| Color    | Used for                               |
| -------- | -------------------------------------- |
| Sky blue | The page background and the digit keys |
| White    | The function keys and the history      |
| Yellow   | The display and the equals key         |
| Navy     | Text, lines and the operator keys      |
| Red      | The display after a failed calculation |

The lines between the keys are 2 px gaps, through which the navy background of the container is visible. The background of a key or a history item under the pointer is a mixture of two of these colors.

The typeface is [Archivo](https://fonts.google.com/specimen/Archivo), whose font files are included in the build. Archivo is a variable font with a weight axis and a width axis. Numbers are set in heavy italic and key labels in a wide style. All other text is set in the regular style.

The glyph width of Archivo can be adjusted between 62% and 125%. Short numbers are displayed at 125%, and the width is reduced for longer numbers until they fit. The font size is not reduced until the width has reached 62%. The width and the font size are calculated by a pure function in [`fit.ts`](frontend/src/calculator/fit.ts) from a table of glyph widths. In an end-to-end test, this table is compared with the font as rendered in a browser.

The layout depends on the window width. Below 640 px, the calculator fills the screen, and the history is placed below it. From 640 px, the calculator and the history have a fixed size and a border. From 960 px, the history is placed to the right of the calculator.

From 640 px, the calculator is nine rows tall, with three rows for the display and six for the keypad. The heading of the history, its items and the keyboard hint have the same row height, so that the lines of the history are level with those of the keypad when the history is placed to the right of the calculator. Long lists in the history are scrolled by whole items. The row height is a whole number of pixels, because Firefox drew some lines of the history one device pixel away from those of the keypad when the height was fractional.

In Archivo, the operator signs are positioned below the vertical center of the digits. Without correction, they appeared 3.4 px lower than the digits in the same row. They are raised by about 3 px for alignment.

Error messages are shown on a red display and announced by screen readers.

The keys have a hover color but do not have a pressed color. The pressed state lasts from mousedown to mouseup, and this interval is often shorter than one frame. In such short intervals, browsers would paint a pressed color for some clicks and not for others. The two colors of a key on the screen are swapped while its shortcut is pressed on the keyboard.

The display remains unchanged for the first 300 milliseconds of a request. If the result has not arrived by then, the number is shown in a lighter color until the result arrives. The lighter color is set with the `color` property. With a transition of `opacity`, browsers drew the number in a separate layer during each request, which was visible as a flicker.

The position of the keypad does not change when a result arrives. From 640 px, the history has a fixed height, and longer lists are scrolled within it. Below 640 px, the history is placed under the keypad, where new items extend the page below the keypad. The behavior described in the last three paragraphs is verified by end-to-end tests.

| `365`                                                        | `1 ÷ 3 =`                                                    | `8 ÷ 0 =`                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------ |
| <img src="docs/phone.png" alt="A short number in wide glyphs on a phone" width="240"> | <img src="docs/phone-long.png" alt="A 16-digit number in narrow glyphs on a phone" width="240"> | <img src="docs/phone-error.png" alt="The red display after a division by zero" width="240"> |

### Logs and the dashboard

The server writes one JSON line per request to standard output, as in the example below.

```json
{"time":"2026-12-08T06:30:02.324703+03:00","level":"INFO","msg":"request","method":"POST","route":"POST /api/v1/operations/{name}","path":"/api/v1/operations/divide","status":422,"duration_milliseconds":0.243,"operation":"divide","error_code":"division_by_zero"}
```

The panels of the [Grafana dashboard](deploy/grafana/dashboards/calculator.json) are Loki queries on the fields of these log lines.

1. Requests per second, by status code
2. Response time as the median, the 95th percentile and the 99th percentile
3. Calculations per second, by operation
4. Error responses per second, by error code

The query of the fourth panel is shown below.

```logql
sum by (error_code) (rate({app="calculator"} | json | msg="request" | error_code != "" [$__auto]))
```

`make stack` starts the image with Alloy, Loki and Grafana. The dashboard is then available at [http://localhost:3000](http://localhost:3000/). The screenshot below was taken during a run of `docker compose run --rm crosscheck`, in which 240,000 requests were sent to the container within 60 seconds.

![The Grafana dashboard during a run of the cross-check with the container](docs/dashboard.png)

The server does not have a metrics endpoint, because the request log already contains all data shown on the dashboard. Such an endpoint would be a second source of the same data, and the two sources would have to be kept consistent. Loki computes the percentiles from all log lines whenever the dashboard is loaded, which is more expensive than reading a Prometheus histogram. At request rates much higher than those in these tests, a Prometheus endpoint would be the better source of the aggregated figures. The log would remain the source of information on individual requests.

The field names of the log are checked by tests in [`api_test.go`](backend/internal/api/api_test.go), because a panel would show neither data nor an error after one of its fields was renamed.

### Elixir

According to the prompt, Elixir could be used where the BEAM does not reduce performance. Calculation requests are not handled in Elixir, because an Elixir service between the browser and the Go server would add one network request per calculation without a functional benefit.

Elixir is used for [`crosscheck/crosscheck.exs`](crosscheck/crosscheck.exs), a property-based test in which calculations with random operands are sent to the running API. The results of most operations are compared with those of the Elixir `Decimal` library.

Division and square root are checked against the mathematical condition for correct rounding, because a discrepancy between the API and `Decimal` was found in a run of the script. For the division of `74270361.77876417` by `48337472128.9`, `Decimal.div` returns 8 as the last digit, whereas the API and Python's `decimal` module return the correctly rounded digit 9. Quotients are verified by multiplying them by the divisor and comparing the product with the dividend.

### Code style

The Go and Elixir code is written according to the rules in [docs/STYLE.md](docs/STYLE.md). Names are written in full. The names of quantities include their unit, as in `maximumBodyBytes` or in the log field `duration_milliseconds`. The error codes of the API are constants of a named type. Request and response bodies are defined as Go structs with `json` tags. The rules for comments and documentation in the same file also apply to the TypeScript code and to this README.

### Technologies considered and not used

React Native is not used, because the assignment does not require a second client.

AWS is not used either, because an AWS account was not available for this work, and a deployment configuration that has never been applied would be untested. The container image and the Kubernetes manifests do not contain settings specific to a cloud provider.

The project does not use a database such as Amazon Aurora, because the server does not store data, and the result of a calculation depends on the request alone. The history would require a database if it had to persist after a reload or be shared between devices.

## Tests

| Kind        | Location                                      | Content                                                      |
| ----------- | --------------------------------------------- | ------------------------------------------------------------ |
| Unit        | `backend/internal/arithmetic`                 | Results, rounding, formatting and all errors of the operations, with a fuzz test and benchmarks |
| Unit        | `backend/internal/api`                        | Status and exact body of all success and error responses, and the fields of the request log |
| Integration | `backend/main_test.go`                        | The server is started on a free port and receives HTTP requests |
| Unit        | `frontend/src/calculator/*.test.ts`           | The state machine, the formatting, the key list and the font fitting, partly in property-based tests |
| Unit        | `frontend/src/api.test.ts`                    | The API client with a fake `fetch`, for requests, responses, aborted requests and invalid bodies |
| Integration | `frontend/src/calculator/Calculator.test.tsx` | The rendered components with a fake API, tested by clicking buttons and pressing keys |
| End-to-end  | `frontend/e2e`                                | Chromium at desktop size and at phone size, with the Go server and the built web app |
| Cross-check | `crosscheck/crosscheck.exs`                   | Results of the running API for random operands, checked against an independent decimal implementation |

```bash
make check
```

`make check` runs `make lint`, `make coverage`, `make e2e` and `make crosscheck`, which can also be run individually. `make crosscheck` requires Elixir. It starts its own server for the duration of the script and checks 100 random inputs per property. The number of inputs can be changed with the variable `RUNS`, as in `RUNS=2000 make crosscheck`. The fuzz test is started with `go test -fuzz FuzzApply ./internal/arithmetic` in `backend/`.

The results on the development machine were as follows.

- All backend tests pass with the race detector enabled. The total statement coverage is 95.4%, with 100% for `arithmetic`, 99.0% for `api` and 78.9% for `main`. The uncovered code in `main` consists of the `main` function, which calls `os.Exit`, and two `return` statements. These statements are not reached unless the server fails during operation or does not stop within 5 seconds.
- All 168 frontend tests pass, with 100% coverage of statements, branches, functions and lines. `npm run coverage` fails if any of these values is below 95%.
- The 11 end-to-end tests pass in Chromium at both desktop and phone size, for a total of 22 test runs.
- The 9 properties of the cross-check pass with 2000 random inputs each (`RUNS=2000 make crosscheck`), for a total of 24,000 requests.
- The same 22 end-to-end test runs and the same cross-check pass against a container of the image. In the Compose setup, the cross-check is started with `docker compose run --rm crosscheck` and passes with 20,000 random inputs per property, or 240,000 requests in total.
- All 22 end-to-end test runs and the cross-check with 2000 random inputs per property also pass against the kind cluster.

The coverage reports of `make coverage` are written to `backend/coverage.html` and `frontend/coverage/index.html`.

## Pipeline

The pipeline is defined in [`.gitlab-ci.yml`](.gitlab-ci.yml). The jobs of a stage are not started unless all jobs of the previous stage have passed.

| Stage  | Jobs                       | Function                                                     |
| ------ | -------------------------- | ------------------------------------------------------------ |
| test   | `backend`, `frontend`      | Runs the linters and tests of both projects, with the coverage reported to GitLab |
| build  | `container-image`          | Builds the image and pushes it to the container registry of the project |
| verify | `end-to-end`, `crosscheck` | Starts the image as a service container, against which the Playwright tests and the Elixir cross-check are run |

The pipeline has never been executed, because a GitLab project was not available for this work. Its jobs use the same commands as `make check` and `make image`, which both pass on the development machine. The registry login, the image push and the service containers are specific to GitLab and remain untested.

## Project layout

```text
backend/
  main.go                 command-line flags, logging, shutdown on SIGINT and SIGTERM
  internal/arithmetic/    the operations, operand parsing, result formatting and errors
  internal/api/           HTTP routes, JSON decoding and encoding, request log
frontend/
  src/api.ts              API client
  src/calculator/
    machine.ts            state type with the functions press and settle
    format.ts             conversion of the state to display text
    keycaps.ts            list of the keys with their keyboard shortcuts
    fit.ts                font size and glyph width of the displayed number
    useCalculator.ts      React hook that stores the state and sends pending calculations to the API
    useKeyboard.ts        React hook that converts keyboard events to calculator keys
    keepFocus.ts          mousedown handler that prevents a click from moving the keyboard focus to a button
    Calculator.tsx        root component
    Display.tsx, Keypad.tsx, History.tsx
                          the three parts of the interface
  src/styles.css
  e2e/                    Playwright tests
crosscheck/               Elixir cross-check script
deploy/
  kubernetes/             Deployment and Service for a local kind cluster
  grafana/                dashboard, with the provisioning files for the Compose setup
  alloy/                  Alloy configuration that sends the container log to Loki in the Compose setup
docs/STYLE.md             the rules for writing code and comments
compose.yaml              the image together with Alloy, Loki and Grafana
Dockerfile
.gitlab-ci.yml
PROMPTS.md                the prompts given to the AI assistant
```

## Limitations

- The API does not have authentication or rate limiting, and both would be required for a public deployment.
- Numbers are formatted in the English style (`1,234.5`) for all language settings of the browser.
- The `±` key does not have a keyboard shortcut, because the `-` key is assigned to subtraction.
- The Go module path in `backend/go.mod` is `github.com/rengirengine/calculator/backend`. This path is not correct unless the repository is published at that location.

## Use of AI

This project was built with Claude Code. The documentation is entirely human-written. Most comments are also written or edited by a human, and all comments have been revised.
