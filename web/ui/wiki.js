/* Concept content follows docs/cad-dependencies.md. */
window.SemiZeroWikiTopics = [
  {
    "id": "arithmetic",
    "title": "Exact integer and rational arithmetic",
    "description": "Exact arithmetic stores integers and rational numbers without floating-point rounding. It supports certified polynomial identities, interval endpoints, and sign decisions.",
    "prerequisites": [],
    "latex": ""
  },
  {
    "id": "fields",
    "title": "Fields and ordered fields",
    "description": "A field supports addition, subtraction, multiplication, and division by nonzero elements. An ordered field also has an order compatible with addition and multiplication; this makes polynomial sign conditions meaningful.",
    "prerequisites": [
      "arithmetic"
    ],
    "latex": ""
  },
  {
    "id": "polynomials",
    "title": "Polynomial rings, degree, and coefficients",
    "description": "A polynomial is a finite sum of monomials with nonnegative integer exponents. CAD treats a multivariate polynomial recursively as a polynomial in one chosen variable, with polynomial coefficients in the preceding variables.",
    "prerequisites": [
      "fields"
    ],
    "latex": ""
  },
  {
    "id": "division",
    "title": "Univariate division and polynomial GCD",
    "description": "Univariate polynomial division over a field produces a quotient and a remainder of smaller degree. The Euclidean algorithm computes a greatest common divisor and identifies shared factors.",
    "prerequisites": [
      "polynomials"
    ],
    "latex": "p=q s+r,\\qquad r=0\\ \\lor\\ \\deg r<\\deg s"
  },
  {
    "id": "derivatives",
    "title": "Polynomial derivatives and multiplicities",
    "description": "Polynomial derivatives detect repeated roots: a root is repeated exactly when it is also a root of the derivative. Multiplicity affects sign changes and must be handled in exact root computations.",
    "prerequisites": [
      "polynomials"
    ],
    "latex": "p(\\alpha)=p^{\\prime}(\\alpha)=0\\quad\\Longleftrightarrow\\quad(t-\\alpha)^2\\mid p(t)"
  },
  {
    "id": "squarefree",
    "title": "Square-free polynomial decomposition",
    "description": "Square-free decomposition separates repeated factors from factors with no repeated roots. In characteristic zero, the GCD of a polynomial with its derivative detects repeated factors.",
    "prerequisites": [
      "division",
      "derivatives"
    ],
    "latex": ""
  },
  {
    "id": "subresultants",
    "title": "Resultants and subresultants",
    "description": "The resultant eliminates one polynomial variable and detects common roots, with specialization and degree conditions handled separately. Subresultant sequences refine this information and support GCD computations and projection operators.",
    "prerequisites": [
      "division"
    ],
    "latex": ""
  },
  {
    "id": "discriminants",
    "title": "Discriminants",
    "description": "A discriminant is derived from a polynomial and its derivative. For fixed nonzero leading coefficient, its vanishing detects repeated roots. Projection methods use this information to control changes in root structure.",
    "prerequisites": [
      "subresultants",
      "derivatives"
    ],
    "latex": ""
  },
  {
    "id": "order",
    "title": "Real order, intervals, and signs",
    "description": "Real-root isolation uses ordered rational intervals and exact sign tests. Open intervals, singleton roots, and unbounded intervals become the basic one-dimensional cells.",
    "prerequisites": [
      "fields"
    ],
    "latex": ""
  },
  {
    "id": "sturm",
    "title": "Sturm sequences and real-root counting",
    "description": "For a square-free univariate polynomial, a Sturm sequence counts distinct real roots between endpoints by a difference of sign variations, using the appropriate endpoint conventions. This gives a certified way to subdivide intervals.",
    "prerequisites": [
      "division",
      "derivatives",
      "order"
    ],
    "latex": ""
  },
  {
    "id": "isolation",
    "title": "Certified univariate real-root isolation",
    "description": "Certified real-root isolation produces disjoint rational intervals containing one distinct real root each, or identifies rational roots exactly. Isolation provides exact root identities rather than decimal approximations.",
    "prerequisites": [
      "sturm",
      "squarefree"
    ],
    "latex": "p(\\alpha)=0,\\qquad a<\\alpha<b,\\qquad a,b\\in\\mathbb Q"
  },
  {
    "id": "algebraic",
    "title": "Real algebraic numbers: defining polynomials and isolating intervals",
    "description": "A real algebraic number is a real root of a nonzero integer polynomial. A defining polynomial and a rational isolating interval select the intended root; the polynomial alone may have several real roots.",
    "prerequisites": [
      "isolation"
    ],
    "latex": "p(t)=t^2-2,\\qquad \\alpha\\in(1,2),\\qquad p(\\alpha)=0"
  },
  {
    "id": "exactsign",
    "title": "Exact arithmetic, comparison, and sign evaluation at algebraic samples",
    "description": "Lifting requires exact polynomial evaluation and comparison at algebraic sample points. A small floating-point value does not establish whether an exact value is positive, negative, or zero.",
    "prerequisites": [
      "algebraic",
      "subresultants"
    ],
    "latex": ""
  },
  {
    "id": "extension",
    "title": "Real-root isolation over algebraic sample fields",
    "description": "After the first coordinate, specialized polynomials can have algebraic coefficients. Root isolation must therefore work over the real algebraic fields generated by the preceding sample coordinates.",
    "prerequisites": [
      "exactsign",
      "isolation"
    ],
    "latex": ""
  },
  {
    "id": "sets",
    "title": "Sets, Cartesian products, and coordinate projections",
    "description": "A Cartesian product combines coordinate choices. A coordinate projection forgets selected coordinates. Cylindrical decompositions require compatibility between cells and their projections onto initial coordinate blocks.",
    "prerequisites": [],
    "latex": ""
  },
  {
    "id": "topology",
    "title": "Continuity and connectedness",
    "description": "Continuity controls how roots vary with parameters, while connectedness allows local sign information to extend across suitable cells. These concepts underpin the correctness of projection and lifting.",
    "prerequisites": [
      "order",
      "sets"
    ],
    "latex": ""
  },
  {
    "id": "semialgebraic",
    "title": "Semialgebraic sets: Boolean combinations of polynomial sign conditions",
    "description": "A semialgebraic set is a finite Boolean combination of polynomial equalities and inequalities. With fixed real algebraic parameters, first-order real formulas also describe semialgebraic sets after quantifier elimination.",
    "prerequisites": [
      "polynomials",
      "order",
      "sets"
    ],
    "latex": "S=\\{(x,y)\\in\\mathbb R^2:x^2+y^2\\le1\\}"
  },
  {
    "id": "cells",
    "title": "Sections, sectors, and cylindrical cell structure",
    "description": "A section is the graph of a root function over a base cell. A sector lies between consecutive sections or beyond an outermost section. Projecting a cell onto its base removes the new coordinate.",
    "prerequisites": [
      "sets",
      "topology",
      "algebraic"
    ],
    "latex": "y=r(x),\\qquad r_i(x)<y<r_{i+1}(x)"
  },
  {
    "id": "variableorder",
    "title": "Variable order and recursive polynomial specialization",
    "description": "A variable order determines which coordinate is projected out first and which is restored during lifting. Specialization substitutes a base sample into polynomial coefficients; degrees can drop when leading coefficients vanish.",
    "prerequisites": [
      "polynomials"
    ],
    "latex": ""
  },
  {
    "id": "projection",
    "title": "Projection polynomials: coefficients, resultants, and subresultants",
    "description": "A projection operator constructs polynomial families in fewer variables to record relevant changes in roots and their intersections. The project uses Hong projection, including conditions needed for degenerate specializations.",
    "prerequisites": [
      "variableorder",
      "subresultants",
      "discriminants"
    ],
    "latex": ""
  },
  {
    "id": "delineability",
    "title": "Projection correctness: delineability and control of degeneracies",
    "description": "Delineability expresses that the real zero set above a base cell splits into continuous, ordered root sections with controlled multiplicities. Projection correctness supplies the hypotheses for safe lifting, including the handling of vanishing coefficients and degeneracies.",
    "prerequisites": [
      "projection",
      "topology",
      "semialgebraic"
    ],
    "latex": ""
  },
  {
    "id": "base",
    "title": "One-dimensional decomposition and sample points",
    "description": "Isolating the real roots of the lowest-dimensional polynomial family partitions the line into roots and intervals between them. Each cell receives an exact sample point for subsequent lifting.",
    "prerequisites": [
      "isolation",
      "cells"
    ],
    "latex": ""
  },
  {
    "id": "lifting",
    "title": "Lifting: isolate specialized roots and build stacks over base cells",
    "description": "Specialize projection polynomials at an exact sample of each base cell, isolate their real roots, and construct a stack of sections and sectors. The projection theorem justifies extending this sample computation across the base cell.",
    "prerequisites": [
      "base",
      "extension",
      "cells",
      "delineability"
    ],
    "latex": ""
  },
  {
    "id": "invariance",
    "title": "Sign invariance on the constructed cells",
    "description": "A polynomial is sign invariant on a cell when it is everywhere positive, everywhere negative, or identically zero there. A sign-invariant CAD makes every Boolean combination of the input polynomial comparisons constant on each cell.",
    "prerequisites": [
      "lifting",
      "delineability",
      "exactsign"
    ],
    "latex": "\\forall\\mathbf x\\in C:\\;\\operatorname{sign}(p(\\mathbf x))=c,\\qquad c\\in\\{-1,0,1\\}"
  },
  {
    "id": "cad",
    "title": "CAD: cylindrical algebraic decomposition",
    "description": "A cylindrical algebraic decomposition partitions real coordinate space into finitely many connected semialgebraic cells whose projections onto initial coordinates are equal or disjoint. Projection and lifting can construct a decomposition adapted to a polynomial family. The project uses partial CAD with truth-based pruning for quantifier elimination, so the recorded tree need not contain every cell of a fully lifted sign-invariant CAD.",
    "prerequisites": [
      "projection",
      "lifting",
      "invariance"
    ],
    "latex": ""
  }
];

(() => {
  const get = id => document.getElementById(id);
  const topics = window.SemiZeroWikiTopics;
  const graphTitle = 'Dependencies leading to CAD';
  const byId = new Map(topics.map(topic => [topic.id, topic]));
  let selected = 'cad', articleId = null, articleLocale = null, wikiOpen = false;
  let popupOpen = false, routedHash = null, placementPending = false, pendingReveal = null;
  const locale = () => window.SemiZeroI18n.normalize(document.documentElement.lang) || 'en-US';
  const t = (key, params) => window.SemiZeroI18n.t(key, locale(), params);
  const graph = get('wiki-dependency-graph');
  const graphSources = Object.fromEntries(window.SemiZeroI18n.locales.map(language => [language,
    graph.getAttribute(`data-graph-${language.toLowerCase()}`),
  ]));
  const graphMarkup = new Map(), graphRequests = new Map();
  let graphRevision = 0, graphLanguage = null;

  function selectedNode() {
    return Array.from(graph.querySelectorAll('g.node')).find(node => node.getAttribute('data-topic') === selected);
  }
  function setPopupVisible(visible) {
    get('wiki-article').hidden = !visible;
    graph.querySelectorAll('g.node').forEach(node => node.setAttribute('aria-expanded', String(visible && node.getAttribute('data-topic') === selected)));
  }
  function positionPopup() {
    if (!wikiOpen || !popupOpen || graphLanguage !== locale()) { setPopupVisible(false); return; }
    const node = selectedNode();
    if (!node) { setPopupVisible(false); return; }
    const anchor = node.getBoundingClientRect(), bounds = graph.getBoundingClientRect();
    const margin = 12, gap = 12, viewportWidth = window.innerWidth, viewportHeight = window.innerHeight;
    if (anchor.bottom <= margin || anchor.top >= viewportHeight - margin || anchor.right <= margin || anchor.left >= viewportWidth - margin) {
      setPopupVisible(false); return;
    }
    const leftBound = Math.max(margin, bounds.left), rightBound = Math.min(viewportWidth - margin, bounds.right);
    const width = Math.min(400, rightBound - leftBound);
    if (width <= 0) { setPopupVisible(false); return; }
    const card = get('wiki-article');
    card.style.width = `${width}px`;
    card.style.maxHeight = `${Math.min(560, viewportHeight - 2 * margin)}px`;
    setPopupVisible(true);
    let left, top;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    if (rightBound - anchor.right - gap >= width) {
      left = anchor.right + gap;
      top = clamp(anchor.top, margin, viewportHeight - margin - card.getBoundingClientRect().height);
    } else if (anchor.left - gap - leftBound >= width) {
      left = anchor.left - gap - width;
      top = clamp(anchor.top, margin, viewportHeight - margin - card.getBoundingClientRect().height);
    } else {
      const above = anchor.top - gap - margin, below = viewportHeight - margin - anchor.bottom - gap;
      const placeBelow = below >= above;
      card.style.maxHeight = `${Math.max(64, Math.min(560, placeBelow ? below : above))}px`;
      const height = card.getBoundingClientRect().height;
      left = clamp((anchor.left + anchor.right - width) / 2, leftBound, rightBound - width);
      top = placeBelow ? anchor.bottom + gap : anchor.top - gap - height;
      top = clamp(top, margin, viewportHeight - margin - height);
    }
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }
  function schedulePopup() {
    if (!wikiOpen || !popupOpen) return;
    if (placementPending) return;
    placementPending = true;
    requestAnimationFrame(() => { placementPending = false; positionPopup(); });
  }
  function closePopup() {
    popupOpen = false;
    pendingReveal = null;
    setPopupVisible(false);
    selectedNode()?.focus({preventScroll:true});
  }

  function highlightGraph() {
    graph.querySelectorAll('g.node').forEach(node => {
      const active = node.getAttribute('data-topic') === selected;
      node.setAttribute('data-selected', String(active));
      node.setAttribute('aria-pressed', String(active));
    });
  }

  function mountGraph(markup, language) {
    const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
    if (parsed.documentElement.localName !== 'svg') throw new Error('The dependency graph could not be loaded.');
    const svg = document.importNode(parsed.documentElement, true);
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', t(graphTitle));
    svg.querySelectorAll('g.node').forEach(node => {
      const title = node.querySelector('title');
      const id = title?.textContent;
      if (!byId.has(id)) return;
      title.textContent = t(byId.get(id).title);
      node.setAttribute('data-topic', id);
      node.setAttribute('role', 'button');
      node.setAttribute('tabindex', '0');
      node.setAttribute('aria-label', t(byId.get(id).title));
      node.setAttribute('aria-controls', 'wiki-article');
      node.setAttribute('aria-haspopup', 'dialog');
      node.addEventListener('click', () => navigate(`#wiki/${id}`));
      node.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault(); navigate(`#wiki/${id}`, true);
      });
    });
    graph.replaceChildren(svg);
    graphLanguage = language;
  }

  function renderGraph() {
    const revision = ++graphRevision;
    if (!wikiOpen) return;
    const language = locale(), theme = document.documentElement.dataset?.theme === 'dark' ? 'dark' : 'light';
    const show = svg => {
      if (revision !== graphRevision) return;
      if (graphLanguage !== language) mountGraph(svg, language);
      graph.firstElementChild.setAttribute('data-theme', theme);
      highlightGraph();
      renderSearch();
      graph.style.visibility = '';
      // A source SVG can arrive after navigation, so reveal only after mounting it.
      const focusArticle = pendingReveal;
      pendingReveal = null;
      if (popupOpen && focusArticle !== null) {
        selectedNode()?.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'});
      }
      positionPopup();
      if (popupOpen && focusArticle) get('wiki-article-title').focus({preventScroll:true});
    };
    if (graphMarkup.has(language)) { show(graphMarkup.get(language)); return; }
    const source = graphSources[language];
    if (source.startsWith('data:image/svg+xml;base64,')) {
      // The standalone file already contains every SVG; no fetch is needed.
      const bytes = Uint8Array.from(atob(source.slice(source.indexOf(',') + 1)), c => c.charCodeAt(0));
      const svg = new TextDecoder().decode(bytes);
      graphMarkup.set(language, svg);
      show(svg);
      return;
    }
    graph.style.visibility = 'hidden';
    if (!graphRequests.has(language)) {
      const pending = fetch(source).then(response => {
        if (!response.ok) throw new Error('The dependency graph could not be loaded.');
        return response.text();
      }).then(svg => { graphMarkup.set(language, svg); return svg; });
      graphRequests.set(language, pending);
    }
    graphRequests.get(language).then(show).catch(error => {
      graphRequests.delete(language);
      console.warn('The dependency graph could not be loaded.', error);
    });
  }

  function topicLink(topic, focusArticle = true) {
    const link = document.createElement('a');
    link.href = `#wiki/${topic.id}`;
    link.textContent = t(topic.title);
    if (topic.id === selected) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', event => {
      event.preventDefault();
      navigate(link.getAttribute('href'), focusArticle);
    });
    return link;
  }
  function renderSearch() {
    const query = get('wiki-search').value.trim().toLowerCase();
    const matches = topics.map(topic => {
      const titles = [t(topic.title), topic.title].map(title => title.toLowerCase());
      const rank = !query || titles.includes(query) ? 0
        : titles.some(title => title.startsWith(query)) ? 1
        : titles.some(title => title.includes(query)) ? 2
        : [t(topic.description), topic.description].some(text => text.toLowerCase().includes(query)) ? 3 : 4;
      return {topic, rank};
    }).filter(match => match.rank < 4).sort((a, b) => a.rank - b.rank).map(match => match.topic);
    const ids = new Set(matches.map(topic => topic.id));
    graph.firstElementChild?.setAttribute('data-search-active', String(!!query));
    graph.querySelectorAll('g.node').forEach(node => node.setAttribute('data-search-match', String(ids.has(node.getAttribute('data-topic')))));
    get('wiki-search-status').textContent = matches.length ? t('{count} of {total} topics', {count:matches.length, total:topics.length}) : t('No matching topics. Try another search.');
    return matches;
  }
  function related(id, items, empty) {
    const container = get(id);
    if (items.length) container.replaceChildren(...items.map(topic => topicLink(topic)));
    else container.textContent = t(empty);
  }
  function renderArticle() {
    if (articleId === selected && articleLocale === locale()) return;
    articleId = selected;
    articleLocale = locale();
    get('wiki-article').scrollTop = 0;
    const topic = byId.get(selected);
    get('wiki-article-title').textContent = t(topic.title);
    get('wiki-article-description').textContent = t(topic.description);
    const formula = get('wiki-article-math');
    formula.hidden = !topic.latex;
    formula.replaceChildren();
    if (topic.latex) window.SemiZeroMath.render(formula, topic.latex, {displayMode:true});
    related('wiki-prerequisites', topic.prerequisites.map(id => byId.get(id)), 'No earlier prerequisites are shown in this graph.');
    related('wiki-dependents', topics.filter(other => other.prerequisites.includes(selected)), 'CAD is the endpoint of this dependency graph.');
  }
  function render() {
    get('page-switch').textContent = t(wikiOpen ? 'Open Algorithm' : 'Open Wiki');
    if (wikiOpen) renderArticle();
    renderGraph();
    positionPopup();
  }
  function route(focus = false, open = false) {
    const hash = window.location.hash;
    routedHash = hash;
    const showWiki = hash === '#wiki' || hash.startsWith('#wiki/') || hash === '#definitions';
    const wasOpen = wikiOpen;
    wikiOpen = showWiki;
    get('algorithm-page').hidden = showWiki;
    get('wiki-page').hidden = !showWiki;
    get('page-switch').setAttribute('aria-controls', showWiki ? 'algorithm-page' : 'wiki-page');
    if (showWiki) {
      const previous = selected;
      if (hash.startsWith('#wiki/')) selected = byId.has(hash.slice(6)) ? hash.slice(6) : 'cad';
      if (open || selected !== previous) { popupOpen = true; pendingReveal = focus; }
      render();
    } else if (wasOpen) {
      // Restore measurements after revealing the existing computation controls.
      window.dispatchEvent(new Event('resize'));
    }
    if (!showWiki) render();
  }
  function navigate(hash, focus = false, open = true) {
    if (window.location.hash !== hash) window.location.hash = hash;
    route(focus, open);
  }
  get('page-switch').addEventListener('click', () => navigate(wikiOpen ? '#algorithm' : `#wiki/${selected}`, false, false));
  get('wiki-article-close').addEventListener('click', closePopup);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !get('wiki-article').hidden) { event.preventDefault(); closePopup(); }
  });
  window.addEventListener('resize', schedulePopup);
  window.addEventListener('scroll', schedulePopup, {passive:true});
  get('wiki-search').addEventListener('input', renderSearch);
  get('wiki-search').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    const first = renderSearch()[0];
    if (!first) return;
    event.preventDefault();
    navigate(`#wiki/${first.id}`, true);
  });
  window.addEventListener('hashchange', () => { if (window.location.hash !== routedHash) route(false, true); });
  window.SemiZeroWiki = Object.freeze({render, renderGraph});
  route(false, window.location.hash.startsWith('#wiki/'));
})();
