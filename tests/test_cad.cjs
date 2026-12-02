/* Exercise the shipped offline worker, including the real WebAssembly engine. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {Worker}=require('node:worker_threads');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const {source,scripts}=require('./helpers/standalone.cjs');
const worker=new Worker(`
 const {parentPort}=require('node:worker_threads');
 globalThis.self=globalThis;
 self.location={href:'file:///offline-cad-worker.js'};
 globalThis.fetch=()=>{throw new Error('Unexpected network request');};
 self.postMessage=message=>parentPort.postMessage(message);
 ${source}
 parentPort.on('message',data=>self.onmessage({data}));
`,{eval:true});
const rendering={};vm.createContext(rendering);
vm.runInContext(scripts[0],rendering);vm.runInContext(scripts[1],rendering);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),rendering);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/cell-table.js'),'utf8'),rendering);
let cases=0,formulas=0;
function request(data,preview=false) {
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{worker.terminate();reject(new Error(`CAD timed out: ${data.formula}`));},30000);
  const onError=error=>{clearTimeout(timer);reject(error);};
  worker.once('error',onError);
  worker.once('message',message=>{clearTimeout(timer);worker.removeListener('error',onError);if(message.error) reject(new Error(message.error));else resolve(message.result);});
  worker.postMessage({data,preview});
 });
}
async function solve(formula,parameters='') {
 const result=await request({formula,parameters});
 assert.equal(result.algorithm,'CAD');
 assert.equal(result.computed,true,`${formula}: ${result.reason} ${result.diagnostic}`);
 assert.equal(result.cad.projection,'Hong');
 const roots=new Map(result.cad.boundaryRoots.map(root=>[String(root[0]),root]));
 for(const cell of result.cad.cells) {
  const bounds=rendering.SemiZeroCellTable.intervalLatex(cell,roots,result.mapping);
  if(bounds)rendering.katex.renderToString(bounds,{throwOnError:true});
 }

 assert.ok(result.quantifierFreeSource);
 for(const layer of result.cad.levelStats) {
  assert.equal(layer.recorded,result.cad.visitedCounts[layer.level-1]);
  assert.equal(layer.expanded+layer.early+layer.unexpanded,layer.base);
  assert.ok(layer.unexpanded>=0);
 }
 const parentIds=new Set(result.cad.cells.map(cell=>cell.id.split(',').slice(0,-1).join(',')));
 for(const cell of result.cad.cells)assert.equal(cell.earlyTermination,cell.depth<result.cad.variables.length&&!parentIds.has(cell.id)&&cell.truth!==null);
 assert.doesNotMatch(result.quantifierFreeSource,/\b(?:exists|forall|szv|szc)\b/);
 const items=[];
 const visit=nodes=>{for(const item of nodes) {items.push(item);visit(item.tree||item.children||[]);}};
 visit(result.steps);
 for(const item of items) {
  for(const key of [item.title,item.text,item.notice?.text,...(item.details||[]).map(d=>d.text)].filter(Boolean)) assert.ok(rendering.SemiZeroI18n.keys.includes(key),`Missing translation: ${key}`);
 }
 for(const latex of [result.formula,result.result,result.quantifierFree,...items.flatMap(item=>[item.latex,...(item.details||[]).map(d=>d.latex)])].filter(Boolean)) {
  rendering.katex.renderToString(latex,{throwOnError:true});formulas++;
 }
 cases++;return result;
}
async function sentence(formula,truth,parameters='') {
 const result=await solve(formula,parameters);assert.equal(result.truth,truth,formula);return result;
}
(async()=>{
 try {
  await assert.rejects(request({formula:'y2=0'}),/Variable name y2 is invalid/);
  const square=await solve('exists y: (y^2=x)');
  assert.equal(square.empty,false);
  assert.match(square.quantifierFreeSource,/x/);
  assert.equal(square.cad.variables.length,2);
  assert.ok(square.cad.factors[1].some(p=>JSON.stringify(p).includes('szv0')&&JSON.stringify(p).includes('szv1')));
  assert.ok(square.cad.cells.some(c=>c.depth===2));
  assert.ok(square.cad.cells.every(c=>c.samples.length===c.depth));
  const indexedSquare=await solve('exists y_{2}: (y_2^2=x)');
  assert.equal(indexedSquare.quantifierFreeSource,square.quantifierFreeSource);
  assert.deepEqual(indexedSquare.boundVariables,['y_2']);
  assert.ok(Object.values(indexedSquare.mapping).some(variable=>variable.name==='y_2'&&variable.latex==='y_{2}'));
  const indexedFree=await solve('y_{2}=x and y_2>=0');
  assert.deepEqual(indexedFree.freeVariables,['y_2','x']);
  await sentence('exists y_{2}: (y_2!=y_{2})',false);
  await sentence('exists y_2: (y_{2}=1 and (forall y_{2}: y_2^2>=0) and y_2=1)',true);
  const productInterval=(lo,hi,left=false,right=false)=>`\\left${left?'[':'('}${lo},\\;${hi}\\right${right?']':')'}`;
  const point=value=>`\\left\\{${value}\\right\\}`;
  const products=[
   ['x>=0 and y<1',`${productInterval('0','\\infty',true)}\\times${productInterval('-\\infty','1')}`,false],
   ['x=x and y<=1',`\\mathbb R\\times${productInterval('-\\infty','1',false,true)}`,false],
   ['x^2<=1 and y=y',`${productInterval('-1','1',true,true)}\\times\\mathbb R`,false],
   ['x=x and y=y and z=2',`\\mathbb R^{2}\\times${point('2')}`,false],
   ['x^2=1 and y=2',`\\left\\{-1,\\;1\\right\\}\\times${point('2')}`,true],
   ['x=1 and y=y',`${point('1')}\\times\\mathbb R`,false],
   ['(x<=-2 or x=1) and y>0',`\\left(${productInterval('-\\infty','-2',false,true)}\\,\\cup\\,${point('1')}\\right)\\times${productInterval('0','\\infty')}`,false],
   ['exists t: (t^2=x and y=y)',`${productInterval('0','\\infty',true)}\\times\\mathbb R`,false],
   ['y_{2}>0 and x_1=x_{1}',`${productInterval('0','\\infty')}\\times\\mathbb R`,false],
  ];
  for(const [formula,expected,finite] of products) {
   const result=await solve(formula);
   assert.equal(result.result,expected,formula);assert.equal(result.finite,finite,formula);
  }
  const cylinder=await solve('x^2+y^2<=1 and z>=0');
  assert.ok(cylinder.result.startsWith('\\left\\{(x,y)\\in\\mathbb R^{2}:'));
  assert.ok(cylinder.result.endsWith(`\\right\\}\\times${productInterval('0','\\infty',true)}`));
  assert.deepEqual(cylinder.freeVariables,['x','y','z']);
  const highDegreeProduct=await solve('x^3>2 and y=y');
  assert.ok(highDegreeProduct.result.startsWith('\\left\\{x\\in\\mathbb R:'));
  assert.ok(highDegreeProduct.result.endsWith('\\right\\}\\times\\mathbb R'),'Higher-degree factors keep an exact set description');
  const algebraicProduct=await solve('x>=a and y=y','a=sqrt(2)');
  assert.equal(algebraicProduct.result,`${productInterval('\\sqrt{2}','\\infty',true)}\\times\\mathbb R`);
  const algebraicRectangle=await solve('x^2<=a and y>=0','a=sqrt(2)');
  const fourthRoot='\\frac{\\sqrt{4\\sqrt{2}}}{2}';
  assert.equal(algebraicRectangle.result,`${productInterval('-'+fourthRoot,fourthRoot,true,true)}\\times${productInterval('0','\\infty',true)}`,'Algebraic parameters must not prevent exact interval products');
  assert.equal(algebraicRectangle.finite,false);
  const inlineRectangle=await solve('x^2<=sqrt(2) and y>=0');
  assert.deepEqual(inlineRectangle.freeVariables,['x','y']);
  assert.equal(inlineRectangle.result,algebraicRectangle.result,'Inline constants preserve the exact solution without a parameter field');
  await sentence('exists x: (x^2=sqrt(2) and x>0)',true);
  await sentence('sqrt(1+sqrt(2))^2=1+sqrt(2)',true);
  const sharedParameter=await solve('x<=a and y<=a','a=sqrt(2)');
  const algebraicRay=productInterval('-\\infty','\\sqrt{2}',false,true);
  assert.equal(sharedParameter.result,`${algebraicRay}\\times${algebraicRay}`,'A shared fixed parameter does not couple coordinates');
  const algebraicCylinder=await solve('x^2+y^2<=a and z>=0','a=sqrt(2)');
  assert.ok(algebraicCylinder.result.startsWith('\\left\\{(x,y)\\in\\mathbb R^{2}:'));
  assert.ok(algebraicCylinder.result.endsWith(`\\right\\}\\times${productInterval('0','\\infty',true)}`));
  assert.ok(algebraicCylinder.result.includes('\\sqrt{2}'),'Coupled blocks retain exact algebraic constants');
  const algebraicHighDegree=await solve('x^3>a and y>=0','a=sqrt(2)');
  assert.ok(algebraicHighDegree.result.startsWith('\\left\\{x\\in\\mathbb R:'));
  assert.ok(algebraicHighDegree.result.includes('\\sqrt{2}'));
  assert.ok(algebraicHighDegree.result.endsWith(`\\right\\}\\times${productInterval('0','\\infty',true)}`),'Unsupported interval degrees retain exact independent set factors');
  assert.equal((await solve('x^2<=a and y>=0','a=-sqrt(2)')).result,'\\varnothing');
  for(const formula of ['x+y>=0 and x-y>=0','x>0 or y>0','(x=0 and y=0) or (x=1 and y=1)','x-y+y+z>=0 and y=y']) {
   const result=await solve(formula);
   assert.ok(!result.result.includes('\\times'),'Coupled coordinates and correlated disjunctions cannot be split: '+formula);
  }
  const interleaved=await solve('x-y+y+z>=0 and y=y and w=1');
  assert.deepEqual(interleaved.freeVariables,['x','y','z','w']);
  assert.ok(interleaved.result.startsWith('\\left\\{(x,y,z)\\in\\mathbb R^{3}:'));
  assert.ok(interleaved.result.endsWith(`\\right\\}\\times${point('1')}`),'Interleaved dependencies preserve the original tuple order');
  assert.equal((await solve('x>0 and x<0 and y=y')).result,'\\varnothing');
  assert.equal((await solve('x=x and y=y')).result,'\\mathbb R^{2}');
  await sentence('forall x: exists y: (y>x)',true);
  await sentence('exists x: forall y: (x>y)',false);
  await sentence('forall x: exists y: (y^2=x)',false);
  await sentence('forall x: exists y: (y^3=x)',true);
  await sentence('exists x: (x^3=2)',true);
  await sentence('exists x: (x^9=1)',true);
  await sentence('forall x: (x^4>=0)',true);
  await sentence('exists y: (y^4+1=0)',false);
  await sentence('forall x: exists x: (x>0)',true);
  await sentence('exists x: forall x: (x>0)',false);
  await sentence('(exists x: (x^2=2)) and (forall y: (y^2>=0))',true);
  await sentence('forall x: exists y: ((x=0)<->(y=0))',true);
  await sentence('exists y: forall x: ((x=0)<->(y=0))',false);
  await sentence('exists x: (x^2=a)',true,'a=sqrt(2)');
  await sentence('forall x: (x^2>a)',false,'a=sqrt(2)');
  await sentence('exists x: (x^2=a)',false,'a=1/(sqrt(2)-2)');
  await sentence('forall x: (a*x>=0 -> x<=0)',true,'a=1/(sqrt(2)-2)');
  await sentence('exists x: (a*x>0 and x>0)',false,'a=1/(sqrt(2)-2)');
  const positiveAlgebraic=await solve('exists y: (y^2=a and y>=0 and y=x and x=b)','a=sqrt(2)\nb=sqrt(a)');
  assert.equal(positiveAlgebraic.empty,false);
  const negativeAlgebraic=await solve('exists y: (y^2=a and y>=0 and y=x and x=-b)','a=sqrt(2)\nb=sqrt(a)');
  assert.equal(negativeAlgebraic.empty,true);
  const examples=[
   ['exists y: (y^2=x)',[-2,-1,0,1,2],[false,false,true,true,true]],
   ['exists y: forall z: (y^2<=2 and z^2+y>=x)',[-2,0,1,2],[true,true,true,false]],
   ['exists y: (forall z: (y^2 <= 2 and z^2 + y >= x))',[-2,0,1,2],[true,true,true,false]],
   ['exists y: (x*y^2+y+1=0)',[-1,0,1],[true,true,false]],
   ['exists y: (y^5-y=x)',[-2,0,2],[true,true,true]],
   ['exists y: ((y^2-x)^2=0)',[-1,0,1],[false,true,true]],
   ['exists y: (y^2=a and y>=0 and y=x)',[0,1,2],[false,false,false],'a=sqrt(2)'],
  ];
  for(const [formula,points,answers,parameters=''] of examples) {
   const result=await solve(formula,parameters);
   if(formula.includes('forall z')) assert.equal(result.result,'\\left(-\\infty,\\;\\sqrt{2}\\right]');
   for(let i=0;i<points.length;i++) {
    const guard=`x=${points[i]}`;
    const actual=await solve(`(${result.quantifierFreeSource}) and ${guard}`);
    assert.equal(!actual.empty,answers[i],`${formula} at ${points[i]}`);
    const direct=await solve(`(${formula}) and ${guard}`,parameters);
    assert.equal(direct.empty,actual.empty);
   }
  }
  const degenerate=await solve('exists z: (x*z=0 and y*z=1)');
  for(const [x,y,truth] of [[0,1,true],[0,0,false],[1,1,false]]) {
   const result=await solve(`(${degenerate.quantifierFreeSource}) and x=${x} and y=${y}`);
   assert.equal(!result.empty,truth);
  }
  for(const [formula,expected,points] of [
   ['forall u: exists v: (u^2<=1) => (v^2=x+y*u)', '(x+y>=0) and (x-y>=0)', [[0,0,true],[0,1,false],[1,1,true],[1,-1,true],['1/2',1,false],[2,1,true],[-1,0,false]]],
   ['forall t: exists r: (t^2<=1) => (r^2=a+b*t)', '(a+b>=0) and (a-b>=0)', []],
   ['forall u: exists v: (u^2<=1) => (v^2=x-1+2*y*u)', '(x-1+2*y>=0) and (x-1-2*y>=0)', [[1,0,true],[3,1,true],[2,1,false]]],
   ['exists z: (x*z+y=0) and (z>0)', '(x*y<0) or (x=0 and y=0)', [[0,0,true],[0,1,false],[1,0,false],[1,-1,true],[-1,1,true],[1,1,false],[-1,-1,false]]],
   ['exists t: (p*t+q=0) and (t>0)', '(p*q<0) or (p=0 and q=0)', []],
   ['exists t: ((x-1)*t+y+2=0) and (t>0)', '((x-1)*(y+2)<0) or (x=1 and y=-2)', [[1,-2,true],[1,0,false],[0,-2,false],[2,-3,true],[2,-1,false]]],
   ['exists z: (x*z+y=0) and (z<0)', '(x*y>0) or (x=0 and y=0)', [[0,0,true],[1,0,false],[0,1,false],[1,1,true],[1,-1,false]]],
   ['exists z: (x*z+y=0) and (z>=0)', '(x*y<0) or y=0', [[0,0,true],[1,0,true],[-1,0,true],[0,1,false],[1,-1,true],[1,1,false]]],
  ]) {
   const result=await solve(formula);
   assert.ok(result.cad.simplificationChecks>0,formula);
   assert.ok(result.simplifiedSource.length<result.quantifierFreeSource.length,formula);
   await sentence(`exists ${result.freeVariables.join(',')}: not ((${result.simplifiedSource}) <-> (${expected}))`,false);
   for(const [x,y,member] of points) {
    assert.equal(!(await solve(`(${result.simplifiedSource}) and x=${x} and y=${y}`)).empty,member,formula);
   }
  }
  const annulus=await solve('(x^2+y^2 >= 1) and (x^2+y^2 <= 4)');
  assert.deepEqual(annulus.cad.visitedCounts,[9,39]);
  const boundaryRoots=new Map(annulus.cad.boundaryRoots.map(root=>[String(root[0]),root]));
  const interval=id=>rendering.SemiZeroCellTable.intervalLatex(annulus.cad.cells.find(cell=>cell.id===id),boundaryRoots,annulus.mapping);
  assert.ok(annulus.cad.cells.every(cell=>Array.isArray(cell.bounds)),'All completed annulus stacks export actual cell bounds');
  assert.equal(interval('6'),'\\left(-\\infty,\\,-2\\right)');
  assert.equal(interval('7'),'\\left\\{-2\\right\\}');
  assert.equal(interval('8'),'\\left(2,\\,+\\infty\\right)');
  assert.equal(interval('2,0'),'\\left(-\\infty,\\,-\\sqrt{4-x^{2}}\\right)');
  assert.equal(interval('2,2'),'\\left(-\\sqrt{4-x^{2}},\\,\\sqrt{4-x^{2}}\\right)');

  const cellModel=rendering.SemiZeroCellTable.buildTree(annulus.cad.cells);
  const cellTable=rendering.SemiZeroCellTable.layoutTable(cellModel.root,annulus.cad.variables.length);
  assert.equal(cellTable.columns,41);
  assert.deepEqual(Array.from(cellTable.rows[0],entry=>entry.span),[1,3,5,7,9,7,5,3,1]);
  assert.deepEqual(Array.from(cellTable.rows[0],entry=>entry.node.id),annulus.cad.cells.filter(cell=>cell.depth===1).map(cell=>cell.id),'Columns retain exported stack order');
  assert.equal(cellTable.rows[1].filter(entry=>!entry.placeholder).length,39);
  assert.equal(cellTable.rows[1].filter(entry=>entry.placeholder).length,2,'The two exterior slots are placeholders, not extra generated cells');
  assert.deepEqual(annulus.cad.levelStats[1],{level:2,recorded:39,base:9,expanded:7,early:2,unexpanded:0});
  const early=annulus.cad.cells.filter(cell=>cell.earlyTermination);
  assert.equal(early.length,2);assert.ok(early.every(cell=>cell.depth===1&&cell.truth===false));
  assert.ok(early.every(cell=>!annulus.cad.cells.some(child=>child.id.startsWith(cell.id+','))));
  const levelTwo=annulus.steps[1].tree.find(node=>node.kind==='isolation');
  assert.equal(levelTwo.latex,'N_{2}^{\\mathrm{recorded}}=39');
  assert.equal(levelTwo.notice.params.base,9);assert.equal(levelTwo.notice.params.expanded,7);assert.equal(levelTwo.notice.params.early,2);
  assert.equal(annulus.steps[2].latex,'N^{\\mathrm{recorded}}=48');
  assert.equal(annulus.cad.cells.filter(cell=>cell.depth===1).reduce((total,base)=>total+annulus.cad.cells.filter(child=>child.depth===2&&child.id.split(',')[0]===base.id).length,0),39,'Recorded counts come from the returned tree');
  const alternative=await solve('(x^2+y^2>=1) and (x^2+y^2<=9)');
  assert.deepEqual(alternative.cad.visitedCounts,[9,39]);assert.equal(alternative.cad.levelStats[1].early,2,'Early termination is independent of the example label and radius');
  assert.equal(annulus.quantifierFree,'1 \\le x^{2}+y^{2} \\le 4');
  assert.equal(annulus.result,'\\left\\{(x,y)\\in\\mathbb R^{2}: 1 \\le x^{2}+y^{2} \\le 4\\right\\}');
  assert.ok(annulus.cad.cells.length>0,'Compact display still computes a real CAD');
  const annulusClauses=annulus.quantifierFreeSource.split(' or ');
  for(const [x,y,member] of [[0,0,false],[1,0,true],[0,-1,true],[2,0,true],[0,2,true],[1,1,true],[2,1,false],[3,0,false],['3/5','4/5',true],['6/5','8/5',true]]) {
   const guard=`x=${x} and y=${y}`;
   const display=await solve(`(1<=x^2+y^2<=4) and ${guard}`);
   // The full CAD disjunction exceeds the input editor's token limit.
   // Evaluate its disjuncts individually, preserving exact rational arithmetic.
   let backendMember=false;
   for(const clause of annulusClauses) {
    if(!(await solve(`(${clause}) and ${guard}`)).empty) {backendMember=true;break;}
   }
   assert.equal(!display.empty,member);
   assert.equal(backendMember,member);
  }
  await sentence('exists x,y: (x^2+y^2=0 and (x!=0 or y!=0))',false);
  const recursive=await solve('x^2<=1 and y>=0 and z<=2');
  const shape=nodes=>nodes.map(n=>[n.kind,n.params.variable||n.params.coordinates,shape(n.children||[])]);
  assert.deepEqual(shape(recursive.steps[1].tree),[
   ['projection','z',[
    ['projection','y',[['isolation','x',[]]]],
    ['lifting','y',[]],['isolation','x, y',[]],
   ]],['lifting','z',[]],['isolation','x, y, z',[]],
  ]);
  const limited=await request({formula:'a*x_1+x_2+x_3+x_4+x_5+x_6+x_7+x_8=0',parameters:'a=sqrt(2)+sqrt(3)+sqrt(5)+sqrt(7)+sqrt(11)+sqrt(13)+sqrt(17)+sqrt(19)+sqrt(23)'});
  assert.equal(limited.computed,false);
  assert.match(limited.reason,/limits/);
  assert.equal(limited.truth,null);
  assert.equal(limited.quantifierFree,null);
  await sentence('forall x: exists y: (y=x+1)',true);
  const plain=await solve('x^2+y^2<=1');
  assert.equal(plain.freeVariables.length,2);
  const preview=await request({formula:'exists y: (y^3=x)'},true);
  assert.equal(preview.steps,undefined);
  await assert.rejects(()=>request({formula:'sin(x)=0'}));
  console.log(`${cases} offline CAD cases and ${formulas} rendered formulas passed, including coupled polynomials, alternating quantifiers, exact algebraic parameters, higher degrees, degeneracy, and emitted-formula equivalence.`);
 } finally {await worker.terminate();}
})().catch(error=>{console.error(error);process.exitCode=1;});
