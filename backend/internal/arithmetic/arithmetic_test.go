package arithmetic_test

import (
	"errors"
	"regexp"
	"strings"
	"sync"
	"testing"

	"github.com/rengirengine/calculator/backend/internal/arithmetic"
)

func apply(t *testing.T, name string, operands ...string) (string, error) {
	t.Helper()
	operation, ok := arithmetic.Lookup(name)
	if !ok {
		t.Fatalf("there is no operation named %q", name)
	}
	return operation.Apply(operands...)
}

func TestApply(t *testing.T) {
	tests := []struct {
		operation string
		operands  []string
		want      string
	}{
		// Decimal fractions are exact. In float64 arithmetic, the sum of 0.1
		// and 0.2 is 0.30000000000000004.
		{operation: "add", operands: []string{"0.1", "0.2"}, want: "0.3"},
		{operation: "subtract", operands: []string{"0.3", "0.1"}, want: "0.2"},
		{operation: "subtract", operands: []string{"1", "0.9"}, want: "0.1"},
		{operation: "multiply", operands: []string{"1.1", "1.1"}, want: "1.21"},
		{operation: "multiply", operands: []string{"0.1", "3"}, want: "0.3"},
		{operation: "divide", operands: []string{"1", "8"}, want: "0.125"},

		// Integers above 2 to the power of 53 are exact, although float64
		// cannot represent all of them.
		{operation: "add", operands: []string{"9007199254740993", "1"}, want: "9007199254740994"},
		{operation: "multiply", operands: []string{"123456789", "987654321"}, want: "121932631112635269"},
		{operation: "power", operands: []string{"2", "64"}, want: "18446744073709551616"},

		// Results with more than 34 significant digits are rounded to 34.
		{operation: "divide", operands: []string{"1", "3"}, want: "0.3333333333333333333333333333333333"},
		{operation: "divide", operands: []string{"2", "3"}, want: "0.6666666666666666666666666666666667"},
		{operation: "sqrt", operands: []string{"2"}, want: "1.414213562373095048801688724209698"},
		{operation: "power", operands: []string{"2", "0.5"}, want: "1.414213562373095048801688724209698"},
		{operation: "add", operands: []string{"1E+6144", "1"}, want: "1E+6144"},

		// Results are written without trailing zeros. For zero, the result is
		// "0" regardless of the sign.
		{operation: "add", operands: []string{"1.10", "1.90"}, want: "3"},
		{operation: "divide", operands: []string{"6", "2"}, want: "3"},
		{operation: "divide", operands: []string{"1000", "1"}, want: "1000"},
		{operation: "subtract", operands: []string{"1.10", "1.10"}, want: "0"},
		{operation: "add", operands: []string{"-5", "5"}, want: "0"},
		{operation: "multiply", operands: []string{"0", "-1"}, want: "0"},
		{operation: "divide", operands: []string{"0", "-5"}, want: "0"},
		{operation: "sqrt", operands: []string{"-0"}, want: "0"},

		// The rows below contain negative operands or negative results.
		{operation: "subtract", operands: []string{"5", "8"}, want: "-3"},
		{operation: "multiply", operands: []string{"-4", "-2.5"}, want: "10"},
		{operation: "power", operands: []string{"-2", "3"}, want: "-8"},
		{operation: "power", operands: []string{"-2", "2"}, want: "4"},

		// The rows below contain powers and square roots.
		{operation: "power", operands: []string{"2", "10"}, want: "1024"},
		{operation: "power", operands: []string{"2", "-2"}, want: "0.25"},
		{operation: "power", operands: []string{"0", "2"}, want: "0"},
		{operation: "power", operands: []string{"0", "0.5"}, want: "0"},
		{operation: "power", operands: []string{"7", "0"}, want: "1"},
		{operation: "sqrt", operands: []string{"16"}, want: "4"},
		{operation: "sqrt", operands: []string{"0.25"}, want: "0.5"},
		{operation: "sqrt", operands: []string{"0"}, want: "0"},
		{operation: "sqrt", operands: []string{"1E-6143"}, want: "3.162277660168379331998893544432719E-3072"},

		// In the rows below, a base close to 1 is raised to a large whole
		// exponent. The expected results were calculated with the decimal
		// module of Python at a precision of 120 digits and then rounded to 34
		// digits.
		{operation: "power", operands: []string{"1.000000000000001", "9999999999999999"}, want: "22026.46579480658435816313180546605"},
		{operation: "power", operands: []string{"-1.000000000000000000000000000000001", "99999999999999999999999999999999"}, want: "-1.105170918075647624811707826490246"},
		{operation: "power", operands: []string{"0.9999999999999999999999999999999999", "1E+38"}, want: "1.135483865314736098540938875065681E-4343"},

		// percentage(a, b) is a percent of b.
		{operation: "percentage", operands: []string{"15", "240"}, want: "36"},
		{operation: "percentage", operands: []string{"10", "200"}, want: "20"},
		{operation: "percentage", operands: []string{"12.5", "80"}, want: "10"},
		{operation: "percentage", operands: []string{"50", "1"}, want: "0.5"},
		{operation: "percentage", operands: []string{"1E-6143", "1E+100"}, want: "1E-6045"},

		// Results whose absolute value is at least 1e-6 and less than 1e21 are
		// written in plain notation, whereas other results are written in
		// scientific notation.
		{operation: "multiply", operands: []string{"0.001", "0.001"}, want: "0.000001"},
		{operation: "multiply", operands: []string{"0.0001", "0.001"}, want: "1E-7"},
		{operation: "multiply", operands: []string{"0.00015", "0.001"}, want: "1.5E-7"},
		{operation: "power", operands: []string{"10", "20"}, want: "100000000000000000000"},
		{operation: "power", operands: []string{"10", "21"}, want: "1E+21"},
		{operation: "multiply", operands: []string{"1.5E+20", "1E+20"}, want: "1.5E+40"},
		{operation: "power", operands: []string{"10", "6144"}, want: "1E+6144"},

		// The accepted operand formats include a leading plus sign, a missing
		// digit before or after the decimal point, an exponent with a lowercase
		// or uppercase E, and leading zeros.
		{operation: "add", operands: []string{"+5", ".5"}, want: "5.5"},
		{operation: "add", operands: []string{"5.", "1e2"}, want: "105"},
		{operation: "add", operands: []string{"1E+2", "007"}, want: "107"},
		{operation: "add", operands: []string{"-0", "0.00"}, want: "0"},

		// Operands with more than 34 significant digits are rounded half to even
		// before the operation.
		{operation: "add", operands: []string{"1.00000000000000000000000000000000049", "0"}, want: "1"},
		{operation: "add", operands: []string{"1.0000000000000000000000000000000005", "0"}, want: "1"},
		{operation: "add", operands: []string{"1.0000000000000000000000000000000015", "0"}, want: "1.000000000000000000000000000000002"},
	}

	for _, test := range tests {
		t.Run(test.operation+"("+strings.Join(test.operands, ", ")+")", func(t *testing.T) {
			got, err := apply(t, test.operation, test.operands...)
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != test.want {
				t.Errorf("got %s, want %s", got, test.want)
			}
		})
	}
}

func TestApplyReturnsAnErrorWhenThereIsNoResult(t *testing.T) {
	tests := []struct {
		operation string
		operands  []string
		want      *arithmetic.Error
	}{
		{operation: "divide", operands: []string{"1", "0"}, want: arithmetic.ErrDivisionByZero},
		{operation: "divide", operands: []string{"-1", "0"}, want: arithmetic.ErrDivisionByZero},
		{operation: "divide", operands: []string{"0", "0"}, want: arithmetic.ErrDivisionByZero},
		{operation: "divide", operands: []string{"1", "-0.00"}, want: arithmetic.ErrDivisionByZero},
		{operation: "power", operands: []string{"0", "-1"}, want: arithmetic.ErrDivisionByZero},
		{operation: "power", operands: []string{"0", "-0.5"}, want: arithmetic.ErrDivisionByZero},

		{operation: "sqrt", operands: []string{"-1"}, want: arithmetic.ErrUndefinedResult},
		{operation: "sqrt", operands: []string{"-0.0001"}, want: arithmetic.ErrUndefinedResult},
		{operation: "power", operands: []string{"-8", "0.5"}, want: arithmetic.ErrUndefinedResult},
		{operation: "power", operands: []string{"0", "0"}, want: arithmetic.ErrUndefinedResult},

		{operation: "multiply", operands: []string{"9E+6144", "10"}, want: arithmetic.ErrOutOfRange},
		{operation: "add", operands: []string{"9.999999999999999999999999999999999E+6144", "1E+6144"}, want: arithmetic.ErrOutOfRange},
		{operation: "divide", operands: []string{"1E-6143", "1E+10"}, want: arithmetic.ErrOutOfRange},
		{operation: "power", operands: []string{"10", "6145"}, want: arithmetic.ErrOutOfRange},
		{operation: "power", operands: []string{"2", "1E+9"}, want: arithmetic.ErrOutOfRange},
		{operation: "power", operands: []string{"2", "-1E+9"}, want: arithmetic.ErrOutOfRange},
	}

	for _, test := range tests {
		t.Run(test.operation+"("+strings.Join(test.operands, ", ")+")", func(t *testing.T) {
			got, err := apply(t, test.operation, test.operands...)
			if !errors.Is(err, test.want) {
				t.Errorf("got %q, %v; want the error %q", got, err, test.want.Code)
			}
		})
	}
}

func TestApplyRejectsInvalidOperands(t *testing.T) {
	tests := []struct {
		operand string
		problem string
	}{
		{operand: "abc", problem: "is not a decimal number"},
		{operand: "", problem: "is not a decimal number"},
		{operand: " 1", problem: "is not a decimal number"},
		{operand: "1 ", problem: "is not a decimal number"},
		{operand: "1e", problem: "is not a decimal number"},
		{operand: "--1", problem: "is not a decimal number"},
		{operand: "1.2.3", problem: "is not a decimal number"},
		{operand: "1,5", problem: "is not a decimal number"},
		{operand: ".", problem: "is not a decimal number"},
		{operand: "0x10", problem: "is not a decimal number"},
		{operand: "1_000", problem: "is not a decimal number"},
		{operand: "Infinity", problem: "is not a decimal number"},
		{operand: "NaN", problem: "is not a decimal number"},
		{operand: "１２", problem: "is not a decimal number"},
		{operand: "null", problem: "is not a decimal number"},

		{operand: "1e7000", problem: "is too large or too small to work with"},
		{operand: "1e-7000", problem: "is too large or too small to work with"},
		{operand: "1e999999999", problem: "is too large or too small to work with"},
		{operand: "1e99999999999999999999", problem: "is too large or too small to work with"},
	}

	for _, test := range tests {
		t.Run(test.operand, func(t *testing.T) {
			_, err := apply(t, "add", "1", test.operand)

			var arithmeticError *arithmetic.Error
			if !errors.As(err, &arithmeticError) {
				t.Fatalf("got %v, want an *arithmetic.Error", err)
			}
			if arithmeticError.Code != arithmetic.ErrorCodeInvalidOperand {
				t.Errorf("code is %q, want %q", arithmeticError.Code, arithmetic.ErrorCodeInvalidOperand)
			}
			want := "Operand 2 " + test.problem
			if !strings.HasPrefix(arithmeticError.Message, want) {
				t.Errorf("message is %q, want it to start %q", arithmeticError.Message, want)
			}
		})
	}
}

func TestApplyRejectsTheWrongNumberOfOperands(t *testing.T) {
	tests := []struct {
		operation string
		operands  []string
		want      string
	}{
		{operation: "add", operands: nil, want: "add takes 2 operands, not 0."},
		{operation: "add", operands: []string{"1"}, want: "add takes 2 operands, not 1."},
		{operation: "add", operands: []string{"1", "2", "3"}, want: "add takes 2 operands, not 3."},
		{operation: "sqrt", operands: []string{"1", "2"}, want: "sqrt takes 1 operand, not 2."},
	}

	for _, test := range tests {
		_, err := apply(t, test.operation, test.operands...)

		var arithmeticError *arithmetic.Error
		if !errors.As(err, &arithmeticError) {
			t.Fatalf("%s%v: got %v, want an *arithmetic.Error", test.operation, test.operands, err)
		}
		if arithmeticError.Code != arithmetic.ErrorCodeWrongOperandCount || arithmeticError.Message != test.want {
			t.Errorf("%s%v: got %v, want %q", test.operation, test.operands, arithmeticError, test.want)
		}
	}
}

func TestOperations(t *testing.T) {
	var names []string
	for _, operation := range arithmetic.Operations() {
		names = append(names, operation.Name)

		found, ok := arithmetic.Lookup(operation.Name)
		if !ok || found.Name != operation.Name || found.Arity != operation.Arity {
			t.Errorf("Lookup(%q) = %+v, %t", operation.Name, found, ok)
		}
		if operation.Summary == "" {
			t.Errorf("%s has no summary", operation.Name)
		}
	}

	want := "add subtract multiply divide power sqrt percentage"
	if got := strings.Join(names, " "); got != want {
		t.Errorf("operations are %q, want %q", got, want)
	}
	if _, ok := arithmetic.Lookup("modulo"); ok {
		t.Error("Lookup found an operation that does not exist")
	}
}

func TestOperationsReturnsACopy(t *testing.T) {
	arithmetic.Operations()[0].Name = "renamed"
	if _, ok := arithmetic.Lookup("add"); !ok {
		t.Error("modifying the slice returned by Operations changed what Lookup finds")
	}
}

func TestErrorStringIsCodeAndMessage(t *testing.T) {
	want := "division_by_zero: Division by zero is undefined."
	if got := arithmetic.ErrDivisionByZero.Error(); got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

// Because all operations use the same apd.Context value, this test calls Apply
// from 64 goroutines at the same time. With the -race flag, it fails if one
// goroutine writes to memory that another goroutine uses.
func TestApplyIsSafeForConcurrentUse(t *testing.T) {
	var waitGroup sync.WaitGroup
	for range 64 {
		waitGroup.Go(func() {
			if got, err := apply(t, "divide", "1", "3"); err != nil || got != "0.3333333333333333333333333333333333" {
				t.Errorf("got %q, %v", got, err)
			}
			if _, err := apply(t, "divide", "1", "0"); !errors.Is(err, arithmetic.ErrDivisionByZero) {
				t.Errorf("got %v, want arithmetic.ErrDivisionByZero", err)
			}
		})
	}
	waitGroup.Wait()
}

// decimal matches the format of a result, which is an optional minus sign,
// digits, an optional fraction and an optional exponent with a plus or minus
// sign.
var decimal = regexp.MustCompile(`^-?\d+(\.\d+)?(E[+-]\d+)?$`)

// FuzzApply calls every operation with arbitrary strings as operands. Calls
// pass if they return an *arithmetic.Error, or a string in the decimal format
// that is itself a valid operand. The second condition is tested by adding 0 to
// the result, which must return the same string.
//
// Therefore, the test fails on a panic, on an error of another type and on a
// result such as "Infinity" or "NaN".
func FuzzApply(f *testing.F) {
	seeds := [][2]string{
		{"0.1", "0.2"}, {"1", "0"}, {"0", "0"}, {"0", "-1"}, {"-8", "0.5"}, {"2", "0.5"},
		{"9E+6144", "10"}, {"1E-6143", "1E+10"}, {"1.000000000000000000000000000000001", "9E+6144"},
		{"abc", ""}, {"Infinity", "NaN"}, {"1e999999999", "-0"},
	}
	for _, seed := range seeds {
		f.Add(seed[0], seed[1])
	}

	add, _ := arithmetic.Lookup("add")

	f.Fuzz(func(t *testing.T, first, second string) {
		for _, operation := range arithmetic.Operations() {
			result, err := operation.Apply([]string{first, second}[:operation.Arity]...)

			var arithmeticError *arithmetic.Error
			switch {
			case err != nil && !errors.As(err, &arithmeticError):
				t.Errorf("%s(%q, %q) failed with %v, which is not an *arithmetic.Error", operation.Name, first, second, err)
			case err == nil && !decimal.MatchString(result):
				t.Errorf("%s(%q, %q) = %q, which is not a decimal", operation.Name, first, second, result)
			case err == nil:
				if same, err := add.Apply(result, "0"); err != nil || same != result {
					message := "%s(%q, %q) = %q, but %q + 0 = %q, %v"
					t.Errorf(message, operation.Name, first, second, result, result, same, err)
				}
			}
		}
	})
}

func BenchmarkApply(b *testing.B) {
	const operandWith34Digits = "1.234567890123456789012345678901234"

	benchmarks := []struct {
		name      string
		operation string
		operands  []string
	}{
		{name: "add", operation: "add", operands: []string{operandWith34Digits, "9.876543210987654321098765432109876"}},
		{name: "multiply", operation: "multiply", operands: []string{operandWith34Digits, "9.876543210987654321098765432109876"}},
		{name: "divide", operation: "divide", operands: []string{"1", "3"}},
		{name: "sqrt", operation: "sqrt", operands: []string{"2"}},
		{name: "percentage", operation: "percentage", operands: []string{"15", "240"}},
		{name: "power/integer", operation: "power", operands: []string{"2", "64"}},
		{name: "power/fraction", operation: "power", operands: []string{"2", "0.5"}},
		// Of the extreme operands that were tried in manual tests, this input
		// was the slowest. It is a number with a large negative exponent raised
		// to a fractional power.
		{name: "power/worst", operation: "power", operands: []string{"1E-6143", "0.999999999"}},
	}

	for _, benchmark := range benchmarks {
		operation, _ := arithmetic.Lookup(benchmark.operation)
		b.Run(benchmark.name, func(b *testing.B) {
			for b.Loop() {
				if _, err := operation.Apply(benchmark.operands...); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}
