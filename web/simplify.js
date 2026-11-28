/* Bounded candidates for CAD output; every accepted change has an exact proof. */
globalThis.SemiZeroSimplify = (() => {
  'use strict';
  const key = value => JSON.stringify(value);
  const cost = value => key(value).length;
  const relations = new Set(['equal','neq','lessp','leq','greaterp','geq']);
  const isAtom = value => Array.isArray(value) && relations.has(value[0]) && value[2] === '0';
  const join = (operator, args) => args.length === 1 ? args[0] : [operator, ...args];
  function degree(term) {
    if (!Array.isArray(term)) return /^-?\d+$/.test(term) ? 0 : 1;
    const [op, ...args] = term, degrees = args.map(degree);
    if (op === 'plus' || op === 'difference' || op === 'minus') return Math.max(...degrees);
    if (op === 'times') return degrees.reduce((a,b) => a+b, 0);
    if (op === 'expt' && /^\d+$/.test(args[1])) return degrees[0] * Number(args[1]);
    if (op === 'quotient' && degrees[1] === 0) return degrees[0];
    return Infinity;
  }
  function atoms(formula, out = []) {
    if (isAtom(formula)) out.push(formula);
    else if (Array.isArray(formula)) formula.slice(1).forEach(child => atoms(child, out));
    return out;
  }
  function mergeSigns(formula) {
    if (formula[0] !== 'or') return formula;
    const clauses = formula.slice(1), removed = new Set(), merged = [];
    const pairs = clauses.map(clause => {
      if (clause[0] !== 'and' || clause.length !== 3) return null;
      const pair = clause.slice(1);
      if (!pair.every(atom => isAtom(atom) && ['lessp','greaterp'].includes(atom[0]))) return null;
      pair.sort((a,b) => key(a[1]).localeCompare(key(b[1])));
      return key(pair[0][1]) === key(pair[1][1]) ? null : pair;
    });
    for (let i = 0; i < pairs.length; i++) {
      if (removed.has(i)) continue;
      const pair = pairs[i];
      const match = pair ? pairs.findIndex((other,j) => j > i && !removed.has(j) && other &&
        pair.every((atom,k) => key(atom[1]) === key(other[k][1]) && atom[0] !== other[k][0])) : -1;
      if (match < 0) { merged.push(clauses[i]); continue; }
      removed.add(match);
      merged.push([pair[0][0] === pair[1][0] ? 'greaterp' : 'lessp', ['times',pair[0][1],pair[1][1]], '0']);
    }
    return join('or', merged);
  }
  async function simplify(formula, {verify, maxChecks = 20, maxMilliseconds = 1500}) {
    const original = formula, started = performance.now();
    let current = formula, checks = 0;
    const entries = atoms(formula), terms = new Map();
    // Small quadratic outputs are a useful target without making optional
    // presentation work dominate expensive elimination problems.
    if (!Array.isArray(formula) || formula[0] !== 'or' || entries.length > 12 ||
        entries.some(atom => degree(atom[1]) > 2)) return {formula, checks};
    async function prove(proposition) {
      if (checks >= maxChecks || performance.now()-started >= maxMilliseconds) return false;
      checks++;
      return (await verify(proposition)) === true;
    }
    const merged = mergeSigns(current);
    if (cost(merged) < cost(current) && await prove(['equiv',original,merged])) current = merged;
    for (const atom of entries) {
      const relation = {lessp:'leq',greaterp:'geq'}[atom[0]] || atom[0];
      const candidate = [relation,atom[1],'0'];
      terms.set(key(candidate),candidate);
    }
    const implied = [];
    for (const candidate of terms.values()) {
      if (await prove(['impl',original,candidate])) implied.push(candidate);
    }
    if (implied.length) {
      let conjunction = join('and',implied);
      if (await prove(['equiv',original,conjunction])) {
        // Remove redundant bounds only when the remaining conjunction still
        // describes the entire set, including all zero and strict boundaries.
        for (let i = 0; i < implied.length && implied.length > 1;) {
          const rest = implied.filter((_,j) => j !== i), candidate = join('and',rest);
          if (await prove(['equiv',original,candidate])) implied.splice(i,1);
          else i++;
        }
        conjunction = join('and',implied);
        if (cost(conjunction) < cost(current)) current = conjunction;
      }
    }
    return {formula:current, checks};
  }
  return {simplify};
})();
