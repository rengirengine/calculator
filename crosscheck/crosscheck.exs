# This script sends calculations with random operands to the calculator API and
# checks the results with a second implementation of decimal arithmetic. The API
# calculates in Go with the cockroachdb/apd library, whereas the script uses the
# Decimal library for Elixir, which is an independent implementation.
#
# For add, subtract, multiply, percentage and power, the script calculates the
# same operation with Decimal and compares the two results. Decimal is
# configured with the parameters of the API, which are 34 significant digits and
# rounding half to even.
#
# For divide and sqrt, the script tests the mathematical condition for a
# correctly rounded result, which requires only exact multiplication. Decimal is
# not the reference for these two operations, because Decimal.div does not
# always round the last digit correctly. For example, the quotient of
# 74270361.77876417 divided by 48337472128.9 that Decimal.div returns ends in
# 966088. However, the exact quotient has the digits 9660885449 at that
# position. Therefore, the correctly rounded quotient ends in 966089. Both the
# API and the decimal module of Python return this result.
#
# `make crosscheck` starts a server and runs this script. The script can also be
# run with a server that is already running, as in this command.
#
#   API_URL=http://localhost:8080 elixir crosscheck/crosscheck.exs
#
# The environment variable API_URL contains the address of the server, which is
# http://localhost:8080 by default. RUNS is the number of random inputs per
# property, which is 100 by default.
#
# On its first run, the script downloads the three libraries below from hex.pm.

Mix.install([
  {:req, "~> 0.5"},
  {:stream_data, "~> 1.1"},
  {:decimal, "~> 2.3"}
])

Application.put_env(:stream_data, :max_runs, String.to_integer(System.get_env("RUNS", "100")))

ExUnit.start()

defmodule CalculatorAPI do
  @moduledoc "Sends calculation requests to the calculator API."

  @api_url System.get_env("API_URL", "http://localhost:8080")

  @doc """
  Requests `operation` for `operands`, which are decimal strings.

  Returns `{:ok, result}` with the result as a `Decimal`, or `{:error, code}`
  with the error code of the API response, such as `"division_by_zero"`.
  """
  @spec calculate(String.t(), [String.t()]) :: {:ok, Decimal.t()} | {:error, String.t()}
  def calculate(operation, operands) do
    response =
      Req.post!("#{@api_url}/api/v1/operations/#{operation}",
        json: %{operands: operands},
        retry: false
      )

    case response do
      %{status: 200, body: %{"result" => result}} -> {:ok, Decimal.new(result)}
      %{body: %{"error" => %{"code" => code}}} -> {:error, code}
    end
  end
end

defmodule CrosscheckTest do
  use ExUnit.Case, async: true
  use ExUnitProperties

  # Sets Decimal to the arithmetic parameters of the API, which are 34
  # significant digits and rounding half to even. Because Decimal stores the
  # parameters per process, they are set before every test, which ExUnit runs in
  # a separate process.
  setup do
    Decimal.Context.set(%Decimal.Context{precision: 34, rounding: :half_even})
    :ok
  end

  # Generates a decimal number as a string, such as "-12.5" or "7e-12". The
  # numbers have at most 18 digits before the decimal point, at most 12 digits
  # after it and an exponent from -20 to 20. With these limits, operands do not
  # have more than 34 digits. Therefore, the API does not round them. Results
  # also remain within the exponent limits of the API, which are -6143 and
  # 6144. Decimal does not have such limits and returns a number where the API
  # returns an error.
  defp decimal do
    gen all sign <- member_of(["", "-"]),
            whole <- string(?0..?9, min_length: 1, max_length: 18),
            fraction <- string(?0..?9, max_length: 12),
            exponent <- one_of([constant(nil), integer(-20..20)]) do
      sign <> whole <> fraction_suffix(fraction) <> exponent_suffix(exponent)
    end
  end

  defp fraction_suffix("") do
    ""
  end

  defp fraction_suffix(fraction) do
    "." <> fraction
  end

  defp exponent_suffix(nil) do
    ""
  end

  defp exponent_suffix(exponent) do
    "e#{exponent}"
  end

  defp nonzero do
    filter(decimal(), fn text -> not Decimal.equal?(Decimal.new(text), 0) end)
  end

  defp positive do
    map(nonzero(), fn text -> String.trim_leading(text, "-") end)
  end

  # Rounds a number to 34 significant digits, as the API does with operands.
  defp rounded(text) do
    Decimal.add(Decimal.new(text), 0)
  end

  # Returns half of one unit of the 34th significant digit of a number. For
  # 1.414213562373095048801688724209698, which has 34 digits, it returns 5e-34.
  defp half_unit(%Decimal{coef: coefficient, exp: exponent}) do
    digit_count = coefficient |> Integer.digits() |> length()
    %Decimal{coef: 5, exp: exponent + digit_count - 35}
  end

  defp assert_equal(expected, {:ok, actual}, description) do
    assert Decimal.equal?(expected, actual),
           "#{description}: the API returned #{actual}, Decimal calculated #{expected}"
  end

  property "add, subtract and multiply return the same results as Decimal" do
    check all left <- decimal(), right <- decimal() do
      for {operation, calculate} <- [
            {"add", &Decimal.add/2},
            {"subtract", &Decimal.sub/2},
            {"multiply", &Decimal.mult/2}
          ] do
        expected = calculate.(rounded(left), rounded(right))
        actual = CalculatorAPI.calculate(operation, [left, right])
        assert_equal(expected, actual, "#{operation}(#{left}, #{right})")
      end
    end
  end

  # The quotient q of a divided by b is correctly rounded to 34 digits if the
  # difference between q and the exact quotient is at most half a unit of the
  # 34th digit of q. After both sides are multiplied by the absolute value of b,
  # the condition is that the absolute value of the difference between q times b
  # and a is at most the absolute value of b times half a unit. The test
  # calculates both sides with a precision of 120 digits, which is enough to
  # avoid rounding for the generated operands.
  property "divide returns the quotient correctly rounded to 34 digits" do
    check all dividend <- decimal(), divisor <- nonzero() do
      {:ok, quotient} = CalculatorAPI.calculate("divide", [dividend, divisor])

      Decimal.Context.with(%Decimal.Context{precision: 120}, fn ->
        dividend = Decimal.new(dividend)
        divisor = Decimal.new(divisor)
        error = Decimal.abs(Decimal.sub(Decimal.mult(quotient, divisor), dividend))
        limit = Decimal.mult(Decimal.abs(divisor), half_unit(quotient))

        assert Decimal.compare(error, limit) != :gt,
               "divide(#{dividend}, #{divisor}): the API returned #{quotient}, which is not the nearest 34-digit number"
      end)
    end
  end

  property "percentage(a, b) equals a × b ÷ 100 calculated by Decimal" do
    check all percent <- decimal(), amount <- decimal() do
      # Subtracting 2 from the exponent divides the number by 100 exactly.
      fraction = %{rounded(percent) | exp: rounded(percent).exp - 2}
      expected = Decimal.mult(fraction, rounded(amount))
      actual = CalculatorAPI.calculate("percentage", [percent, amount])
      assert_equal(expected, actual, "percentage(#{percent}, #{amount})")
    end
  end

  # Because Decimal does not have a power function, the test calculates the
  # expected result by repeated multiplication. With a base of at most 4 digits
  # and an exponent from 0 to 8, the exact result has at most 32 digits, which
  # Decimal calculates without rounding.
  property "power with a small whole exponent equals repeated multiplication" do
    check all base <- integer(-9999..9999),
              exponent <- integer(0..8),
              not (base == 0 and exponent == 0) do
      factors = List.duplicate(Decimal.new(base), exponent)
      expected = Enum.reduce(factors, Decimal.new(1), &Decimal.mult/2)
      actual = CalculatorAPI.calculate("power", ["#{base}", "#{exponent}"])
      assert_equal(expected, actual, "power(#{base}, #{exponent})")
    end
  end

  # The root r of x is correctly rounded to 34 digits if the difference between
  # r and the exact root is at most half a unit of the 34th digit of r. After
  # squaring, the condition is that x is at least the square of the difference
  # between r and half a unit, and at most the square of their sum.
  property "sqrt returns the root correctly rounded to 34 digits" do
    check all radicand <- positive() do
      {:ok, root} = CalculatorAPI.calculate("sqrt", [radicand])

      Decimal.Context.with(%Decimal.Context{precision: 120}, fn ->
        radicand = Decimal.new(radicand)
        below = Decimal.sub(root, half_unit(root))
        above = Decimal.add(root, half_unit(root))

        assert Decimal.compare(Decimal.mult(below, below), radicand) != :gt and
                 Decimal.compare(Decimal.mult(above, above), radicand) != :lt,
               "sqrt(#{radicand}): the API returned #{root}, which is not the nearest 34-digit number"
      end)
    end
  end

  property "add and multiply return the same result when the operands are swapped" do
    check all left <- decimal(), right <- decimal(), operation <- member_of(["add", "multiply"]) do
      assert CalculatorAPI.calculate(operation, [left, right]) ==
               CalculatorAPI.calculate(operation, [right, left])
    end
  end

  property "dividing any number by zero is an error" do
    check all dividend <- decimal(), zero <- member_of(["0", "-0", "0.000", "0e5"]) do
      assert CalculatorAPI.calculate("divide", [dividend, zero]) == {:error, "division_by_zero"}
    end
  end

  property "the square root of a negative number is an error" do
    check all number <- positive() do
      assert CalculatorAPI.calculate("sqrt", ["-" <> number]) == {:error, "undefined_result"}
    end
  end

  property "text that is not a decimal number is rejected" do
    check all text <- string(:printable, max_length: 12),
              not Regex.match?(~r/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/, text) do
      assert CalculatorAPI.calculate("add", [text, "1"]) == {:error, "invalid_operand"}
    end
  end
end
