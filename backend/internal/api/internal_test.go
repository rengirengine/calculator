package api

import (
	"bytes"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const internalError = `{"error":{"code":"internal_error","message":"Something went wrong on our side."}}`

// The two tests below call unexported functions directly. Requests to the
// handler from New cannot produce these cases, because the route handlers do
// not panic and Operation.Apply returns only *arithmetic.Error.

func TestPanicInHandlerReturns500AndIsLogged(t *testing.T) {
	var logs bytes.Buffer
	log := slog.New(slog.NewJSONHandler(&logs, nil))
	handler := logged(log, recovered(log, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("test panic")
	})))

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest("GET", "/", nil))

	if got := strings.TrimSpace(recorder.Body.String()); recorder.Code != 500 || got != internalError {
		t.Errorf("got %d %s", recorder.Code, got)
	}
	for _, want := range []string{`"msg":"panic"`, `"reason":"test panic"`, `"status":500`, `"error_code":"internal_error"`} {
		if !strings.Contains(logs.String(), want) {
			t.Errorf("logs lack %s:\n%s", want, logs.String())
		}
	}
}

func TestErrorOtherThanArithmeticErrorReturns500(t *testing.T) {
	recorder := httptest.NewRecorder()
	failCalculation(recorder, errors.New("not an arithmetic.Error"))

	if got := strings.TrimSpace(recorder.Body.String()); recorder.Code != 500 || got != internalError {
		t.Errorf("got %d %s", recorder.Code, got)
	}
}
