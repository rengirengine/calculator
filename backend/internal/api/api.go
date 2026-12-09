// Package api implements the HTTP API of the calculator.
//
//	GET  /api/v1/operations         lists the operations with their operand counts
//	POST /api/v1/operations/{name}  calculates one operation
//	GET  /healthz                   returns 200 while the server is running
//
// The request body of a calculation contains the operands as a JSON array,
// whereas the response body contains the result as a string.
//
//	POST /api/v1/operations/add   {"operands": ["0.1", "0.2"]}
//	200                           {"result": "0.3"}
//
// All error responses contain a fixed identifier in "code", which client
// programs compare, and an English sentence for the user in "message".
//
//	{"error": {"code": "division_by_zero", "message": "Division by zero is undefined."}}
//
// The status code of an error response depends on the cause of the error.
//
//	400  the body is not a JSON object of the form {"operands": [...]}
//	404  the operation or the path does not exist
//	405  the HTTP method is not allowed for the path
//	413  the body is larger than 4096 bytes
//	422  an operand is invalid, or the result is undefined or out of range
//	500  the server has a bug
package api

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/rengirengine/calculator/backend/internal/arithmetic"
)

// New returns the HTTP handler for all routes of the server. The handler
// converts a panic into a 500 response and logs all requests except successful
// health checks.
//
// webApp serves all paths other than /healthz and the paths under /api/. If
// webApp is nil, the response for these paths is a 404. Command calculator
// passes a file server for the built web app. In that case, the browser does
// not require CORS headers, because the web app and the API have the same
// origin.
func New(log *slog.Logger, webApp http.Handler) http.Handler {
	serveMux := http.NewServeMux()
	route(serveMux, http.MethodGet, "/healthz", health)
	route(serveMux, http.MethodGet, "/api/v1/operations", listOperations)
	route(serveMux, http.MethodPost, "/api/v1/operations/{name}", calculate)
	serveMux.HandleFunc("/api/", notFound)

	if webApp == nil {
		webApp = http.HandlerFunc(notFound)
	}
	serveMux.Handle("/", webApp)

	return logged(log, recovered(log, serveMux))
}

// route registers handler for the given method and path. It registers the path
// a second time without the method, so that requests with any other method
// match the second pattern, whose handler sends a 405 response with a JSON
// body. With the first pattern alone, ServeMux would send a 405 response with a
// plain-text body.
func route(serveMux *http.ServeMux, method string, path string, handler http.HandlerFunc) {
	serveMux.HandleFunc(method+" "+path, handler)
	serveMux.HandleFunc(path, methodNotAllowed(method))
}

// health writes the response to GET /healthz, which is the path that the
// Kubernetes liveness and readiness probes request.
func health(writer http.ResponseWriter, _ *http.Request) {
	respond(writer, http.StatusOK, healthResponse{Status: "ok"})
}

func listOperations(writer http.ResponseWriter, _ *http.Request) {
	var descriptions []operationDescription
	for _, operation := range arithmetic.Operations() {
		description := operationDescription{
			Name:     operation.Name,
			Operands: operation.Arity,
			Summary:  operation.Summary,
		}
		descriptions = append(descriptions, description)
	}
	respond(writer, http.StatusOK, operationsResponse{Operations: descriptions})
}

func calculate(writer http.ResponseWriter, request *http.Request) {
	name := request.PathValue("name")
	operation, ok := arithmetic.Lookup(name)
	if !ok {
		message := fmt.Sprintf("There is no operation named %q. GET /api/v1/operations lists them.", name)
		fail(writer, http.StatusNotFound, errorCodeUnknownOperation, message)
		return
	}

	operands, err := readOperands(writer, request)
	if err != nil {
		failDecoding(writer, err)
		return
	}

	result, err := operation.Apply(operands...)
	if err != nil {
		failCalculation(writer, err)
		return
	}
	respond(writer, http.StatusOK, resultResponse{Result: result})
}

// failDecoding writes the error response for an error returned by readOperands.
// The status is 413 if the body is larger than maximumBodyBytes. For all other
// errors, the status is 400.
func failDecoding(writer http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		message := fmt.Sprintf("The request body is limited to %d bytes.", tooLarge.Limit)
		fail(writer, http.StatusRequestEntityTooLarge, errorCodePayloadTooLarge, message)
		return
	}
	message := `The request body must be a JSON object such as {"operands": ["1.5", "2"]}.`
	fail(writer, http.StatusBadRequest, errorCodeInvalidRequest, message)
}

// failCalculation writes the error response for an error returned by
// Operation.Apply. For an *arithmetic.Error, the response has the status 422
// and contains the code and the message of the error. Since Apply is documented
// to return only that type, other errors are bugs, for which the status is 500.
func failCalculation(writer http.ResponseWriter, err error) {
	var arithmeticError *arithmetic.Error
	if !errors.As(err, &arithmeticError) {
		failInternal(writer)
		return
	}
	code := errorCode(arithmeticError.Code)
	fail(writer, http.StatusUnprocessableEntity, code, arithmeticError.Message)
}

func failInternal(writer http.ResponseWriter) {
	fail(writer, http.StatusInternalServerError, errorCodeInternalError, "Something went wrong on our side.")
}

func notFound(writer http.ResponseWriter, request *http.Request) {
	message := fmt.Sprintf("There is nothing at %s.", request.URL.Path)
	fail(writer, http.StatusNotFound, errorCodeNotFound, message)
}

// methodNotAllowed returns a handler that responds with 405 and writes the
// allowed methods to the Allow header. For GET, the header is "GET, HEAD",
// because ServeMux also routes HEAD requests to a GET handler.
func methodNotAllowed(method string) http.HandlerFunc {
	allowedMethods := method
	if method == http.MethodGet {
		allowedMethods = method + ", " + http.MethodHead
	}
	return func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("Allow", allowedMethods)
		message := fmt.Sprintf("%s is not allowed here; use %s.", request.Method, allowedMethods)
		fail(writer, http.StatusMethodNotAllowed, errorCodeMethodNotAllowed, message)
	}
}
