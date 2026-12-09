package api_test

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/rengirengine/calculator/backend/internal/api"
)

var quiet = slog.New(slog.DiscardHandler)

// send passes one request to the handler and returns the status, the headers
// and the body of the response, with leading and trailing whitespace removed
// from the body.
func send(handler http.Handler, method, path, body string) (int, http.Header, string) {
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(method, path, strings.NewReader(body)))
	return recorder.Code, recorder.Header(), strings.TrimSpace(recorder.Body.String())
}

func TestCalculate(t *testing.T) {
	tests := []struct {
		name      string
		operation string
		body      string
		status    int
		want      string
	}{
		{name: "decimals as strings", operation: "add", body: `{"operands": ["0.1", "0.2"]}`,
			status: 200, want: `{"result":"0.3"}`},
		{name: "decimals as bare numbers", operation: "add", body: `{"operands": [0.1, 0.2]}`,
			status: 200, want: `{"result":"0.3"}`},
		{name: "JSON numbers above 2^53 keep all their digits", operation: "add", body: `{"operands": [9007199254740993, "1"]}`,
			status: 200, want: `{"result":"9007199254740994"}`},
		{name: "one operand", operation: "sqrt", body: `{"operands": ["2"]}`,
			status: 200, want: `{"result":"1.414213562373095048801688724209698"}`},
		{name: "subtract", operation: "subtract", body: `{"operands": ["5", "8"]}`,
			status: 200, want: `{"result":"-3"}`},
		{name: "multiply", operation: "multiply", body: `{"operands": ["1.1", "1.1"]}`,
			status: 200, want: `{"result":"1.21"}`},
		{name: "divide", operation: "divide", body: `{"operands": ["1", "8"]}`,
			status: 200, want: `{"result":"0.125"}`},
		{name: "power", operation: "power", body: `{"operands": ["2", "64"]}`,
			status: 200, want: `{"result":"18446744073709551616"}`},
		{name: "percentage", operation: "percentage", body: `{"operands": ["15", "240"]}`,
			status: 200, want: `{"result":"36"}`},

		{name: "division by zero", operation: "divide", body: `{"operands": ["1", "0"]}`,
			status: 422, want: `{"error":{"code":"division_by_zero","message":"Division by zero is undefined."}}`},
		{name: "no real result", operation: "sqrt", body: `{"operands": ["-1"]}`,
			status: 422, want: `{"error":{"code":"undefined_result","message":"The result is not a real number."}}`},
		{name: "result out of range", operation: "power", body: `{"operands": ["10", "6145"]}`,
			status: 422, want: `{"error":{"code":"out_of_range","message":"The result is too large or too small to represent."}}`},
		{name: "an operand that is not a number", operation: "add", body: `{"operands": ["1", "abc"]}`,
			status: 422, want: `{"error":{"code":"invalid_operand","message":"Operand 2 is not a decimal number: \"abc\"."}}`},
		{name: "an operand that is JSON null", operation: "add", body: `{"operands": [1, null]}`,
			status: 422, want: `{"error":{"code":"invalid_operand","message":"Operand 2 is not a decimal number: \"null\"."}}`},
		{name: "too few operands", operation: "add", body: `{"operands": ["1"]}`,
			status: 422, want: `{"error":{"code":"wrong_operand_count","message":"add takes 2 operands, not 1."}}`},
		{name: "an empty array of operands", operation: "add", body: `{"operands": []}`,
			status: 422, want: `{"error":{"code":"wrong_operand_count","message":"add takes 2 operands, not 0."}}`},

		{name: "an operation that does not exist", operation: "modulo", body: `{"operands": ["1", "2"]}`,
			status: 404, want: `{"error":{"code":"unknown_operation","message":"There is no operation named \"modulo\". GET /api/v1/operations lists them."}}`},
	}

	handler := api.New(quiet, nil)
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			status, header, got := send(handler, "POST", "/api/v1/operations/"+test.operation, test.body)
			if status != test.status || got != test.want {
				t.Errorf("got %d %s\nwant %d %s", status, got, test.status, test.want)
			}
			if contentType := header.Get("Content-Type"); contentType != "application/json" {
				t.Errorf("Content-Type is %q", contentType)
			}
		})
	}
}

func TestCalculateRejectsInvalidBodies(t *testing.T) {
	const invalid = `{"error":{"code":"invalid_request","message":"The request body must be a JSON object such as {\"operands\": [\"1.5\", \"2\"]}."}}`

	tests := []struct {
		name   string
		body   string
		status int
		want   string
	}{
		{name: "an empty body", body: ``, status: 400, want: invalid},
		{name: "truncated JSON", body: `{"operands": [1, 2`, status: 400, want: invalid},
		{name: "an array instead of an object", body: `[1, 2]`, status: 400, want: invalid},
		{name: "null instead of an object", body: `null`, status: 400, want: invalid},
		{name: "an object without operands", body: `{}`, status: 400, want: invalid},
		{name: "operands that are null instead of an array", body: `{"operands": null}`, status: 400, want: invalid},
		{name: "operands that are a string instead of an array", body: `{"operands": "1, 2"}`, status: 400, want: invalid},
		{name: "an unknown field", body: `{"operands": [1, 2], "precision": 5}`, status: 400, want: invalid},
		{name: "two JSON objects", body: `{"operands": [1, 2]} {"operands": [3, 4]}`, status: 400, want: invalid},
		{name: "a body over 4096 bytes", body: `{"operands": ["1", "` + strings.Repeat("1", 5000) + `"]}`,
			status: 413, want: `{"error":{"code":"payload_too_large","message":"The request body is limited to 4096 bytes."}}`},
	}

	handler := api.New(quiet, nil)
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			status, _, got := send(handler, "POST", "/api/v1/operations/add", test.body)
			if status != test.status || got != test.want {
				t.Errorf("got %d %s\nwant %d %s", status, got, test.status, test.want)
			}
		})
	}
}

func TestListOperations(t *testing.T) {
	status, _, body := send(api.New(quiet, nil), "GET", "/api/v1/operations", "")
	if status != 200 {
		t.Fatalf("got %d %s", status, body)
	}

	var decoded struct {
		Operations []struct {
			Name     string
			Operands int
			Summary  string
		}
	}
	if err := json.Unmarshal([]byte(body), &decoded); err != nil {
		t.Fatal(err)
	}

	got := map[string]int{}
	for _, operation := range decoded.Operations {
		got[operation.Name] = operation.Operands
		if operation.Summary == "" {
			t.Errorf("%s has no summary", operation.Name)
		}
	}
	want := map[string]int{
		"add": 2, "subtract": 2, "multiply": 2, "divide": 2, "power": 2, "sqrt": 1, "percentage": 2,
	}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for name, operands := range want {
		if got[name] != operands {
			t.Errorf("%s takes %d operands, want %d", name, got[name], operands)
		}
	}
}

func TestHealth(t *testing.T) {
	handler := api.New(quiet, nil)
	if status, _, body := send(handler, "GET", "/healthz", ""); status != 200 || body != `{"status":"ok"}` {
		t.Errorf("GET: got %d %s", status, body)
	}
	if status, _, _ := send(handler, "HEAD", "/healthz", ""); status != 200 {
		t.Errorf("HEAD: got %d", status)
	}
}

func TestUnknownPathsAndMethods(t *testing.T) {
	tests := []struct {
		method, path string
		status       int
		allow        string
		want         string
	}{
		{method: "GET", path: "/api/v1/operations/add", status: 405, allow: "POST",
			want: `{"error":{"code":"method_not_allowed","message":"GET is not allowed here; use POST."}}`},
		{method: "POST", path: "/api/v1/operations", status: 405, allow: "GET, HEAD",
			want: `{"error":{"code":"method_not_allowed","message":"POST is not allowed here; use GET, HEAD."}}`},
		{method: "DELETE", path: "/healthz", status: 405, allow: "GET, HEAD",
			want: `{"error":{"code":"method_not_allowed","message":"DELETE is not allowed here; use GET, HEAD."}}`},
		{method: "GET", path: "/api/v2/operations", status: 404, allow: "",
			want: `{"error":{"code":"not_found","message":"There is nothing at /api/v2/operations."}}`},
		{method: "GET", path: "/", status: 404, allow: "",
			want: `{"error":{"code":"not_found","message":"There is nothing at /."}}`},
	}

	handler := api.New(quiet, nil)
	for _, test := range tests {
		t.Run(test.method+" "+test.path, func(t *testing.T) {
			status, header, got := send(handler, test.method, test.path, "")
			if status != test.status || got != test.want {
				t.Errorf("got %d %s\nwant %d %s", status, got, test.status, test.want)
			}
			if allow := header.Get("Allow"); allow != test.allow {
				t.Errorf("Allow is %q, want %q", allow, test.allow)
			}
		})
	}
}

func TestStaticHandlerServesPathsOutsideTheAPI(t *testing.T) {
	webApp := http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
		// The error is ignored because the Write method of an
		// httptest.ResponseRecorder always returns nil.
		_, _ = io.WriteString(writer, "<!doctype html>")
	})
	handler := api.New(quiet, webApp)

	if status, _, body := send(handler, "GET", "/", ""); status != 200 || body != "<!doctype html>" {
		t.Errorf("GET /: got %d %s", status, body)
	}
	if status, _, body := send(handler, "GET", "/assets/app.js", ""); status != 200 || body != "<!doctype html>" {
		t.Errorf("GET /assets/app.js: got %d %s", status, body)
	}
	if status, _, _ := send(handler, "GET", "/healthz", ""); status != 200 {
		t.Errorf("GET /healthz: got %d", status)
	}
	if status, _, body := send(handler, "GET", "/api/nowhere", ""); status != 404 || !strings.Contains(body, "not_found") {
		t.Errorf("GET /api/nowhere: got %d %s", status, body)
	}
}

// logLine has the fields of a request log line that the queries of the Grafana
// dashboard use. If a field were renamed in the server, the affected panel
// would not display data or an error. Therefore, the tests below fail in that
// case.
type logLine struct {
	Msg                  string   `json:"msg"`
	Method               string   `json:"method"`
	Route                string   `json:"route"`
	Path                 string   `json:"path"`
	Status               int      `json:"status"`
	DurationMilliseconds *float64 `json:"duration_milliseconds"`
	Operation            string   `json:"operation"`
	ErrorCode            string   `json:"error_code"`
}

// logged sends one request to a new handler and returns the log line of
// that request.
func logged(t *testing.T, method, path, body string) logLine {
	t.Helper()
	var logs bytes.Buffer
	send(api.New(slog.New(slog.NewJSONHandler(&logs, nil)), nil), method, path, body)

	var line logLine
	if err := json.Unmarshal(logs.Bytes(), &line); err != nil {
		t.Fatalf("the log is not exactly one JSON object: %v\n%s", err, logs.String())
	}
	return line
}

func TestRequestLogForASuccessfulCalculation(t *testing.T) {
	line := logged(t, "POST", "/api/v1/operations/add", `{"operands": ["1", "2"]}`)

	durationMilliseconds := line.DurationMilliseconds
	if durationMilliseconds == nil || *durationMilliseconds < 0 {
		t.Fatalf("duration_milliseconds is missing or negative: %+v", line)
	}
	line.DurationMilliseconds = nil
	want := logLine{
		Msg:       "request",
		Method:    "POST",
		Route:     "POST /api/v1/operations/{name}",
		Path:      "/api/v1/operations/add",
		Status:    200,
		Operation: "add",
	}
	if line != want {
		t.Errorf("got  %+v\nwant %+v", line, want)
	}
}

func TestRequestLogIncludesTheErrorCode(t *testing.T) {
	tests := []struct {
		method, path, body string
		status             int
		errorCode          string
	}{
		{method: "POST", path: "/api/v1/operations/divide", body: `{"operands": ["1", "0"]}`, status: 422, errorCode: "division_by_zero"},
		{method: "POST", path: "/api/v1/operations/add", body: `not JSON`, status: 400, errorCode: "invalid_request"},
		{method: "POST", path: "/api/v1/operations/modulo", body: `{"operands": ["1", "2"]}`, status: 404, errorCode: "unknown_operation"},
		{method: "GET", path: "/nowhere", body: ``, status: 404, errorCode: "not_found"},
		{method: "DELETE", path: "/healthz", body: ``, status: 405, errorCode: "method_not_allowed"},
	}
	for _, test := range tests {
		t.Run(test.errorCode, func(t *testing.T) {
			line := logged(t, test.method, test.path, test.body)
			if line.Status != test.status || line.ErrorCode != test.errorCode {
				t.Errorf("logged status %d and error_code %q, want %d and %q",
					line.Status, line.ErrorCode, test.status, test.errorCode)
			}
		})
	}
}

func TestSuccessfulHealthChecksAreNotLogged(t *testing.T) {
	var logs bytes.Buffer
	send(api.New(slog.New(slog.NewJSONHandler(&logs, nil)), nil), "GET", "/healthz", "")
	if logs.Len() != 0 {
		t.Errorf("logged %s", logs.String())
	}
}
