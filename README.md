# SemiZero

The project concerns zero conditions of semialgebraic mappings with real algebraic parameters. The browser input is a **univariate quantifier-free semialgebraic formula** `Psi(x)`. It computes the satisfying set `S = {x in R : Psi(x)}` directly.

The only free variable is `x`. Declared parameters are fixed real algebraic constants. Conditions are polynomial equalities or inequalities combined with `and`, `or`, and `not`. No output variable, output-zero substitution, separate variable declaration, or domain field is used.

The current implementation supports comparison polynomials of degree at most two. Higher-degree formulas remain outside the implemented subset.

## Open the application

Double-click `index.html` in a current version of Chrome, Edge, Firefox, or Safari.

Styles, scripts, symbolic arithmetic, formula rendering, and fonts are embedded. No server, Python installation, or network connection is required. Calculations run in a Web Worker and terminate after 8 seconds. Editing input cancels previous calculations.

The language selector supports English (`en-US`) and Simplified Chinese (`zh-CN`). Initial selection follows the browser preference, with English as the fallback. Manual selection is saved when local storage is available. Switching languages preserves the formula, parameters, result, and expanded steps.

**Concepts and definitions** provides bilingual explanations, formulas, and external references. Definitions work offline; external references require internet access.

## Formula input

```text
Formula:    x^2 - a = 0 and x >= 0
Parameters: a = sqrt(2)
```

The satisfying set is `{2^(1/4)}`. The application retains exact algebraic values and displays decimal approximations for finite sets.

Comparisons support `= == != < <= > >=`. Arithmetic and comparisons precede logical negation; logical precedence is `not`, then `and`, then `or`. Parentheses group conditions. Chained comparisons such as `-1 <= x <= 1` mean the conjunction of adjacent comparisons. Aliases include `&&`, `||`, `!`, and the usual Unicode logical and comparison symbols. The Boolean constants are `true` and `false`.

Examples, entered separately:

```text
x^2 - a = 0 and x >= 0
x^2 - 1 = 0 and x != 1
-1 <= x <= 1
x < 0 or x > 1
not(x^2 <= 1)
x^2 + 1 = 0
```

Only the first example requires a parameter definition, such as `a = sqrt(2)`. All restrictions on `x` belong in the formula.

## Supported formula class

- The only permitted free variable is `x`. All other symbols must be declared fixed parameters. Quantifiers such as `exists` and `forall` are rejected.
- Arithmetic supports explicit `+ - * / ^ **`, parentheses, and integer powers from -8 to 8. Variable powers must be nonnegative. Divisors must be constants. Use `*` for multiplication.
- Each comparison is normalized as a polynomial in `x` compared with zero. That polynomial must have degree at most two. Intermediate polynomials may have degree at most 16.
- Variable radicals and variable divisors are not accepted. An equivalent polynomial formula in `x` must be supplied.
- Define at most 6 parameters in order. Rational numbers, nonnegative real square roots, and their arithmetic combinations are supported. Decimals are exact rational numbers. `x`, `sqrt`, `and`, `or`, `not`, `true`, `false`, `exists`, and `forall` are reserved names.
- Formulas allow at most 2400 characters, 400 tokens, and 32 comparisons. An individual arithmetic expression allows at most 600 characters and 120 tokens.
- Results may be finite sets, intervals, unions of points and intervals, the entire real line, or the empty set.
- General real algebraic parameters specified by polynomials with isolating intervals are not implemented.

Algebrite performs symbolic simplification. BigInt rational interval bounds certify algebraic comparisons. The solver normalizes comparisons, computes their critical real roots, determines signs on the intervening intervals, and combines sets by intersection, union, and complement. Floating-point tolerances do not decide roots or interval boundaries. Unresolved computations report an error.

## Edit and rebuild

The `web/` directory contains source files. Rebuild with the Python standard library:

```sh
python3 build_standalone.py
```

- `web/solver.js`: arithmetic and logical parsers, polynomial comparisons, and interval set operations.
- `web/worker.js`: computation thread entry point, embedded with the symbolic library during packaging.
- `web/app.js`, `web/style.css`, and `web/index.html`: interface and interaction source.
- `web/i18n.js`: locale detection and translated messages, stored as Unicode escapes in source.
- `web/vendor/`: KaTeX 0.16.11, Algebrite 1.4.0, fonts, and MIT licenses. Licenses are embedded in the standalone file.
- `index.html`: the portable deliverable.

Run the standalone checks with Node.js:

```sh
node tests/test_standalone.cjs
```

The earlier Python implementation (`server.py`, `solver.py`, and its tests) is retained as a reference for the previous expression input mode. The current browser solver does not use that API or depend on SymPy. The server can still serve the browser source files.
