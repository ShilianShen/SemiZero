# SemiZero

SemiZero performs **quantifier elimination by Cylindrical Algebraic Decomposition (CAD)** for first-order formulas over the reals with fixed real algebraic parameters. Computation runs locally in a WebAssembly build of REDUCE/Redlog, using Hong projection, exact algebraic real-root isolation, lifting, quantified truth propagation, and solution-formula construction.

Free variables define a satisfying set in `R^n`. A formula with no free variables is a sentence and returns true or false. Variables are inferred from the formula; fixed parameters are defined separately.

## Open the application

Open `index.html` directly in a current desktop browser with WebAssembly and `DecompressionStream` support. JavaScript, the gzip-compressed CAD WebAssembly engine, formula rendering, fonts, and license notices are embedded. The file is approximately 9 MB. The engine is decompressed locally on its first use. No server, Python installation, or network connection is required. Source-mode assets are in `web/`; that directory requires an HTTP server because workers load local source assets.

Computations run in a reusable Web Worker. Successful runs retain the initialized CAD engine for subsequent queries. Input previews use a separate parser worker without loading WebAssembly. Editing an input cancels active computation; a computation exceeding 30 seconds is terminated. Canceled, failed, or inconclusive computations discard their worker, and the next query starts a fresh engine. The WebAssembly build reserves a 1 GiB linear address space, so this version targets desktop browsers. The binary is pinned by checksum in [the source-provenance note](web/vendor/REDUCE-SOURCE.md).

Repeated identical inputs can reuse successful results from a session-local LRU cache, limited to 4 entries and 2 MiB of serialized keys and results. Each returned result is cloned to keep the cache isolated from consumer changes. Oversized, failed, canceled, and inconclusive results are not cached. The cache is cleared when the page is hidden for navigation. Pure numeric simplification and LaTeX strings also use a worker-local LRU cache, limited to 256 entries and a 512 KiB string budget; algebraic dependency trees and exact sign certification remain separate.

English (`en-US`), Simplified Chinese (`zh-CN`), German (`de-DE`), Russian (`ru-RU`), and Japanese (`ja-JP`) are supported. The initial language follows the browser preference; manual selection is saved when local storage is available. Changing language preserves inputs, results, and the selected stage.

The input editor grows with multiline formulas up to a height limit. An empty parameter editor is collapsed when an example is selected. In the final stage, the main result is displayed with its equivalent quantifier-free formula available in a separate disclosure with its own LaTeX copy action. Display formulas and inline comparisons share the bundled KaTeX renderer. The numerical inspector typesets powers, fractions, products, comparison signs, and logical connectives; numeric variable subscripts are typeset as subscripts, while named identifiers keep their literal spelling. Scientific notation uses powers of ten, and CAD cell labels use native SVG subscripts and superscripts. Rendered markup uses a session-local LRU cache of at most 256 entries and 524288 string characters; oversized entries are not retained. Previously rendered elements are reused only while their content is unchanged. Long formulas allow line breaks at mathematical operators while preserving their symbols and grouping; horizontal scrolling remains available for indivisible expressions.

A horizontal navigation bar starts with **User input**, followed by the returned computation steps. Only the selected stage is displayed. Before calculation, later stages are disabled; after calculation, click a stage or use **Previous step** and **Next step**. Arrow keys, Home, and End also navigate the stage tabs. The final result is shown within **Quantifier elimination**. Switching stages renders only newly selected content. The recursive projection and lifting structure remains visible, while polynomial extraction formulas are always visible and centered in LaTeX equation environments, with extracted polynomials grouped in an equals-aligned block and no folding controls. Details in the other steps, including projection polynomials, sample data, and long formulas, render on demand. Returning to a stage reuses existing formula nodes; changing language updates step text without rendering the mathematics again. During a calculation, actual engine phases are shown and **Stop calculation** terminates the active worker. An incomplete run shows its reason and partial steps without presenting an unevaluated set as a computed result.

## Solution geometry

The numerical solution view appears within the **Quantifier elimination** computation step and is generated from the successful CAD result's structured quantifier-free formula. One free variable gives a number line; two give a plane view. For more variables, select two axes and fix the remaining coordinates to inspect a slice (initially at zero). This is a slice, not a projection. Closed sentences display their computed truth value within the **Truth evaluation** step. Visualizations appear only in the selected step; switching steps preserves view bounds, selected coordinates, cross-sections, and disclosure state.

Horizontal and vertical bounds are independent. Zoom, directional movement, and reset buttons navigate the view without recalculating CAD. Moving the pointer reads approximate coordinates. In two-dimensional views and higher-dimensional slices, a slider or a click on the plot selects a horizontal cross-section, linked to a separate number line. It uses the same computed formula and fixed slice coordinates; it does not eliminate another variable.

Within the solution view, **Signs and logical structure** inspects the computed quantifier-free formula at a selected point. A horizontal-coordinate slider and the linked cross-section select the point, with the remaining coordinates fixed by the slice controls. Clicking the plot updates both displayed coordinates. The inspector lists the sign of each comparison's left side minus its right side and shows the Boolean expression as a tree with numerical truth values. It uses the computed formula, whose comparisons can differ from those originally entered. It is not an exact membership test: values within a scaled floating-point tolerance of zero remain undetermined, and Boolean operations propagate that uncertainty. Opening the disclosure computes the inspection on demand; changing its point reuses the main drawing. Closed-sentence truth diagrams use the exact computed truth and do not need this numerical inspector.

Within the **Truth evaluation** step, **CAD cell table** shows the parent-child structure of all recorded cells at every coordinate level. A cell path such as `0,1,2` attaches to `0,1`; sibling order follows the backend trace. Levels follow the backend real-root isolation order: `(x)`, `(x,y)`, and so on. By default, levels are rows with `(x)`, `(x,y)`, and so on in the left row headers; parents span descendant columns below. **Transpose table** switches levels into columns, with parents spanning descendant rows to the right, and switches back without recalculation. Both layouts fill the available width and encode hierarchy rather than geometric size. The orientation is retained while switching steps, changing language, or computing a new formula. A lower-level cell lies in the cylinder over its parent, rather than being a subset in the same coordinate space. Hatched slots continue early-ended or unexpanded branches through the remaining levels; they are placeholders, not generated cells, and are excluded from per-level counts. Each recorded grid cell uses a red background when its propagated truth is false (excluded), and a green background otherwise (not excluded). In particular, a lower-level cell whose truth remains undetermined stays green while higher coordinates are considered. Green includes both true and undetermined cells; exact truth remains available in the selected-cell details and accessible labels. The table contains compact color blocks with interval formulas only when their rendered width and height fit the available space. Oversized formulas are hidden without resizing cells or showing clipped text; truth captions remain omitted. Resizing the table or loading mathematical fonts rechecks the fit. Hovering over a block or focusing it with the keyboard displays its exact interval in a separate preview box above the table. The preview stays visible while scrolling and does not change the row geometry. Clicking also focuses the block for touch access. Leaving a block clears the preview unless another block retains keyboard focus. Unrecorded placeholders display their missing-level status instead of borrowing the parent interval. Hatched placeholders remain neutral, and selection changes the outline while preserving the background. The interval or singleton describes only the new coordinate, using `-infinity` and `+infinity` for unbounded endpoints. Earlier coordinate conditions are inherited from the aligned parent cells. Boundaries retain their dependence on earlier coordinates; linear and quadratic roots use fractions or radicals, while higher-degree boundaries use `Root` indexed by variable and distinct real-root rank. Boundaries are exported only from stacks whose exhaustion was observed during the existing computation; incomplete stacks are explicitly labeled when exact bounds were not recorded. Sample-point isolating intervals are never used as cell bounds. Clicking any cell highlights its ancestry and displays exact sample data. The table opens on the first visit to truth evaluation and replaces the separate cell-truth listing; returning to the step preserves its disclosure state. Native buttons support keyboard activation.

Selecting a table cell displays its coordinate level, dimension, recorded child count, and exact sample-point data. Section cells retain their parent's dimension; sector cells increase it by one.

The table follows the backend's coordinate order, including auxiliary coordinates for algebraic constants. It shows the hierarchy of the returned partial CAD, not an enumeration of a full CAD. Unvisited cells are absent, and an early leaf does not certify that a complete stack was constructed. Isolating intervals describe sample points rather than full cell boundaries. Counts use `N_i^{recorded}` for the recorded cells at coordinate level `i`, and `N^{recorded}` for the recorded total across levels. They do not report a fully lifted CAD count. Each higher-level isolation step reports how many recorded base cells have children, how many ended early with known truth, and how many have no children and undetermined truth. Early termination is identified in the preview and cell details; final-coordinate cells are identified separately. No unvisited cells or full-decomposition totals are inferred from missing branches.

The view supports polynomial Boolean combinations after quantifier elimination, including formulas originating from alternating quantifiers and algebraic parameters. The bounds control the viewport only. Drawing uses floating-point polynomial root isolation and sampling along both axes; it can miss narrow regions, isolated points, and numerically ill-conditioned features. It is not a membership certificate. Exact formulas remain authoritative. Unsupported numerical operations, nonfinite arithmetic, or drawing resource limits disable the drawing without changing the exact result. Editing the formula clears the old view.

## Input and examples

The interface provides six examples in increasing levels. Selecting one fills the formula and clears the parameter field.

**Level 1: Univariate**

```text
(x-1)^2 * (x+2)^3 <= 0
```

**Level 2: Multivariate**

```text
(x^2+y^2 >= 1) and (x^2+y^2 <= 4)
```

**Level 3: Quantifier Elimination**

```text
exists y: (y^2+x^2 <= 1) and (y > x)
```

**Level 4: Quantifier Alternation**

```text
forall u: exists v: (u^2 <= 1) => (v^2 = x+y*u)
```

**Level 5: Polynomial Degeneration**

```text
exists z: (x*z+y = 0) and (z > 0)
```

**Level 6: Performance Stress Test**

```text
exists y_1: exists y_2: exists y_3:
    (y_1 = 2*x^2-1) and
    (y_2 = 2*y_1^2-1) and
    (y_3 = 2*y_2^2-1) and
    (y_3 = 0)
```

An algebraic-parameter example:

```text
Formula:    exists y: (y^2 = a and y >= 0 and y = x)
Parameters: a = sqrt(2)
```

The unique solution is the positive fourth root of 2. Exact algebraic constants are represented internally by uniquely constrained auxiliary variables. They are eliminated along with the user's bound variables. The resulting formula contains only the original free variables.

### Syntax and scope

- Comparisons: `= == != < <= > >=`. Chained comparisons mean conjunction of adjacent comparisons.
- Connectives: `not`, `and`, `or`, `->` (implication), `<->` (equivalence). Precedence, strongest first: arithmetic, comparisons, `not`, `and`, `or`, `->`, `<->`. Implication associates to the right. Boolean constants: `true`, `false`.
- Quantifiers: `exists y: (...)`, `forall y: (...)`, or lists such as `exists y,z: (...)`. A quantifier body extends to the end of the current parenthesized formula. Parenthesize the entire quantified expression to restrict its scope within a Boolean combination.
- Quantifiers can alternate and occur inside Boolean combinations. Inner bindings can shadow outer variable names. Each binding is renamed to a distinct internal symbol before it reaches the backend.
- Variable names have an ASCII-letter base and may include an underscore suffix. Digits must occur in that suffix: `y2` is invalid, while `y_2` and `y_{2}` denote the same variable and display as a subscript. Normalized names contain at most 24 letters, digits, or underscores. Names are case-sensitive. Undeclared names are variables. Declared parameters are constants and cannot be bound by quantifiers. Parameter names retain the ASCII-letter-first identifier syntax; numeric subscript aliases are normalized in their definitions and references as well.
- Arithmetic: explicit `+ - * / ^ **` and parentheses. Formula powers are integers from -32 to 32; negative powers and divisors require constant values. Use `*` for multiplication. `sqrt(...)` accepts constants only. Express variable roots and divisions by polynomial relations with quantified variables.
- Aliases include `=>` for implication, `&&`, `||`, `!`, and Unicode logical, comparison, and quantifier symbols.

### Parameter definitions

Define at most 6 constants in dependency order, one per line:

```text
a = sqrt(2)
b = a + 1
```

Rational arithmetic and real square roots are supported; decimal literals are exact rational numbers. Parameter arithmetic powers remain limited to -8 through 8. Definitions cannot refer to free variables or later definitions. Reserved names: `sqrt`, `and`, `or`, `not`, `true`, `false`, `exists`, `forall`.

The mathematical input class permits real algebraic constants. A parameter-editor syntax specifying an arbitrary defining polynomial and isolating interval is not yet implemented.

## CAD computation and trace

The bounded input parser produces a polynomial formula and unique variable identities. It serializes this structure as data for Redlog; raw user input is never executed as REDUCE code.

The exact backend prepares a prenex formula and builds a partial CAD. Projection uses Hong's operator. During lifting, root isolation takes place over algebraic samples of the lower-dimensional cells. Quantified truth propagates from inner scopes outward. Solution-formula construction returns an equivalent quantifier-free formula.

A sign-invariant CAD can require extra factors for polynomial-sign formula construction. When Redlog cannot construct a formula from the original projection signatures, SemiZero adds derivative factors and recomputes CAD, for at most three attempts. A result retaining quantifiers, auxiliary constants, or additional assumptions is rejected as unsolved.

The interface shows extracted polynomials, a recursive decomposition tree, cell truth values, and quantifier elimination. For coordinate order `x, y, z`, the recursive sequence is:

```text
Projection: eliminate z
    Projection: eliminate y
        Isolation: obtain x cells
    Lifting: restore y
    Isolation: obtain xy cells
Lifting: restore z
Isolation: obtain xyz cells
```

Projection nodes show the backend's actual projection factors. Isolation nodes show visited cell indices and exact sample-point data: defining polynomials and rational isolating intervals. Those intervals enclose the sample point, not the whole cell. Partial CAD can stop a branch once its truth is known. At most 64 visited sample rows per level are displayed, with an explicit notice when rows are omitted; the full exported trace remains in the result data.

See the [Redlog CAD documentation](https://www.redlog.eu/documentation/service.php?key=rlcad) and [QEPCAD explanation of projection and lifting](https://doc.sagemath.org/html/en/reference/interfaces/sage/interfaces/qepcad.html) for the underlying method.

### Limits and incomplete results

- Input: 2400 characters, 400 tokens, 32 comparisons, and 8 user variable bindings.
- Polynomial expansion in the input parser: degree at most 32 and 512 terms.
- Parameter definitions: 1200 characters total; 600 characters and 120 tokens per arithmetic expression; 12 characters per numeric literal.
- CAD: 16 coordinates including auxiliary constants, 256 projection factors, 4096 visited recursive cell calls across attempts, and 30 seconds.

Resource limits, initialization failures, or unsuccessful formula construction produce **Not computed**, never a false sentence or an empty set. Large formulas can exceed these limits because CAD has high worst-case complexity. After a successful CAD run, an already quantifier-free input is displayed in its compact form when that is shorter than the cell-based formula. Bounds on the same polynomial can be joined into a chained comparison, such as `1 <= x^2+y^2 <= 4`.

Multidimensional solution sets use Cartesian products when conjunctions separate into independent coordinate blocks. One-dimensional factors use exact intervals or finite sets when supported by the interval formatter; unconstrained coordinates become real-line factors, with consecutive such factors combined into a real coordinate space. For example, `x^2 <= 1 and y = y` gives `[-1, 1] × R`. Fixed real algebraic parameters remain exact coefficients when detecting independent blocks, including when different factors share a parameter. Coupled blocks retain set-builder notation, and correlated disjunctions remain together. Products preserve the original free-variable order; a coupled block includes intervening coordinates rather than silently reordering the tuple. This formatting uses the completed CAD result or a bounded exact representation of the already validated quantifier-free input and does not infer independence from samples.

Small quadratic outputs with two or three free variables also receive bounded simplification: opposite-sign branches can be combined into product inequalities, and globally implied constraints can replace a disjunction when CAD certifies equivalence. Independent propositions are checked in batches to reduce engine round trips. Redundant constraints are removed only after another exact check; mutually redundant conditions are never deleted together without rechecking the remaining formula. Each run allows at most 20 propositions and stops proposing batches after 1.5 seconds; each proposition allows 3 coordinates, 64 projection factors, and 256 visited cells. Uncertified candidates are discarded. These are general rules over polynomial expressions, independent of example labels or variable names; they do not guarantee a shortest formula. The original CAD formula remains in `quantifierFreeSource`, and the certified candidate is available as `simplifiedSource`. Compact interval formatting is applied only when supported by the separate exact formatter.

## Source and verification

```sh
python3 build_standalone.py
node tests/test_standalone.cjs
node tests/test_source.cjs
node tests/test_cad.cjs
node tests/test_worker_client.cjs
node tests/test_simplify.cjs
node tests/test_steps.cjs
node tests/test_visuals.cjs
node tests/test_cell_tree.cjs
node tests/test_math.cjs
```

`test_source.cjs` checks the source page asset paths and runs both source workers, including the actual CAD engine, with local assets and network access disabled. `test_standalone.cjs` checks the parser, compact formatter, formulas, translations, packaging, lightweight preview, and an isolated CAD worker. `test_cad.cjs` exercises the actual shipped WebAssembly engine, with network access disabled, including coupled comparisons, alternating quantifiers, higher degrees, algebraic constants, degeneracy, recursive trace order, resource failure, and equivalence checks on emitted formulas and simplifications. `test_worker_client.cjs` checks worker reuse, preview isolation, cancellation, timeout, failure recovery, bounded result caching, real progress messages, cleanup, and offline integration with the shipped engine. `test_simplify.cjs` checks sign merging against exhaustive sign assignments, zero boundaries, batch budgets, dependent constraint removal, and rejection or budget fallback behavior. `test_steps.cjs` checks horizontal stage navigation, one visible stage, input-first ordering, keyboard controls, lazy rendering, node reuse, locale updates, copy actions, multiline input, progress, stop, and incomplete-result states through the app's actual event handlers using a minimal DOM. `test_cell_tree.cjs` verifies parent paths, aligned table spans, unlifted placeholders, section/sector dimensions, all 4096 recorded cells, branch navigation, keyboard activation, exact sample rendering, zoom, locale preservation, and invalid-data recovery. `test_math.cjs` verifies mathematical symbols and grouping, inline term rendering, numeric subscripts and literal names, SVG scripts, scientific notation, bounded markup caching, and recovery after formula content is cleared.

- `web/index.html`: source-mode browser entry point.
- `web/ui/`: application flow, translations, mathematical rendering, solution plots, and the CAD cell table.
- `web/engine/`: bounded formula parser, CAD bridge, Redlog program, and certified simplification.
- `web/workers/`: preview and computation worker entry points, plus worker lifecycle management.
- `web/styles/`: application styles.
- `web/vendor/`: pinned third-party runtimes, fonts, licenses, and provenance; kept together for reproducibility.
- `tests/`: browser application, numerical display, worker, and standalone regression tests.
- `legacy/`: earlier Python solver, reference HTTP API, its requirements, and its tests.
- `build_standalone.py`: bundles the browser source into the root `index.html`.
- `index.html`: generated offline application, retained in Git for direct use.

The earlier Python implementation is retained in `legacy/`. It is independent of the browser CAD engine and uses an older input format. To run its reference tests or HTTP API from the repository root:

```sh
python3 -m pip install -r legacy/requirements.txt
python3 -m unittest discover -s legacy/tests
python3 -m legacy.server --port 8000
```

For browser source mode alone, serve the browser directory without installing the reference Python dependencies:

```sh
python3 -m http.server 8000 --directory web
```

The current browser computes through its own worker and does not use the reference API or depend on SymPy.
