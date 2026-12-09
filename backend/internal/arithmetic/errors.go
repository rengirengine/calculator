package arithmetic

import "github.com/cockroachdb/apd/v3"

// ErrorCode is the fixed identifier of an Error, which programs compare
// instead of the message.
type ErrorCode string

// The values of ErrorCode are the codes of the errors that Apply returns.
const (
	ErrorCodeWrongOperandCount ErrorCode = "wrong_operand_count"
	ErrorCodeInvalidOperand    ErrorCode = "invalid_operand"
	ErrorCodeDivisionByZero    ErrorCode = "division_by_zero"
	ErrorCodeUndefinedResult   ErrorCode = "undefined_result"
	ErrorCodeOutOfRange        ErrorCode = "out_of_range"
)

// Error is the error type that Apply returns. The API sends its Code and its
// Message, which is an English sentence for the user, in the body of a 422
// response.
type Error struct {
	Code    ErrorCode
	Message string
}

// Error returns the code followed by a colon, a space and the message.
func (arithmeticError *Error) Error() string {
	return string(arithmeticError.Code) + ": " + arithmeticError.Message
}

// ErrDivisionByZero, ErrUndefinedResult and ErrOutOfRange are the errors that
// Apply returns when the operands are valid numbers but the result is undefined
// or out of range.
var (
	ErrDivisionByZero = &Error{
		Code:    ErrorCodeDivisionByZero,
		Message: "Division by zero is undefined.",
	}
	ErrUndefinedResult = &Error{
		Code:    ErrorCodeUndefinedResult,
		Message: "The result is not a real number.",
	}
	ErrOutOfRange = &Error{
		Code:    ErrorCodeOutOfRange,
		Message: "The result is too large or too small to represent.",
	}
)

// errorFor returns the Error for the condition flags that apd set in a
// failed operation.
func errorFor(condition apd.Condition) *Error {
	switch {
	// DivisionByZero is set for a nonzero number divided by 0, whereas
	// DivisionUndefined is set for 0 divided by 0.
	case condition.DivisionByZero(), condition.DivisionUndefined():
		return ErrDivisionByZero
	// InvalidOperation is set for the square root of -1 and for 0 raised to the
	// power 0.
	case condition.InvalidOperation():
		return ErrUndefinedResult
	// Overflow, underflow and subnormal results are out of range.
	default:
		return ErrOutOfRange
	}
}
