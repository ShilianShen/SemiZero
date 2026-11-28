# SemiZero

Zero finding for semialgebraic mappings with real algebraic parameters. The standalone browser application accepts a logical formula describing a graph, substitutes zero for the output, and computes the resulting real solution set.

For fixed real algebraic parameters `a`, the general setting is a semialgebraic mapping `F_a: D_a -> R^m`, with `D_a` a semialgebraic subset of `R^n`. All output components must vanish at a zero. See [Plaumann, section 6](https://wwwold.mathematik.tu-dortmund.de/~dplauman/notes/rag-ihp.pdf#page=13) for the mapping definition.

The current input uses one real input variable `x` and one real output variable `y`. A graph formula `Phi(x, y)` yields the zero fiber `Z = {x in R : Phi(x, 0)}`. If the supplied relation is a mapping graph, this is its zero set. This version does not certify graph single-valuedness; it computes the zero fiber of the relation as supplied.

## Open the application

Double-click `index.html` in the project root and open it in a current version of Chrome, Edge, Firefox, or Safari.

Styles, scripts, symbolic arithmetic, formula rendering, and fonts are embedded. No server, Python installation, or network connection is required. Calculations run in a Web Worker and terminate after 8 seconds. Editing input cancels previous calculations.

The header language selector supports English (`en-US`) and Simplified Chinese (`zh-CN`). The initial language follows the browser preference, with English as the fallback. Manual selection is saved when local storage is available. Switching languages preserves the formula, parameters, result, and expanded steps, and updates existing error messages.

The **Concepts and definitions** panel provides bilingual explanations, formulas, and external references. Definitions work offline; external references require internet access.

## Graph formula input

Only the formula and optional parameter definitions are entered. The input variable is fixed as `x`, the output as `y`. Input restrictions belong in the formula; there is no separate variable or domain declaration.

```text
Formula:    y = x^2 - a and x >= 0
Parameters: a = sqrt(2)
```

Setting `y = 0` gives `x^2 - sqrt(2) = 0 and x >= 0`. The zero fiber is the singleton `{2^(1/4)}`.

Comparisons support `= == != < <= > >=`. Combine them with `and`, `or`, `not`, and parentheses. Arithmetic and comparisons are evaluated before logical negation; logical precedence is `not`, then `and`, then `or`. Chained comparisons such as `-1 <= x <= 1` mean the conjunction of adjacent comparisons. The aliases `&&`, `||`, `!`, and the usual Unicode logical and comparison symbols are also accepted. The Boolean constants are `true` and `false`.

Examples:

```text
# A polynomial graph, with a defined in the parameter field
y = x^2 - a and x >= 0

# A rational graph, with its excluded input in the same formula
(x-1)*y = x^2-1 and x != 1

# A square-root graph specified without a variable radical
y^2 = x and y >= 0

# A piecewise graph
(y = x and x >= 0) or (y = -x and x < 0)

# An interval of zeros
y = 0 and -1 <= x <= 1

# A disconnected zero fiber
y = 0 and not(x^2 <= 1)
```

Comments in this documentation are explanatory; `#` comments are not part of the input grammar. Parameter definitions go in the parameter field, one per line.

## Supported formula class

- Formulas are quantifier-free and may use only `x`, `y`, and declared parameters.
- Arithmetic supports explicit `+ - * / ^ **`, parentheses, and integer powers from -8 to 8. Variable powers must be nonnegative. Divisors must be constants. Use `*` for multiplication.
- Each comparison is evaluated at `y = 0`. Its difference polynomial in `x` must then have degree at most two. Intermediate polynomials may have degree at most 16.
- Variable radicals and variable denominators must be encoded using polynomial relations. For example, write `x*y = 1` for the reciprocal graph, or `y^2 = x and y >= 0` for the square-root graph. This preserves their restrictions without a separate domain field.
- Define at most 6 parameters in order. Rational numbers, nonnegative real square roots, and their arithmetic combinations are supported. Decimals are exact rational numbers. `x`, `y`, `sqrt`, `and`, `or`, `not`, `true`, and `false` are reserved names.
- Formulas allow at most 2400 characters, 400 tokens, and 32 comparisons. An individual arithmetic expression allows at most 600 characters and 120 tokens.
- Results may be finite sets, intervals, unions, the entire real line, or the empty set. Decimal approximations are supplemental displays for finite sets.
- Quantifiers, additional variables, vector-valued outputs, general graph single-valuedness checks, and parameters specified by polynomials with isolating intervals are not implemented.

Algebrite performs symbolic simplification. BigInt rational interval bounds certify algebraic comparisons. The solver finds the critical real roots of each comparison polynomial, determines signs on the intervening intervals, and combines sets by intersection, union, and complement. Floating-point tolerances do not decide roots or interval boundaries. Unresolved computations report an error.

## Edit and rebuild

The `web/` directory contains source files. Rebuild the standalone artifact using the Python standard library:

```sh
python3 build_standalone.py
```

- `web/solver.js`: arithmetic and logical parsers, exact polynomial comparisons, and interval set operations.
- `web/worker.js`: computation thread entry point, embedded with the symbolic library during packaging.
- `web/app.js`, `web/style.css`, and `web/index.html`: interface and interaction source.
- `web/i18n.js`: locale detection and translations for interface text, errors, and reasoning. Translated resources use Unicode escapes in source.
- `web/vendor/`: KaTeX 0.16.11, Algebrite 1.4.0, fonts, and MIT licenses. The standalone file includes the licenses.
- `index.html`: the portable deliverable.

Run the standalone checks with Node.js:

```sh
node tests/test_standalone.cjs
```

The earlier Python implementation (`server.py`, `solver.py`, and its tests) is retained as a reference for the previous expression input mode. The current browser solver does not use that API or depend on SymPy. The server can still serve the browser source files.
