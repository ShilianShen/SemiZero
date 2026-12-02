# SemiZero

First-order real formulas with fixed real algebraic parameters, computed locally in the browser. SemiZero uses cylindrical algebraic decomposition (CAD) to describe semialgebraic sets, including zero sets of semialgebraic mappings.

![Illustrative computation: eliminating y from exists y: y squared equals x gives x greater than or equal to zero and the solution interval from zero to positive infinity.](docs/assets/overview.svg)

[Start](#start) · [Examples](#examples) · [Computation](#inspect-the-computation) · [Scope](#scope) · [Development](#development) · [Full reference](docs/reference.md)

## Start

1. Save the repository's [index.html](index.html) to your computer.
2. Open it in a current desktop browser with WebAssembly and `DecompressionStream` support.
3. Enter a formula with constants written directly in it, and select **Compute**.

The approximately 7.8 MB file includes the solver, mathematical rendering, fonts, and licenses. It runs offline without a server or Python installation.

| Your formula has… | The result is… |
| --- | --- |
| Free variables | A solution set in $\mathbb R^n$ |
| No free variables | **True** or **False** |

English, Simplified Chinese, German, Russian, and Japanese are available. Changing language preserves your input and selected step.

Switch between **Algorithm** and **Wiki** using the **Open Wiki** / **Open Algorithm** button in the page header. Switching sections preserves the formula, computed result, and computation step. The offline Wiki includes concept articles, searchable prerequisites, and a full-width vector CAD dependency graph in all five interface languages. Search accepts both localized and English terms. The dependency graph is the topic navigator: select a node with a click, Enter, or Space to open a floating topic card near the selected node and highlight the node. Close the card with its close button or Escape. Search highlights matching nodes and prioritizes titles over descriptions; Enter opens the best match. Direct topic URLs open the corresponding card and bring its node into view. Topic links support browser Back and Forward navigation.

## Examples

Variables are inferred from the formula. Write domain restrictions and constants such as `sqrt(2)` directly in the formula.

| Try this input | Solution |
| --- | --- |
| `(x-1)^2 * (x+2)^3 <= 0` | $(-\infty,-2]\cup\{1\}$ |
| `exists y: (y^2 = x)` | $[0,+\infty)$ |
| `x^2 <= sqrt(2) and y >= 0` | $[-\sqrt[4]{2},\sqrt[4]{2}]\times[0,+\infty)$ |
| `forall x: (x^2 >= 0)` | **True** |

Independent coordinate blocks are displayed as Cartesian products. Coupled coordinates retain an exact set description. Higher-degree solutions can remain in polynomial form.

For example, this input defines an annulus:

```text
(x^2+y^2 >= 1) and (x^2+y^2 <= 4)
```

$$
S=\{(x,y)\in\mathbb R^2:1\le x^2+y^2\le4\}.
$$

Use `y_2` or `y_{2}` for an indexed variable; they are equivalent. `y2` is not a valid variable name.

[All six built-in examples and the input grammar →](docs/reference.md#input-and-examples)

## Inspect the computation

Move through one stage at a time using the horizontal tabs or **Previous step** / **Next step**.

| Stage | What you can inspect |
| --- | --- |
| **User input** | Formula preview and inferred variables |
| **Polynomial extraction** | Exact comparison polynomials, with aligned equations |
| **Cylindrical algebraic decomposition** | Recursive projection, root isolation, and lifting |
| **Truth evaluation** | Recorded cells, their intervals, and propagated truth |
| **Quantifier elimination** | The exact solution, its equivalent formula, and a numerical plot |

**Read the cell table.** Rows follow coordinate order: $(x)$, $(x,y)$, and so on. A parent cell spans its descendants. Hover or focus a cell to see its interval; click for sample data. **Transpose table** changes the orientation.

| Cell background | Meaning |
| --- | --- |
| Green | Not excluded: true or still undetermined |
| Red | Excluded: false |
| Hatched | No recorded cell at that level |

**View the solution.** One variable gives a number line; two automatically select a pair of axes. For more variables, choose two axes and fix the remaining coordinates to view a slice. Bounds fit automatically and remain editable; **Reset view** fits them again.

The exact formula is authoritative. Numerical plots can miss small or isolated features, and higher-dimensional slices are not projections. The cell table shows the **recorded partial CAD**, including early-ended branches, rather than a fully lifted decomposition.

[Cell-table semantics, sample certificates, and the CAD trace →](docs/reference.md#solution-geometry)

## Scope

Input accepts polynomial comparisons, Boolean connectives, and lexically scoped existential and universal real quantifiers. Rational arithmetic and real square-root parameters have exact representations; decimal literals are exact rationals.

| Current limit | Budget |
| --- | --- |
| Input | 2400 characters, 400 tokens, 32 comparisons |
| User variable bindings | 8 |
| CAD coordinates, including auxiliary variables | 16 |
| Projection factors / visited cells | 256 / 4096 |
| Computation time | 30 seconds |

A valid formula may exceed the computation budget. Such a run is reported as **Computation incomplete**, with its reason and available partial steps. It is never presented as a computed solution.

<details>
<summary>Mathematical setting</summary>

For a general mapping $F_{\mathbf a}:D_{\mathbf a}\to\mathbb R^m$, the zero set is defined by $F_{\mathbf a}(\mathbf x)=\mathbf0_m$. The browser accepts first-order formulas; a scalar equation $f(\mathbf x;\mathbf a)=0$ is one implemented case.

[Mathematical setting](docs/reference.md#mathematical-setting) · [Detailed limits](docs/reference.md#limits-and-incomplete-results)

</details>

## Development

Rebuild the offline application and run all ten browser test suites:

```sh
python3 build_standalone.py
node tests/run.cjs
```

For source-mode development:

```sh
python3 -m http.server 8000 --directory web
```

To regenerate all five Wiki dependency diagrams after changing topic titles or translations, run `python3 build_wiki_graphs.py` with Graphviz's `dot` installed, then rebuild the standalone file. The diagrams use angular lines, square nodes, and red accents, with light and dark palettes that follow the page theme.

| Location | Purpose |
| --- | --- |
| `index.html` | Generated offline application, retained in Git |
| `web/ui/` | Interface, mathematical display, cell table, and solution plots |
| `web/engine/` | Formula parser, CAD bridge, and certified simplification |
| `web/workers/` | Preview and computation workers |
| `web/standalone/` | Offline asset decoding and startup |
| `web/vendor/` | Pinned runtimes, fonts, licenses, and provenance |
| `tests/` | Browser regression suites and their runner |
| `docs/` | Detailed reference and the overview illustration |
| `legacy/` | Earlier Python solver and reference HTTP API |

[Build details and test coverage](docs/reference.md#source-and-verification) · [REDUCE source and provenance](web/vendor/REDUCE-SOURCE.md) · [Complete reference](docs/reference.md)
