/* Sign-table checks and failure/budget behavior for optional simplification. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = {performance};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/engine/simplify.js'),'utf8'),context);
const simplify = context.SemiZeroSimplify.simplify;
const atom = (relation,name) => [relation,name,'0'];
const same = (a,b) => assert.equal(JSON.stringify(a),JSON.stringify(b));
function evaluate(term, values) {
  if (!Array.isArray(term)) return term==='true'?true:term==='false'?false:term in values?values[term]:Number(term);
  const [op,...args] = term, a = args.map(arg => evaluate(arg,values));
  if (op==='times') return a.reduce((x,y)=>x*y,1);
  if (op==='expt') return a[0]**a[1];
  if (op==='lessp') return a[0]<a[1];
  if (op==='leq') return a[0]<=a[1];
  if (op==='greaterp') return a[0]>a[1];
  if (op==='geq') return a[0]>=a[1];
  if (op==='equal') return a[0]===a[1];
  if (op==='neq') return a[0]!==a[1];
  if (op==='and') return a.every(Boolean);
  if (op==='or') return a.some(Boolean);
  if (op==='impl') return !a[0]||a[1];
  if (op==='equiv') return a[0]===a[1];
  throw new Error(`Unsupported test operator: ${op}`);
}
// The only predicates here are signs of p, q, and p*q. These nine cases
// exhaust their possible real sign assignments, including both zero axes.
const verify = async proposition => [-1,0,1].every(p => [-1,0,1].every(q => evaluate(proposition,{p,q})));
const opposite = ['or', ['and',atom('equal','p'),atom('equal','q')],
  ['and',atom('lessp','p'),atom('greaterp','q')],
  ['and',atom('greaterp','p'),atom('lessp','q')]];
const positive = ['or', ['and',atom('equal','p'),atom('equal','q')],
  ['and',atom('lessp','p'),atom('lessp','q')],
  ['and',atom('greaterp','p'),atom('greaterp','q')]];
(async () => {
  for (const original of [opposite,positive]) {
    const result = await simplify(original,{verify});
    assert.ok(result.checks>0);
    assert.ok(JSON.stringify(result.formula).length<JSON.stringify(original).length);
    assert.equal(await verify(['equiv',original,result.formula]),true);
    assert.ok(JSON.stringify(result.formula).includes('times'));
    assert.equal(evaluate(result.formula,{p:0,q:0}),true);
    assert.equal(evaluate(result.formula,{p:1,q:0}),false);
    assert.equal(evaluate(result.formula,{p:0,q:1}),false);
  }
  for (const answer of [false,null,undefined,'unknown','true']) {
    const result = await simplify(opposite,{verify:async()=>answer});
    same(result.formula,opposite);
  }
  for (const budget of [{maxChecks:0},{maxMilliseconds:0}]) {
    const result = await simplify(opposite,{...budget,verify:async()=>{throw new Error('Exhausted budget must not call the engine');}});
    same(result.formula,opposite);assert.equal(result.checks,0);
  }
  const limited = await simplify(opposite,{verify,maxChecks:1});
  assert.equal(limited.checks,1);
  assert.equal(await verify(['equiv',opposite,limited.formula]),true,'Keep a verified merge when later checks run out of budget');
  let batches=0;
  const verifyMany=async propositions=>{batches++;return Promise.all(propositions.map(verify));};
  const batched=await simplify(opposite,{verify,verifyMany});
  assert.ok(batches>0);same(batched.formula,limited.formula);
  const capped=await simplify(opposite,{verify,verifyMany,maxChecks:3});
  assert.equal(capped.checks,3,'Batching respects the proposition budget');
  for(const responses of [[true],null,['true','true','true','true','true','true']]) {
    const rejected=await simplify(opposite,{verify:async()=>false,verifyMany:async()=>responses});
    same(rejected.formula,opposite);
  }
  const redundant=['or',
    ['and',atom('geq','p'),atom('lessp','q')],
    ['and',['geq',['times','2','p'],'0'],atom('equal','q')],
    ['and',['geq',['times','3','p'],'0'],atom('greaterp','q')]];
  const pruned=await simplify(redundant,{verify,verifyMany});
  assert.equal(await verify(['equiv',redundant,pruned.formula]),true);
  assert.equal(pruned.formula[0],'geq','Mutually redundant constraints cannot all be removed together');
  const cubic = ['or',['lessp',['expt','p','3'],'0'],atom('equal','q')];
  const skipped = await simplify(cubic,{verify:async()=>{throw new Error('High degrees must skip optional checks');}});
  same(skipped.formula,cubic);assert.equal(skipped.checks,0);
  console.log('Sign merging, zero boundaries, rejected and unknown proofs, budgets, and high-degree fallback passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
