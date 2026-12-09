package api

import (
	"log/slog"
	"net/http"
	"runtime/debug"
	"time"
)

// logged returns a handler that calls next and then writes one log line for
// the request. Besides the slog fields time, level and msg, whose value is
// "request", the line contains these fields.
//
//	method                 the HTTP method
//	route                  the matched ServeMux pattern, such as "POST /api/v1/operations/{name}"
//	path                   the URL path
//	status                 the status code of the response
//	duration_milliseconds  the handling time of the request
//	operation              the {name} segment of the path, only for calculation requests
//	error_code             the code in the error body, only for error responses
//
// The tests in api_test.go check these field names because the Loki queries of
// the Grafana dashboard in deploy/grafana use them.
//
// Health checks with the status 200 are not logged, because the Kubernetes
// probes send one every few seconds.
func logged(log *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		startedAt := time.Now()
		recorder := &statusRecorder{ResponseWriter: writer, status: http.StatusOK}
		next.ServeHTTP(recorder, request)
		durationMilliseconds := float64(time.Since(startedAt).Microseconds()) / 1000

		if request.URL.Path == "/healthz" && recorder.status == http.StatusOK {
			return
		}
		// request.Pattern and the path values are read after ServeHTTP because
		// ServeMux sets them during that call.
		attributes := []slog.Attr{
			slog.String("method", request.Method),
			slog.String("route", request.Pattern),
			slog.String("path", request.URL.Path),
			slog.Int("status", recorder.status),
			slog.Float64("duration_milliseconds", durationMilliseconds),
		}
		if name := request.PathValue("name"); name != "" {
			attributes = append(attributes, slog.String("operation", name))
		}
		if recorder.errorCode != "" {
			attributes = append(attributes, slog.String("error_code", string(recorder.errorCode)))
		}
		log.LogAttrs(request.Context(), slog.LevelInfo, "request", attributes...)
	})
}

// recovered returns a handler that calls next and, if next panics, logs the
// panic value with the stack trace and sends a 500 response. Without this
// handler, net/http would close the connection without sending a response.
func recovered(log *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		defer func() {
			if reason := recover(); reason != nil {
				log.ErrorContext(request.Context(), "panic", "reason", reason, "stack", string(debug.Stack()))
				failInternal(writer)
			}
		}()
		next.ServeHTTP(writer, request)
	})
}

// statusRecorder is an http.ResponseWriter that stores the status of the
// response and the error code of an error response, both of which the logged
// middleware writes to the request log.
type statusRecorder struct {
	http.ResponseWriter
	status    int
	errorCode errorCode
}

func (recorder *statusRecorder) WriteHeader(status int) {
	recorder.status = status
	recorder.ResponseWriter.WriteHeader(status)
}
