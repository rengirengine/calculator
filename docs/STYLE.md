# Style Guide

The rules in this guide are intended to give the code the qualities of six
languages.

* Anyone can change the code safely, as in OCaml.
* Names are long and descriptive, as in Java.
* Data formats are well defined, as in Elm.
* There is only one way to express a given idea, as in Go.
* Abstractions are consistent, as in Rust.
* All behavior is explicit, as in Elixir.

Write Elixir so that its idioms, such as pattern-matching function heads
and pipes, are as plain as Go idioms such as `if err := f(); err != nil`.
Therefore, avoid clever shortcuts in Elixir.

The sections on Go and Elixir apply to the server in `backend/` and to the
cross-check in `crosscheck/`. The TypeScript code in `frontend/` is checked
with ESLint and formatted with Prettier, as configured in that directory.
The last section, on docs and comments, applies to all code and Markdown
files in the repository.

## Go

### Names

* Write words in full, as in `operation`, `writer`, `request`, `serveMux`
  and `arithmeticError`. Name loop indices `index`, except in arithmetic,
  where `i` and `j` are allowed. Other short names are limited to the
  conventional `err`, `ok` and `ctx`, and to `t`, `b` and `f` for
  `*testing.T`, `*testing.B` and `*testing.F`.
* Name receivers after their type, as in
  `func (recorder *statusRecorder) WriteHeader(status int)`.
* Include the unit in the names of quantities, as in `maximumBodyBytes`
  and `durationMilliseconds`. The unit is omitted from the names of
  `time.Duration` values, because it is part of their type.
* Do not abbreviate exported names or package names, such as the package
  name `arithmetic` and the error name `ErrUndefinedResult`.
* Write established acronyms in capitals, such as HTTP, JSON, URL and
  API.
* Name Go fields that are encoded as JSON after the CamelCase form of
  their JSON names. For example, the field `DurationMilliseconds` of
  `logLine` in `api_test.go` has the JSON name `duration_milliseconds`.
* Write command-line flags and log fields in full too, as in `-address`
  and `error_code`. The operation name `sqrt` is an exception, because it
  is part of the API path that clients already use. The log field `msg` is
  another exception, because log/slog writes the message of a log line
  under this key.

### Statements

* Name the fields in struct literals. Write one field per line in literals
  that have more than three fields or that would be longer than 120
  columns on one line. In test tables such as the one in `TestApply`,
  write one row per line instead.
* Write one assignment per statement. Assign several values at once only
  to receive the results of a function.
* Begin function bodies on a new line, also in function literals. Write
  one statement per line.
* Do not name results in signatures. Write the returned values in every
  `return` statement.
* The forms `if err := f(); err != nil` and `if value, ok := m[key]; ok`
  are acceptable when the statement before the condition is short. Write
  longer statements on their own line before the `if`.
* Use the post statement of a `for` loop only to advance the loop. Put
  waiting and other work in the body.
* Dispatch on a value with `switch` instead of a map of closures.
* Write steps that are worth naming as named functions, such as `route` in
  `internal/api/api.go`, instead of storing them as closures in local
  variables. Use closures to pass behavior to other code, such as
  `slices.IndexFunc` or `http.HandlerFunc`.

### Data

* Read and write JSON of a known shape through structs with `json` tags,
  such as the request and response types in `internal/api/json.go`. Use
  `map[string]any` for free-form data only.
* Represent values with a fixed set of meanings by a named type with
  constants, as in `arithmetic.ErrorCode` and the `errorCode` type of
  package api.
* In Go, operands and results are decimal strings. Clients may send
  operands as JSON numbers, which package api stores as the strings of
  their digits. Operands are converted to `apd.Decimal` only in package
  arithmetic and never to `float64`.

### Errors

* Return errors with context, as in
  `fmt.Errorf("reading the directory of -static: %w", err)`, unless you
  resolve them where they occur. Discard errors with `_` only next to a
  comment on why ignoring them is safe.
* Recognize errors with `errors.Is` and `errors.As`, never by their text.
* In error messages, state what is wrong and where, together with what the
  reader can do about it. Messages in API responses are sentences for the
  users of the web app, such as
  `There is no operation named "modulo". GET /api/v1/operations lists them.`
* Use `panic` only for broken invariants, that is, for bugs. Name the
  invariant in the panic message.

### Structure

* Do not use `init()`. Set package state in its declaration, as in
  `var doublePrecision = decimal128.WithPrecision(2 * decimal128.Precision)`.
  Likewise, write registries as explicit lists in one place, such as the
  `operations` slice in `internal/arithmetic/arithmetic.go`.
* Use `sync.Mutex` for mutual exclusion and channels for communication.
* Write functions that do one thing at one level of detail, and files
  that contain one concern. Split functions at around 60 lines and files
  at around 500 lines.
* Begin commands by reading the command line into an `xxxOptions` struct
  with a function named `parseXxxOptions`. In `backend/main.go`, these are
  `serverOptions` and `parseServerOptions`.

### Before and after

```go
// before
op, ok := calc.Lookup(name)
route := func(method, path string, handler http.HandlerFunc) { ... }
respond(w, http.StatusOK, map[string]string{"result": result})
func send(handler http.Handler, method, path, body string) (status int, header http.Header, text string)

// after
operation, ok := arithmetic.Lookup(name)
func route(serveMux *http.ServeMux, method string, path string, handler http.HandlerFunc) { ... }
respond(writer, http.StatusOK, resultResponse{Result: result})
func send(handler http.Handler, method, path, body string) (int, http.Header, string)
```

```go
// before
{"add", []string{"0.1", "0.2"}, "0.3"},

// after
{operation: "add", operands: []string{"0.1", "0.2"}, want: "0.3"},
```

## Elixir

### Names

* Write words in full, such as `dividend` and `digit_count` instead of `a`
  and `n`. Single letters are allowed only in the mathematical notation of
  comments and test names, such as `percentage(a, b)`. As in Go, the names
  of quantities contain their units.
* Write acronyms in module names in capitals, as in `CalculatorAPI`.

### Data

* Convert data from outside the script where it is decoded. For example,
  `CalculatorAPI.calculate/2` converts API responses to `{:ok, decimal}` or
  `{:error, code}`. Other functions do not read the response map.
* Define a `@type t` for every struct. List the keys that lack a sensible
  default in `@enforce_keys`.

### Functions

* Use `do ... end` for function bodies, even when they consist of one
  line.
* Define anonymous functions as `fn argument -> ... end`. Use the capture
  operator only for named functions, as in `&Decimal.mult/2`.
* Use `if` only as a block, never as `if(condition, do: ..., else: ...)`
  inside an expression. When the result depends on the value of an
  argument, use function heads, as in `fraction_suffix/1` and
  `exponent_suffix/1`.
* In `with` chains, use only `<-` clauses. Bind other values before the
  chain or in its body.
* Branch on plain values with `case`, `cond` or function heads. Do not
  branch on contrived boolean expressions such as
  `case list != [] && f.() do false -> ...`.
* Write pipes as a value followed by calls to named functions.
* Give every public function a `@doc` and a `@spec`.

## Docs and comments

Write docs and comments as if you were explaining the code to a colleague.

* Place comments next to the lines they explain. In comments, state what
  is not evident from the code, such as the reason for a value or the
  failure that would occur without the line.
* Write complete sentences that follow from one another. Sentences that
  are unrelated to the preceding one usually belong elsewhere or should be
  deleted.
* Do not join a label to its explanation with a colon. Write "parse
  converts an operand string to a number" instead of "parse: operand
  string to number." Keep colons that are literal text, such as those in
  `host:port` and in URLs.
* Do not use semicolons or dashes between clauses. Instead, split the
  sentence or use a subordinate clause.
* Do not group items in threes for rhythm. Give the example that matters
  after "e.g." or "for example." This rule does not apply to complete
  lists of facts, such as the fields of a log line.
* Use concrete verbs. Write "returns" or "writes" instead of "handles" or
  "manages." Prefer one-word verbs to phrasal verbs, as in "keeps" instead
  of "carries over."
* Do not present data and documents as acting, or programs as thinking.
  Write "the value in the configuration" instead of "the configuration
  says," and "the function returns" instead of "the function knows."
* Use "and" or "so" only between coordinate clauses. When one clause is
  the reason for the other, write "because" or "therefore." To express a
  purpose, "so that" is acceptable.
* Go doc comments begin with the name they document. For bool functions,
  the name is followed by "reports whether." In Elixir, `@doc` begins with
  a verb, such as "Returns" or "Requests."
* When you change a comment or the code next to it, check the claims of
  the comment against the code.
