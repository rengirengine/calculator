// Package arithmetic implements the arithmetic operations of the calculator.
//
// Operands and results are decimal numbers in strings, such as "-0.5" and
// "1.5E+40". Calculations are performed with the parameters of the IEEE 754
// decimal128 format, which are 34 significant digits, exponents from -6143 to
// 6144 and rounding half to even. Because this format represents decimal
// fractions exactly, the sum of 0.1 and 0.2 is exactly 0.3. Results are rounded
// only if they have more than 34 significant digits.
package arithmetic

import (
	"fmt"
	"regexp"
	"slices"

	"github.com/cockroachdb/apd/v3"
)

// decimal128 is the apd.Context for all operations. The same value is safe to
// use in concurrent requests because apd does not modify a Context.
//
// With DefaultTraps, operations return an error if the result would be
// Infinity, NaN or a subnormal number.
var decimal128 = apd.Context{
	Precision:   34,
	MaxExponent: 6144,
	MinExponent: -6143,
	Rounding:    apd.RoundHalfEven,
	Traps:       apd.DefaultTraps,
}

// Operation is one arithmetic operation of the calculator.
type Operation struct {
	Name    string // the name in the API path, such as "add"
	Arity   int    // the number of operands
	Summary string // a description of the result, with the operands named a and b
	compute func(result *apd.Decimal, operands []*apd.Decimal) (apd.Condition, error)
}

// operations contains all operations of the calculator. Adding an operation
// requires one new element in this slice. Package api does not have to change,
// because it reads this slice both to find the operation of a request and to
// list the operations.
var operations = []Operation{
	binary("add", "a + b", decimal128.Add),
	binary("subtract", "a − b", decimal128.Sub),
	binary("multiply", "a × b", decimal128.Mul),
	binary("divide", "a ÷ b", decimal128.Quo),
	binary("power", "a raised to the power b", power),
	unary("sqrt", "the square root of a", decimal128.Sqrt),
	binary("percentage", "a percent of b", percentage),
}

// Operations returns a copy of the list of all operations.
func Operations() []Operation {
	return slices.Clone(operations)
}

// Lookup returns the operation with the given name. The second result is false
// if the name is unknown.
func Lookup(name string) (Operation, bool) {
	index := slices.IndexFunc(operations, func(operation Operation) bool {
		return operation.Name == name
	})
	if index < 0 {
		return Operation{}, false
	}
	return operations[index], true
}

// Apply calculates the operation for the given operands and returns the
// result as a decimal string.
//
// Every error that Apply returns is an *Error. Apply returns one if the number
// of operands is not equal to Arity, if an operand is not a decimal number or
// is outside the decimal128 range, or if the result is undefined or out of
// range, as in a division by zero.
func (operation Operation) Apply(operands ...string) (string, error) {
	if len(operands) != operation.Arity {
		message := fmt.Sprintf("%s takes %s, not %d.", operation.Name, plural(operation.Arity, "operand"), len(operands))
		return "", &Error{Code: ErrorCodeWrongOperandCount, Message: message}
	}

	numbers := make([]*apd.Decimal, len(operands))
	for index, text := range operands {
		number, problem := parse(text)
		if problem != "" {
			message := fmt.Sprintf("Operand %d %s: %q.", index+1, problem, text)
			return "", &Error{Code: ErrorCodeInvalidOperand, Message: message}
		}
		numbers[index] = number
	}

	result := new(apd.Decimal)
	if condition, err := operation.compute(result, numbers); err != nil {
		return "", errorFor(condition)
	}
	return format(result), nil
}

func unary(
	name string,
	summary string,
	calculate func(result, operand *apd.Decimal) (apd.Condition, error),
) Operation {
	return Operation{
		Name:    name,
		Arity:   1,
		Summary: summary,
		compute: func(result *apd.Decimal, operands []*apd.Decimal) (apd.Condition, error) {
			return calculate(result, operands[0])
		},
	}
}

func binary(
	name string,
	summary string,
	calculate func(result, left, right *apd.Decimal) (apd.Condition, error),
) Operation {
	return Operation{
		Name:    name,
		Arity:   2,
		Summary: summary,
		compute: func(result *apd.Decimal, operands []*apd.Decimal) (apd.Condition, error) {
			return calculate(result, operands[0], operands[1])
		},
	}
}

// doublePrecision is decimal128 with twice the precision, which is 68
// significant digits.
var doublePrecision = decimal128.WithPrecision(2 * decimal128.Precision)

// power calculates base raised to the power exponent.
func power(result, base, exponent *apd.Decimal) (apd.Condition, error) {
	// Zero raised to a negative power is a division by zero, for which apd
	// would return Infinity without setting a condition.
	if base.IsZero() && exponent.Sign() < 0 {
		return apd.DivisionByZero.GoError(decimal128.Traps)
	}
	// The power is calculated with doublePrecision and then rounded to 34
	// digits. The apd library calculates powers with 10 more digits than the
	// precision of the context. However, it multiplies repeatedly for the whole
	// part of the exponent, which increases the rounding error of the product
	// in proportion to the exponent. With decimal128, the result of
	// 1.000000000000001 raised to 9999999999999999 was wrong from the 29th
	// digit onward. With doublePrecision, the error is smaller than one unit in
	// the 34th digit for all exponents below 1.5E+38. For larger exponents, the
	// result is within the decimal128 range only if the base is 1 or -1.
	if condition, err := doublePrecision.Pow(result, base, exponent); err != nil {
		return condition, err
	}
	return decimal128.Round(result, result)
}

// percentage calculates the given percent of amount, which is percent times
// amount divided by 100.
func percentage(result, percent, amount *apd.Decimal) (apd.Condition, error) {
	fraction := new(apd.Decimal).Set(percent)
	// Subtracting 2 from the exponent divides the percent by 100 without
	// rounding. Therefore, the multiplication by amount is the only step that
	// can round the result.
	fraction.Exponent -= 2
	return decimal128.Mul(result, fraction, amount)
}

// operandSyntax matches the accepted format of an operand, which is an optional
// sign, followed by digits with an optional decimal point ("12", "12.", "12.5",
// ".5") and an optional exponent ("e10", "E-3"). It does not match "Infinity"
// or "NaN", which the apd parser would accept.
var operandSyntax = regexp.MustCompile(`^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$`)

// parse converts an operand string to a number. If the string is not a valid
// operand, parse returns nil and a description of the problem, which Apply
// inserts after "Operand 1 " in the error message.
//
// Operands with more than 34 significant digits are rounded to 34 digits. The
// rounding limits the running time of a request, because the duration of an apd
// operation increases with the number of digits in its operands.
func parse(text string) (*apd.Decimal, string) {
	if !operandSyntax.MatchString(text) {
		return nil, "is not a decimal number"
	}
	// When err is nil, the condition flags are set only for expected changes,
	// such as the rounding to 34 digits. Therefore, the flags are ignored.
	number, _, err := decimal128.NewFromString(text)
	if err != nil {
		return nil, "is too large or too small to work with"
	}
	return number, ""
}

// format converts a result to a string. It removes trailing zeros and writes
// zero as "0", regardless of its sign and exponent.
//
// Numbers whose absolute value is at least 0.000001 and less than 1e21 are
// written in plain notation, such as "0.125" or "18446744073709551616". Other
// numbers are written in scientific notation, such as "1.5E+40" or "1E-7".
// Number.prototype.toString in JavaScript uses the same two limits.
func format(number *apd.Decimal) string {
	if number.IsZero() {
		return "0"
	}
	number.Reduce(number)
	// magnitude is the power of ten of the first significant digit, which is
	// 2 for 150 and -3 for 0.0015.
	magnitude := int64(number.Exponent) + number.NumDigits() - 1
	if magnitude < -6 || magnitude > 20 {
		return number.Text('E')
	}
	return number.Text('f')
}

// plural returns count followed by noun, with an "s" appended unless count
// is 1, as in "1 operand" and "2 operands".
func plural(count int, noun string) string {
	if count == 1 {
		return "1 " + noun
	}
	return fmt.Sprintf("%d %ss", count, noun)
}
