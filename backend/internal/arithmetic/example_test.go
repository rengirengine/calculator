package arithmetic_test

import (
	"fmt"

	"github.com/rengirengine/calculator/backend/internal/arithmetic"
)

func ExampleOperation_Apply() {
	// The second results are ignored because both operations exist and the
	// operands of the first two calls are valid.
	add, _ := arithmetic.Lookup("add")
	sum, _ := add.Apply("0.1", "0.2")
	fmt.Println(sum)

	divide, _ := arithmetic.Lookup("divide")
	third, _ := divide.Apply("1", "3")
	fmt.Println(third)

	_, err := divide.Apply("1", "0")
	fmt.Println(err)

	// Output:
	// 0.3
	// 0.3333333333333333333333333333333333
	// division_by_zero: Division by zero is undefined.
}
