# Dependencies leading to CAD

This graph organizes the mathematical and algorithmic prerequisites for understanding projection-and-lifting cylindrical algebraic decomposition (CAD), for polynomials with real algebraic coefficients.

**Arrow convention:** `A --> B` means **B depends on A**. Arrows express conceptual prerequisites, not execution order or software imports. CAD is the only terminal node. The graph shows a standard route; individual CAD algorithms can use different projection operators and root-isolation methods.

```mermaid
flowchart TD
    arithmetic["Exact integer and rational arithmetic"]
    fields["Fields and ordered fields"]
    polynomials["Polynomial rings, degree, and coefficients"]
    division["Univariate division and polynomial GCD"]
    derivatives["Polynomial derivatives and multiplicities"]
    squarefree["Square-free polynomial decomposition"]
    subresultants["Resultants and subresultants"]
    discriminants["Discriminants"]

    order["Real order, intervals, and signs"]
    sturm["Sturm sequences and real-root counting"]
    isolation["Certified univariate real-root isolation"]
    algebraic["Real algebraic numbers: defining polynomials and isolating intervals"]
    exactsign["Exact arithmetic, comparison, and sign evaluation at algebraic samples"]
    extension["Real-root isolation over algebraic sample fields"]

    sets["Sets, Cartesian products, and coordinate projections"]
    topology["Continuity and connectedness"]
    semialgebraic["Semialgebraic sets: Boolean combinations of polynomial sign conditions"]
    cells["Sections, sectors, and cylindrical cell structure"]

    variableorder["Variable order and recursive polynomial specialization"]
    projection["Projection polynomials: coefficients, resultants, and subresultants"]
    delineability["Projection correctness: delineability and control of degeneracies"]
    base["One-dimensional decomposition and sample points"]
    lifting["Lifting: isolate specialized roots and build stacks over base cells"]
    invariance["Sign invariance on the constructed cells"]
    cad["CAD: cylindrical algebraic decomposition"]

    arithmetic --> fields
    fields --> polynomials
    polynomials --> division
    polynomials --> derivatives
    division --> squarefree
    derivatives --> squarefree
    division --> subresultants
    subresultants --> discriminants
    derivatives --> discriminants

    fields --> order
    division --> sturm
    derivatives --> sturm
    order --> sturm
    sturm --> isolation
    squarefree --> isolation
    isolation --> algebraic
    algebraic --> exactsign
    subresultants --> exactsign
    exactsign --> extension
    isolation --> extension

    order --> topology
    sets --> topology
    polynomials --> semialgebraic
    order --> semialgebraic
    sets --> semialgebraic
    sets --> cells
    topology --> cells
    algebraic --> cells

    polynomials --> variableorder
    variableorder --> projection
    subresultants --> projection
    discriminants --> projection
    projection --> delineability
    topology --> delineability
    semialgebraic --> delineability

    isolation --> base
    cells --> base
    base --> lifting
    extension --> lifting
    cells --> lifting
    delineability --> lifting
    lifting --> invariance
    delineability --> invariance
    exactsign --> invariance

    projection --> cad
    lifting --> cad
    invariance --> cad

    style cad fill:#dbeafe,stroke:#1d4ed8,stroke-width:3px,color:#111827
```

Projection reduces the number of coordinates while recording polynomial conditions needed for lifting. Delineability describes how real-root sections vary continuously over a base cell without changing their order or intersections; the projection theorem and its hypotheses justify using sample computations throughout that cell. Degenerate specializations require the handling appropriate to the chosen projection operator.

Lifting constructs sections at roots and sectors between roots, with exact sample points. Cylindricity means that projections of any two cells onto the same initial coordinates are equal or disjoint. Sign invariance means that each input polynomial has constant sign on each resulting cell.

Quantifier elimination is an application of CAD, so it is outside this graph, whose endpoint is CAD. The project's Redlog backend uses partial CAD with truth-based pruning; its recorded tree need not enumerate a fully lifted sign-invariant decomposition. See the [project computation reference](reference.md#cad-computation-and-trace) and the [Redlog CAD documentation](https://www.redlog.eu/documentation/service.php?key=rlcad).
