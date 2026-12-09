package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
)

// maximumBodyBytes is the maximum size of a request body. For comparison, the
// body of a request with two operands of 34 digits has about 100 bytes.
const maximumBodyBytes = 4 << 10

// calculationRequest is the body of POST /api/v1/operations/{name}.
type calculationRequest struct {
	Operands decodedOperands `json:"operands"`
}

// decodedOperands is the decoded "operands" array of a calculation request.
//
// Elements can be JSON strings ("0.1") or JSON numbers (0.1). In both cases,
// UnmarshalJSON stores the characters of the number as a Go string instead of
// converting them to float64, which has a precision of about 17 significant
// decimal digits.
//
// Elements of any other JSON type are stored as their JSON text, such as "null"
// or "true", which package arithmetic rejects as operands. In that case, the
// response is a 422 whose message contains the position of the invalid operand.
// If decoding failed instead, the response would be a 400 without that
// position.
type decodedOperands []string

func (operands *decodedOperands) UnmarshalJSON(data []byte) error {
	// For a JSON null, the slice remains nil according to the convention of
	// encoding/json for UnmarshalJSON. readOperands returns an error for a nil
	// slice.
	if string(data) == "null" {
		return nil
	}
	var elements []json.RawMessage
	if err := json.Unmarshal(data, &elements); err != nil {
		return fmt.Errorf("decoding the operands array: %w", err)
	}
	*operands = make(decodedOperands, len(elements))
	for index, element := range elements {
		(*operands)[index] = string(element)
		if element[0] == '"' {
			if err := json.Unmarshal(element, &(*operands)[index]); err != nil {
				return fmt.Errorf("decoding operand %d: %w", index+1, err)
			}
		}
	}
	return nil
}

// readOperands returns the "operands" array of the request body, which must
// be a JSON object of the form {"operands": [...]}.
//
// It returns an error if the body is larger than maximumBodyBytes, is not valid
// JSON, does not have an "operands" array, has any other field or contains more
// data after the first JSON value.
func readOperands(writer http.ResponseWriter, request *http.Request) ([]string, error) {
	decoder := json.NewDecoder(http.MaxBytesReader(writer, request.Body, maximumBodyBytes))
	decoder.DisallowUnknownFields()
	var body calculationRequest
	if err := decoder.Decode(&body); err != nil {
		return nil, fmt.Errorf("decoding the request body: %w", err)
	}
	if body.Operands == nil {
		return nil, errors.New(`the request body has no "operands" array`)
	}
	if err := decoder.Decode(new(struct{})); !errors.Is(err, io.EOF) {
		return nil, errors.New("the request body has data after the JSON object")
	}
	return body.Operands, nil
}

// healthResponse is the body of the response to GET /healthz.
type healthResponse struct {
	Status string `json:"status"`
}

// operationsResponse is the body of the response to GET /api/v1/operations.
type operationsResponse struct {
	Operations []operationDescription `json:"operations"`
}

// operationDescription is one element of the "operations" array. Operands is
// the number of operands of the operation.
type operationDescription struct {
	Name     string `json:"name"`
	Operands int    `json:"operands"`
	Summary  string `json:"summary"`
}

// resultResponse is the body of the response to a successful calculation.
type resultResponse struct {
	Result string `json:"result"`
}

// errorResponse is the body of every error response.
type errorResponse struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    errorCode `json:"code"`
	Message string    `json:"message"`
}

// errorCode is the value of the "code" field of an error response. For a failed
// calculation, the value is the code of the arithmetic.Error. All other error
// responses contain one of the constants below.
type errorCode string

const (
	errorCodeInvalidRequest   errorCode = "invalid_request"
	errorCodePayloadTooLarge  errorCode = "payload_too_large"
	errorCodeUnknownOperation errorCode = "unknown_operation"
	errorCodeNotFound         errorCode = "not_found"
	errorCodeMethodNotAllowed errorCode = "method_not_allowed"
	errorCodeInternalError    errorCode = "internal_error"
)

// respond writes body as JSON with the given status.
func respond(writer http.ResponseWriter, status int, body any) {
	writer.Header().Set("Content-Type", "application/json")
	writer.WriteHeader(status)
	// For the response types in this file, Encode returns an error only if
	// writing to the connection fails. The error is ignored because the server
	// cannot send a response in that case.
	_ = json.NewEncoder(writer).Encode(body)
}

// fail writes an errorResponse with the given status, code and message.
func fail(writer http.ResponseWriter, status int, code errorCode, message string) {
	// The code is stored in the statusRecorder, from which the logged
	// middleware writes it to the request log.
	if recorder, ok := writer.(*statusRecorder); ok {
		recorder.errorCode = code
	}
	response := errorResponse{
		Error: errorDetail{Code: code, Message: message},
	}
	respond(writer, status, response)
}
