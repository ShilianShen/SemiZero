# SemiZero

Explore exact real roots of functions with real algebraic parameters. The dark constructivist interface provides live formula previews, algorithm applicability checks, reasoning steps, and exact solution sets.

## Open the application

**Double-click `index.html` in the project root and open it in a current version of Chrome, Edge, Firefox, or Safari.**

The application is a portable, standalone HTML file. Styles, scripts, symbolic arithmetic, formula rendering, and fonts are embedded. No server, Python installation, or network connection is required. Calculations run in a browser Web Worker, which terminates after 8 seconds. Editing the input also cancels previous calculations.

Use the language selector in the header to choose English (`en-US`) or Simplified Chinese (`zh-CN`). The first visit follows a supported browser language, with English as the fallback. A manual selection is saved when the browser allows local storage. Switching languages preserves inputs, results, and expanded reasoning steps, and updates existing error messages. Formula syntax stays the same in both languages.

Open **Concepts and definitions** above the workspace for an introduction to variables and parameters, real algebraic numbers, semialgebraic sets and functions, domains, and zeros. Each definition includes an example and a reference to OpenStax, William Stein, or Daniel Plaumann. Definitions and examples work offline; external references require internet access. The definitions describe the broader mathematical concepts, while the scope section states what this prototype can solve.

## Input format

Enter the function, variable, real algebraic parameters, and domain separately. Input uses a restricted arithmetic grammar. LaTeX is used for previews, reasoning, and copying results.

```text
Function:   x^2 - a
Variable:   x
Parameters: a = sqrt(2)
Domain:     x >= 0
```

The result is the singleton set `{2^(1/4)}`, displayed as an exact radical expression with a decimal approximation.

- Arithmetic: `+ - * / ^ **`, parentheses, and integer powers from -8 to 8. Multiplication requires an explicit `*`. Intermediate polynomials may have degree at most 16; overly complex expressions are rejected.
- Parameters: one `name = expression` definition per line, with at most 6 parameters. Definitions may refer to earlier parameters. Rational numbers, square roots of nonnegative real algebraic constants, and their arithmetic combinations are supported. Decimals are treated as exact rational numbers.
- Domain: `R` or an empty field denotes all real numbers. Conditions such as `x >= 0 and x < 3` or `x = 2` are supported. Each condition has the variable on the left and a real algebraic constant on the right. Multiple conditions are intersected.
- Solving: the reduced numerator, denominator, and original divisor numerators must be univariate polynomials of degree at most two. All denominator restrictions from cancellation, nested division, and negative integer powers are preserved.
- An identically zero function returns its effective domain. Nonzero constants, negative discriminants, and empty domains return the empty set.

Algebrite performs symbolic simplification. BigInt rational interval bounds certify comparisons of algebraic numbers; floating-point tolerances do not decide roots or domain boundaries. If simplification or comparison cannot be completed, the solver reports an error rather than presenting an approximation as an exact conclusion. Decimals are only supplemental displays. Equivalent radical expressions may look different from those produced by the earlier Python implementation.

Variable radicals, piecewise functions, higher-degree solving, and general algebraic parameters specified by polynomials with isolating intervals are not supported yet. This prototype handles a restricted subclass of semialgebraic functions.

## Edit and rebuild

The `web/` directory contains maintainable source files. After editing, rebuild the standalone file with the Python standard library. No third-party Python dependencies are needed for this step.

```sh
python3 build_standalone.py
```

- `web/solver.js`: restricted arithmetic parser, symbolic polynomial arithmetic, quadratic solving, and certified boundary comparisons.
- `web/worker.js`: calculation thread entry point, embedded with the symbolic library during packaging.
- `web/app.js`, `web/style.css`, and `web/index.html`: interface and interaction source.
- `web/i18n.js`: locale detection and translation resources for interface text, solver errors, and reasoning. Translated resources use Unicode escapes in source and render normally in the application.
- `web/vendor/`: KaTeX 0.16.11, Algebrite 1.4.0, formula fonts, and MIT licenses. Licenses are also included in the standalone file.
- `index.html`: the deliverable, which can be copied to another directory or computer by itself.

Run standalone packaging and browser solver checks with Node.js:

```sh
node tests/test_standalone.cjs
```

The earlier `server.py`, `solver.py`, and Python tests are retained for reference. The standalone application does not use them or depend on SymPy.

