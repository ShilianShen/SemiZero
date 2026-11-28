# SemiZero

SemiZero accepts **first-order formulas over real closed fields with fixed real algebraic parameters**. A formula may have several free variables and nested existential or universal quantifiers. All variables range over the reals.

With free variables `x1, ..., xn`, the result is the satisfying set in `R^n`. With no free variables, the formula is a sentence and the result is a truth value. The browser infers free variables from the formula; fixed parameter constants are defined separately.

The current computation engine handles **separable quadratic comparisons**. General coupled polynomial formulas can be entered and parsed, but general quantifier elimination is not implemented. Such formulas are explicitly marked **Not computed**. The displayed set definition in that state is the original problem, not an evaluated solution.

## Open the application

Open `index.html` directly in a browser. Scripts, symbolic arithmetic, formula rendering, fonts, and licenses are embedded. No server, Python installation, or network connection is required. Calculations run in a Web Worker and terminate after 8 seconds. Editing the input cancels previous calculations.

The language selector supports English (`en-US`) and Simplified Chinese (`zh-CN`). Initial selection follows the browser preference, with English as the fallback. Manual selection is saved when local storage is available. Switching languages preserves inputs, results, and expanded steps.

**Concepts and definitions** provides bilingual explanations, formulas, and external references. Definitions work offline; external references require internet access.

## Formula input

```text
Formula:    x^2 <= a and y >= 0
Parameters: a = sqrt(2)
```

Here `x` and `y` are free variables, while `a` is a fixed constant. The satisfying set is the Cartesian product `[-2^(1/4), 2^(1/4)] x [0, infinity)`.

Other examples:

```text
x^2 - a = 0 and x >= 0
exists t: (t^2 = a)
forall t: (t^2 >= 0)
forall x: exists y: ((x = 0) <-> (y = 0))
exists y: (y^2 = x)
x^2 + y^2 <= 1
```

The last two examples are valid input but require computation beyond the implemented subset. They produce **Not computed**, not false or an empty set.

### Syntax and binding

- Comparisons: `= == != < <= > >=`. Chained comparisons mean conjunction of adjacent comparisons.
- Connectives: `not`, `and`, `or`, `->` (implication), `<->` (equivalence). Precedence, from strongest to weakest: arithmetic, comparisons, `not`, `and`, `or`, `->`, `<->`. Implication associates to the right. Boolean constants: `true`, `false`.
- Quantifiers: `exists y: (...)`, `forall y: (...)`, and lists such as `exists y,z: (...)`. The body extends to the end of the current parenthesized formula. Use `(exists y: (...)) and ...` to restrict its scope. A colon can be omitted when the body starts with a parenthesis.
- Quantifiers can alternate and occur inside Boolean combinations. Inner bindings can shadow outer variable names. Each binding has its own identity. A variable can occur freely outside a quantifier that binds the same name.
- Identifiers begin with an ASCII letter and contain up to 24 letters, digits, or underscores. Names are case-sensitive. An undeclared identifier is a variable. A name defined in the parameter field denotes a constant and cannot be bound by a quantifier.
- Arithmetic: explicit `+ - * / ^ **` and parentheses. Use `*` for multiplication. Powers must be constant integers from -8 to 8; negative powers require constant bases. Divisors must be nonzero constants. `sqrt(...)` accepts constant arguments only. Variable roots or divisions must be expressed as polynomial relations, with additional quantified variables as needed.
- Aliases: `&&`, `||`, `!`, and Unicode logical, comparison, and quantifier symbols.

For the mathematical input class and its relation to quantifier elimination, see [Boege: Quantifier elimination and projection](https://tboege.de/teaching/real-aalto/real-3.pdf). Quantifier elimination for real closed fields makes definable sets semialgebraic; the existence of a general algorithm does not imply that it is implemented here.

### Algebraic parameters

Define at most 6 constants in dependency order, one per line:

```text
a = sqrt(2)
b = a + 1
```

Rational arithmetic and real square roots are implemented. Decimal literals denote exact rational numbers. Parameter definitions cannot refer to variables or later definitions. Reserved names are `sqrt`, `and`, `or`, `not`, `true`, `false`, `exists`, and `forall`.

The mathematical contract permits real algebraic constants. General constants specified by a polynomial and an isolating interval are not yet implemented in the parameter editor.

## Implemented computation

After parameter substitution and polynomial normalization, each comparison must depend on at most one variable, with degree at most two. Different comparisons may involve different variables. All supported Boolean connectives and real quantifiers can combine these comparisons.

The solver computes exact critical roots for each variable and partitions each real coordinate into points and open intervals. Polynomial signs are constant on these cells. It evaluates Boolean operations on the resulting products and evaluates quantifiers by disjunction or conjunction across the quantified coordinate. Adjacent compatible products are merged for display. Free coordinates remain in the result; sentences yield true or false.

The interface presents six stages, each with its computed intermediate values and an execution status:

1. **Extract polynomials.** Substitute constants and normalize comparisons as `p_i` compared with zero, preserving logical structure and lexical bindings.
2. **Project by variable.** Display the coordinate order and polynomial families at successive dimensions. In the implemented separable case, removing a coordinate introduces no mixed-variable projection factors. General CAD projection is not implemented; one-dimensional inputs need no projection.
3. **Isolate real roots.** Enumerate exact linear and quadratic roots and certify disjoint rational intervals containing one distinct root each. This is not a general higher-degree root isolation algorithm.
4. **Lift by variable.** Build coordinate point/interval cells, display their exact sample points and cumulative product counts, and construct the products. Separable roots are independent of lower-coordinate samples.
5. **Determine truth values.** Display the truth vector for every comparison in the corresponding coordinate's cell order.
6. **Eliminate quantifiers.** Evaluate logical structure and propagate quantified truth from inner scopes outward. Merge true free-variable cells and explicitly construct an equivalent quantifier-free formula. The result also includes the satisfying set or sentence truth value. With no quantifiers, this stage evaluates and reconstructs the Boolean formula.

Completed stages, unnecessary stages, blocked stages, and stages not reached are distinguished. For example, a coupled comparison stops at projection; a higher-degree comparison stops at root isolation. An unevaluated formula is never presented as a successful quantifier elimination result.

In a full projection-lifting CAD implementation, root isolation also occurs during lifting after specialization at lower-dimensional sample points; the six display stages are an explanatory organization. See the [Redlog CAD documentation](https://www.redlog.eu/documentation/service.php?key=rlcad) for the general projection, lifting, and formula-construction scheme. The present engine implements only the separable quadratic case.

Algebrite performs symbolic simplification. BigInt rational interval bounds certify algebraic signs. Floating-point tolerances do not decide roots, boundaries, or truth values. Unresolved algebraic comparisons report an error.

Limits:

- Formula: 2400 characters, 400 tokens, 32 comparisons, and 8 distinct variable bindings, including free variables.
- Polynomial expansion: degree at most 32 and at most 512 terms. Individual input powers are limited as above.
- Computation: at most 4096 coordinate product cells. Explicit multidimensional results: at most 128 merged products.
- Parameter definitions: 1200 characters total; each arithmetic expression allows 600 characters and 120 tokens. Numeric literals allow at most 12 characters.

Coupled comparisons, higher-degree comparisons, or cell limits produce **Not computed**. Syntax errors and unsupported term operations produce input errors. These states are separate from a computed empty set or a false sentence.

## Edit and rebuild

The `web/` directory contains source files. Rebuild with the Python standard library:

```sh
python3 build_standalone.py
node tests/test_standalone.cjs
```

- `web/solver.js`: constant arithmetic, scoped first-order parser, sparse multivariate polynomials, and exact cell evaluation.
- `web/worker.js`: computation thread entry point, embedded with the symbolic library during packaging.
- `web/app.js`, `web/style.css`, and `web/index.html`: interface and interaction source.
- `web/i18n.js`: locale detection and translated messages, stored as Unicode escapes in source.
- `web/vendor/`: KaTeX 0.16.11, Algebrite 1.4.0, fonts, and MIT licenses.
- `index.html`: the portable deliverable.

The earlier Python implementation (`server.py`, `solver.py`, and its tests) is retained as a reference for the previous expression input mode. The browser solver does not use that API or depend on SymPy. The server can still serve the browser source files.
