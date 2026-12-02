# Reference

[Back to the project overview](../README.md). Commands below run from the repository root.

SemiZero performs **quantifier elimination by Cylindrical Algebraic Decomposition (CAD)** for first-order formulas over the reals with fixed real algebraic parameters. Computation runs locally in a WebAssembly build of REDUCE/Redlog, using Hong projection, exact algebraic real-root isolation, lifting, quantified truth propagation, and solution-formula construction.

Free variables define a satisfying set in `R^n`. A formula with no free variables is a sentence and returns true or false. Variables are inferred from the formula; fixed constants are written directly in it, for example `x^2 <= sqrt(2)`.


## Mathematical setting

For fixed real algebraic parameters $\mathbf a$, consider a semialgebraic mapping

$$
F_{\mathbf a}:D_{\mathbf a}\subseteq\mathbb R^n\longrightarrow\mathbb R^m.
$$

Its zero set is defined by the zero vector in the target space:

$$
Z_{\mathbf a}=\{\mathbf x\in D_{\mathbf a}:F_{\mathbf a}(\mathbf x)=\mathbf 0_m\}.
$$

The implemented browser input is a first-order formula $\Phi(\mathbf x;\mathbf a)$ over real closed fields. A scalar equation $f(\mathbf x;\mathbf a)=0$ is one supported case. Polynomial inequalities, Boolean connectives, and scoped real quantifiers describe further semialgebraic sets. Multiple scalar equalities can express the component conditions of a vector-valued zero set. The browser takes a formula rather than a mapping declaration; domain restrictions belong inside that formula.

## Open the application

Open `index.html` directly in a current desktop browser with WebAssembly and `DecompressionStream` support. JavaScript, the gzip-compressed CAD WebAssembly engine, formula rendering, fonts, and license notices are embedded. The file is approximately 7.8 MB. Scripts and WebAssembly use gzip compression with an HTML-safe Base85 encoding. The interface is unpacked at startup; parser and solver scripts are unpacked inside their workers when needed. The engine is decompressed locally on its first calculation. No server, Python installation, or network connection is required. Source-mode assets are in `web/`; that directory requires an HTTP server because workers load local source assets.

Computations run in a reusable Web Worker. Successful runs retain the initialized CAD engine for subsequent queries. Input previews use a separate parser worker without loading WebAssembly. Editing an input cancels active computation; a computation exceeding 30 seconds is terminated. Canceled, failed, or inconclusive computations discard their worker, and the next query starts a fresh engine. The WebAssembly build reserves a 1 GiB linear address space, so this version targets desktop browsers. The binary is pinned by checksum in [the source-provenance note](../web/vendor/REDUCE-SOURCE.md).

Repeated identical inputs can reuse successful results from a session-local LRU cache, limited to 4 entries and 2 MiB of serialized keys and results. Each returned result is cloned to keep the cache isolated from consumer changes. Oversized, failed, canceled, and inconclusive results are not cached. The cache is cleared when the page is hidden for navigation. Pure numeric simplification and LaTeX strings also use a worker-local LRU cache, limited to 256 entries and a 512 KiB string budget; algebraic dependency trees and exact sign certification remain separate.

English (`en-US`), Simplified Chinese (`zh-CN`), German (`de-DE`), Russian (`ru-RU`), and Japanese (`ja-JP`) are supported. The initial language follows the browser preference; manual selection is saved when local storage is available. Changing language preserves inputs, results, and the selected stage.

The input editor grows with multiline formulas up to a height limit. In the final stage, the main result is displayed with its equivalent quantifier-free formula available in a separate disclosure with its own LaTeX copy action. Display formulas and inline comparisons share the bundled KaTeX renderer. Numeric variable subscripts are typeset as subscripts, while named identifiers keep their literal spelling. Scientific notation uses powers of ten, and CAD cell labels use native SVG subscripts and superscripts. Rendered markup uses a session-local LRU cache of at most 256 entries and 524288 string characters; oversized entries are not retained. Previously rendered elements are reused only while their content is unchanged. Long formulas allow line breaks at mathematical operators while preserving their symbols and grouping; horizontal scrolling remains available for indivisible expressions.

A horizontal navigation bar starts with **User input**, followed by the returned computation steps. Only the selected stage is displayed. Before calculation, later stages are disabled; after calculation, click a stage or use **Previous step** and **Next step**. Arrow keys, Home, and End also navigate the stage tabs. The final result is shown within **Quantifier elimination**. Switching stages renders only newly selected content. The recursive projection and lifting structure remains visible, while polynomial extraction formulas are always visible and centered in LaTeX equation environments, with extracted polynomials grouped in an equals-aligned block and no folding controls. Details in the other steps, including projection polynomials, sample data, and long formulas, render on demand. Returning to a stage reuses existing formula nodes; changing language updates step text without rendering the mathematics again. During a calculation, actual engine phases are shown and **Stop calculation** terminates the active worker. An incomplete run shows its reason and partial steps without presenting an unevaluated set as a computed result.

## Wiki

The **Wiki** view provides the mathematical setting, concept definitions, and a dependency graph leading to CAD. In the graph, `A -> B` means that B depends on A. The dependency graph serves as navigation for the 25 concept articles, with one node per article. The graph spans the full content width, with search above it. A selected article opens in a nonmodal floating card near its node. Placement adapts to the viewport to avoid covering the selected node, and long cards scroll internally. Close the card with its close button or Escape; closing restores focus to the node. The card follows its node while it remains in view. Search highlights matching nodes by title or description, ranking title matches first; Enter opens the best match and moves keyboard focus to its card. Confirming text with an input method does not trigger navigation. Direct topic URLs open the card and bring its node into view, including when the graph loads asynchronously. The graph is initialized only when the Wiki is opened. Selecting a node opens its article and highlights the same node; article links and browser history also update the highlight. Nodes support mouse clicks and the Enter and Space keys. Concept articles link to their prerequisites and dependents. The complete graph scales to the content width and expands to its natural aspect ratio, without zoom controls or an internal scroll area. Its SVG and article content are embedded in the standalone file. The diagram follows the page's light or dark theme, including manual theme changes. Articles, graph labels, navigation, search messages, and accessibility labels follow the selected interface language. Search matches both localized and English terminology, and language changes preserve the selected article, search query, and computation state. The header button switches between the Wiki and Algorithm views without resetting computation state; topic URLs use `#wiki/topic` fragments and support browser history.

## Solution geometry

The numerical solution view appears within the **Quantifier elimination** computation step and is generated from the successful CAD result's structured quantifier-free formula. One free variable automatically gives a number line, and two automatically select the two variables as horizontal and vertical axes. For more than two free variables, the user selects two different coordinates before a plot is drawn. For more than two variables, the remaining coordinates have editable fixed values, initially zero, defining a two-dimensional slice rather than a projection. Closed sentences display their exact truth value without a geometry panel. Switching steps or languages preserves selected axes, fixed coordinates, and view bounds.

Horizontal and vertical view bounds are fitted automatically from computed sample certificates and numerical boundary searches, with padding around detected features. These are viewport estimates, not certified global extrema; unbounded sets receive a finite viewing window. Axis or fixed-coordinate changes refit the view, while manual bound edits and language or step changes preserve the current window. Reset restores the fitted bounds. Zoom and directional movement navigate without recalculating CAD. The solution view contains only the computed set and its coordinate controls. The CAD cell table remains within **Truth evaluation**. Refined sample points are reused for each solver result, and up to 16 fitted viewports are cached per result. Unchanged geometry reuses one completed drawing with a combined 1 MiB string budget, including during language changes; axes, bounds, and fixed-coordinate values are part of the reuse key. Incomplete numerical sample refinements are omitted from fitting hints.

Within the **Truth evaluation** step, **CAD cell table** shows the parent-child structure of all recorded cells at every coordinate level. A cell path such as `0,1,2` attaches to `0,1`; sibling order follows the backend trace. Levels follow the backend real-root isolation order: `(x)`, `(x,y)`, and so on. By default, levels are rows with `(x)`, `(x,y)`, and so on in the left row headers; parents span descendant columns below. **Transpose table** switches levels into columns, with parents spanning descendant rows to the right, and switches back without recalculation. Both layouts fill the available width and encode hierarchy rather than geometric size. The orientation is retained while switching steps, changing language, or computing a new formula. A lower-level cell lies in the cylinder over its parent, rather than being a subset in the same coordinate space. Hatched slots continue early-ended or unexpanded branches through the remaining levels; they are placeholders, not generated cells, and are excluded from per-level counts. Each recorded grid cell uses a red background when its propagated truth is false (excluded), and a green background otherwise (not excluded). In particular, a lower-level cell whose truth remains undetermined stays green while higher coordinates are considered. Green includes both true and undetermined cells; exact truth remains available in the selected-cell details and accessible labels. The table contains compact color blocks with interval formulas only when their rendered width and height fit the available space. Oversized formulas are hidden without resizing cells or showing clipped text; truth captions remain omitted. Resizing the table or loading mathematical fonts rechecks the fit. Hovering over a block or focusing it with the keyboard displays its exact interval in a separate preview box above the table. The preview stays visible while scrolling and does not change the row geometry. Clicking also focuses the block for touch access. Leaving a block clears the preview unless another block retains keyboard focus. Unrecorded placeholders display their missing-level status instead of borrowing the parent interval. Hatched placeholders remain neutral, and selection changes the outline while preserving the background. The interval or singleton describes only the new coordinate, using `-infinity` and `+infinity` for unbounded endpoints. Earlier coordinate conditions are inherited from the aligned parent cells. Boundaries retain their dependence on earlier coordinates; linear and quadratic roots use fractions or radicals, while higher-degree boundaries use `Root` indexed by variable and distinct real-root rank. Boundaries are exported only from stacks whose exhaustion was observed during the existing computation; incomplete stacks are explicitly labeled when exact bounds were not recorded. Sample-point isolating intervals are never used as cell bounds. Clicking any cell highlights its ancestry and displays exact sample data. The table opens on the first visit to truth evaluation and replaces the separate cell-truth listing; returning to the step preserves its disclosure state. Native buttons support keyboard activation.

Selecting a table cell displays its coordinate level, dimension, recorded child count, and exact sample-point data. Section cells retain their parent's dimension; sector cells increase it by one.

The table follows the backend's coordinate order, including auxiliary coordinates for algebraic constants. It shows the hierarchy of the returned partial CAD, not an enumeration of a full CAD. Unvisited cells are absent, and an early leaf does not certify that a complete stack was constructed. Isolating intervals describe sample points rather than full cell boundaries. Counts use `N_i^{recorded}` for the recorded cells at coordinate level `i`, and `N^{recorded}` for the recorded total across levels. They do not report a fully lifted CAD count. Each higher-level isolation step reports how many recorded base cells have children, how many ended early with known truth, and how many have no children and undetermined truth. Early termination is identified in the preview and cell details; final-coordinate cells are identified separately. No unvisited cells or full-decomposition totals are inferred from missing branches.

The view supports polynomial Boolean combinations after quantifier elimination, including formulas originating from alternating quantifiers and algebraic parameters. The bounds control the viewport only. Drawing uses floating-point polynomial root isolation and sampling along both axes; it can miss narrow regions, isolated points, and numerically ill-conditioned features. It is not a membership certificate. Exact formulas remain authoritative. Unsupported numerical operations, nonfinite arithmetic, or drawing resource limits disable the drawing without changing the exact result. Editing the formula clears the old view.

## Input and examples

The interface provides six examples in increasing levels. Selecting one fills the formula.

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

An inline algebraic-constant example:

```text
exists y: (y^2 = sqrt(2) and y >= 0 and y = x)
```

The unique solution is the positive fourth root of 2. Exact algebraic constants are represented internally by uniquely constrained auxiliary variables. They are eliminated along with the user's bound variables. The resulting formula contains only the original free variables.

### Syntax and scope

- Comparisons: `= == != < <= > >=`. Chained comparisons mean conjunction of adjacent comparisons.
- Connectives: `not`, `and`, `or`, `->` (implication), `<->` (equivalence). Precedence, strongest first: arithmetic, comparisons, `not`, `and`, `or`, `->`, `<->`. Implication associates to the right. Boolean constants: `true`, `false`.
- Quantifiers: `exists y: (...)`, `forall y: (...)`, or lists such as `exists y,z: (...)`. A quantifier body extends to the end of the current parenthesized formula. Parenthesize the entire quantified expression to restrict its scope within a Boolean combination.
- Quantifiers can alternate and occur inside Boolean combinations. Inner bindings can shadow outer variable names. Each binding is renamed to a distinct internal symbol before it reaches the backend.
- Variable names have an ASCII-letter base and may include an underscore suffix. Digits must occur in that suffix: `y2` is invalid, while `y_2` and `y_{2}` denote the same variable and display as a subscript. Normalized names contain at most 24 letters, digits, or underscores. Names are case-sensitive. Unbound variable names identify free variables. Constants are written directly in expressions.
- Arithmetic: explicit `+ - * / ^ **` and parentheses. Formula powers are integers from -32 to 32; negative powers and divisors require constant values. Use `*` for multiplication. `sqrt(...)` accepts constants only. Express variable roots and divisions by polynomial relations with quantified variables.
- Aliases include `=>` for implication, `&&`, `||`, `!`, and Unicode logical, comparison, and quantifier symbols.

### Inline algebraic constants

Write fixed constants directly in the formula, including rational arithmetic and real square roots:

```text
x = sqrt(2) + 1
x^2 <= sqrt(2)
x = sqrt(1 + sqrt(2))
```

Decimal literals are exact rational numbers. The argument of `sqrt(...)` must be a constant expression; variable roots are expressed with quantified polynomial relations. Reserved names are `sqrt`, `and`, `or`, `not`, `true`, `false`, `exists`, and `forall`.

The mathematical input class permits real algebraic constants. Direct constant notation currently supports rational arithmetic and real square roots; a literal specifying an arbitrary defining polynomial and isolating interval is not implemented.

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
- Numeric literals: at most 12 characters. Inline constant expressions share the formula input limits.
- CAD: 16 coordinates including auxiliary constants, 256 projection factors, 4096 visited recursive cell calls across attempts, and 30 seconds.

Resource limits, initialization failures, or unsuccessful formula construction produce **Computation incomplete**, never a false sentence or an empty set. Large formulas can exceed these limits because CAD has high worst-case complexity. After a successful CAD run, an already quantifier-free input is displayed in its compact form when that is shorter than the cell-based formula. Bounds on the same polynomial can be joined into a chained comparison, such as `1 <= x^2+y^2 <= 4`.

Multidimensional solution sets use Cartesian products when conjunctions separate into independent coordinate blocks. One-dimensional factors use exact intervals or finite sets when supported by the interval formatter; unconstrained coordinates become real-line factors, with consecutive such factors combined into a real coordinate space. For example, `x^2 <= 1 and y = y` gives `[-1, 1] × R`. Fixed real algebraic parameters remain exact coefficients when detecting independent blocks, including when different factors share a parameter. Coupled blocks retain set-builder notation, and correlated disjunctions remain together. Products preserve the original free-variable order; a coupled block includes intervening coordinates rather than silently reordering the tuple. This formatting uses the completed CAD result or a bounded exact representation of the already validated quantifier-free input and does not infer independence from samples.

Small quadratic outputs with two or three free variables also receive bounded simplification: opposite-sign branches can be combined into product inequalities, and globally implied constraints can replace a disjunction when CAD certifies equivalence. Independent propositions are checked in batches to reduce engine round trips. Redundant constraints are removed only after another exact check; mutually redundant conditions are never deleted together without rechecking the remaining formula. Each run allows at most 20 propositions and stops proposing batches after 1.5 seconds; each proposition allows 3 coordinates, 64 projection factors, and 256 visited cells. Uncertified candidates are discarded. These are general rules over polynomial expressions, independent of example labels or variable names; they do not guarantee a shortest formula. The original CAD formula remains in `quantifierFreeSource`, and the certified candidate is available as `simplifiedSource`. Compact interval formatting is applied only when supported by the separate exact formatter.

## Source and verification

Rebuild the offline deliverable after editing browser source, then run all browser suites:

```sh
python3 build_standalone.py
node tests/run.cjs
```

The runner discovers `tests/test_*.cjs` and runs each suite in a separate process, stopping at the first failure. Individual suites can also be run directly, for example `node tests/test_cell_table.cjs`.

| Test suite | Coverage |
| --- | --- |
| `test_bundle.cjs` | Compressed asset integrity, encoding boundaries, startup ordering and failures, preview isolation, and offline size budget. |
| `test_standalone.cjs` | Formula parsing, compact formatting, mathematical rendering, all locales, embedded assets, and the offline worker. |
| `test_source.cjs` | Source-page assets, both worker entry points, WebAssembly, and Redlog paths without network access. |
| `test_cad.cjs` | Exact CAD, coupled polynomials, alternating quantifiers, algebraic constants, higher degrees, degeneracy, solution products, and emitted-formula equivalence. |
| `test_worker_client.cjs` | Worker reuse, preview isolation, cancellation, timeout, recovery, progress, and bounded result caching. |
| `test_simplify.cjs` | Certified sign merging, constraint removal, verification budgets, and fallback behavior. |
| `test_steps.cjs` | Horizontal step navigation, lazy details, retained nodes, locale updates, copying, progress, cancellation, and incomplete results. |
| `test_visuals.cjs` | Solution plots, automatic axes and ranges, high-dimensional slices, drawing reuse, numerical limits, and cancellation. |
| `test_cell_table.cjs` | Cell hierarchy, both table orientations, all 4096 recorded cells, exact intervals, formula fitting, hover previews, selection, and locale preservation. |
| `test_math.cjs` | Symbols, grouping, numeric subscripts, literal names, SVG scripts, bundled fonts, and bounded rendering caches. |

The browser source is grouped by responsibility:

- `web/index.html`: source-mode browser entry point.
- `web/icon.svg`: editable application icon, embedded into the offline build.
- `web/ui/`: application flow, translations, mathematical rendering, solution plots, and `cell-table.js` for the CAD cell table.
- `web/engine/`: bounded formula parser, CAD bridge, Redlog program, and certified simplification.
- `web/workers/`: preview and computation worker entry points, plus worker lifecycle management.
- `web/standalone/`: the build-only offline loader; source mode uses ordinary script files.
- `web/styles/`: application styles.
- `web/vendor/`: pinned third-party runtimes, fonts, licenses, and provenance; kept together for reproducibility.
- `tests/`: browser regression suites, bundle inspection helpers, and their `run.cjs` entry point.
- `docs/`: detailed reference and documentation illustrations.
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
