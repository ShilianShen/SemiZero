/* Numerical geometry must follow arbitrary computed formulas, not preset names. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const root=path.resolve(__dirname,'..'),context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/cell-tree.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/visuals.js'),'utf8'),context);
const {scan,roots}=context.SemiZeroVisuals;
const geometry=formula=>({formula});
const member=(data,x)=>{const point=data.points.find(p=>Math.abs(p.x-x)<1e-7);return point?point.included:data.intervals.some(([a,b])=>x>a&&x<b);};
const square=['expt','u','2'];
for(const [relation,predicate] of [['equal',x=>x*x===1],['neq',x=>x*x!==1],['lessp',x=>x*x<1],['leq',x=>x*x<=1],['greaterp',x=>x*x>1],['geq',x=>x*x>=1]]) {
 const data=scan(geometry([relation,square,'1']),'u',{},-3,3);
 for(let x=-2.875;x<3;x+=.125)assert.equal(member(data,x),predicate(x),`${relation}: ${x}`);
 for(const x of [-1,1])assert.equal(data.points.find(p=>Math.abs(p.x-x)<1e-7).included,predicate(x));
}
assert.equal(scan(geometry(['equal',square,'0']),'u',{},-3,3).points.find(p=>Math.abs(p.x)<1e-7).included,true,'Even-multiplicity zeros survive root isolation');
const p=[4,0,-5,0,1];
assert.deepEqual(Array.from(roots(p,-3,3,{left:10000})).map(x=>Math.round(x)),[-2,-1,1,2]);
for(const formula of ['true','false'])assert.equal(scan(geometry(formula),'u',{},-3,3).intervals.length,formula==='true'?1:0);
assert.throws(()=>scan(geometry(['ex','v',['equal','u','v']]),'u',{},-3,3),'No unresolved quantifiers are evaluated');
assert.throws(()=>scan(geometry(['equal',['expt','u','1000'],'0']),'u',{},-3,3),'Degree budget');
assert.throws(()=>scan(geometry(['equal','u','unknown']),'u',{},-3,3),'Unknown coordinates');
assert.throws(()=>scan(geometry(['equal','u','0']),'u',{},-3,3,{left:0}),'Work budget');
// Numerical inspection preserves uncertainty and the complete Boolean structure.
const inspect=context.SemiZeroVisuals.inspectFormula;
for(const [op,predicate] of [['equal',x=>x*x===1],['neq',x=>x*x!==1],['lessp',x=>x*x<1],['leq',x=>x*x<=1],['greaterp',x=>x*x>1],['geq',x=>x*x>=1]]) {
 for(const x of [-2,-.5,0,.5,2])assert.equal(inspect(geometry([op,square,'1']),'u',{},x).truth,predicate(x));
 for(const x of [-1,1])assert.equal(inspect(geometry([op,square,'1']),'u',{},x).truth,null,'Numerical roots are not exact membership certificates');
}
const uncertain=['equal','u','0'];
for(const [formula,expected] of [
 [['and','false',uncertain],false],[['and','true',uncertain],null],
 [['or','true',uncertain],true],[['or','false',uncertain],null],
 [['not',uncertain],null],[['impl','false',uncertain],true],
 [['impl','true',uncertain],null],[['equiv','true',uncertain],null],
 [['equiv','true','false'],false],
])assert.equal(inspect(geometry(formula),'u',{},0).truth,expected,JSON.stringify(formula));
const explained=inspect(geometry(['and',['lessp','u','0'],['greaterp','v','2']]),'u',{v:3},-1,{u:'alpha',v:'beta'});
assert.equal(explained.truth,true);assert.equal(explained.rows.length,2);
assert.equal(explained.rows[0].source,'alpha < 0');assert.equal(explained.rows[1].source,'beta > 2');
assert.equal(explained.tree.children[0].index,1);assert.equal(explained.tree.children[1].index,2);
assert.equal(inspect(geometry(['equal','u','0']),'u',{},1e-12).rows[0].sign,null,'Near-zero residuals remain undetermined');
assert.throws(()=>inspect(geometry(['equal','u','0']),'u',{},1,{}, {left:0}));
assert.throws(()=>inspect(geometry(['ex','v',['equal','u','v']]),'u',{},1));
assert.throws(()=>inspect(geometry(['equal',['expt','u','64'],'0']),'u',{},1e100),'Nonfinite inspection fails explicitly');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes(fs.readFileSync(path.join(root,'web/ui/visuals.js'),'utf8')));
assert.ok(!html.includes('data-visual="roots"'),'Preset gallery removed');
const source=['parser-source','solver-source'].map(id=>html.match(new RegExp(`<script id="${id}" type="text/plain">([\\s\\S]*?)</script>`))[1]).join('\n;\n');
const worker=new Worker(`
 const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;
 self.location={href:'file:///generic-geometry.js'};globalThis.fetch=()=>{throw Error('Unexpected network request');};
 self.postMessage=message=>parentPort.postMessage(message);
 ${source}
 parentPort.on('message',data=>self.onmessage({data}));
`,{eval:true});
function solve(formula,parameters='') {return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('CAD timeout')),30000);
 const error=e=>{clearTimeout(timer);reject(e);};worker.once('error',error);
 worker.once('message',m=>{clearTimeout(timer);worker.removeListener('error',error);if(m.error)reject(Error(m.error));else resolve(m.result);});
 worker.postMessage({data:{formula,parameters},preview:false});
});}
(async()=>{try {
 for(const [formula,parameters,axis,fixed,yes,no] of [
  ['t^4-5*t^2+4=0','','t',{},[-2,-1,1,2],[-1.5,0,.5]],
  ['(q < -1) or (q > 1 and q < 2)','','q',{},[-2,1.5],[-1,0,1,2]],
  ['not (r^2<=1)','','r',{},[-2,2],[-1,0,1]],
  ['exists witness: witness^2=alpha','','alpha',{},[0,.5,2],[-2,-.5]],
  ['forall u: exists v: (u^2<=1) => (v^2=alpha+beta*u)','','alpha',{beta:2},[2,3],[-1,1]],
  ['s^2+t^2>=1 and s^2+t^2<=4','','s',{t:0},[-2,-1,1,2],[-2.5,0,2.5]],
  ['x+y+z+w=0','','y',{x:1,z:2,w:-2},[-1],[0,1]],
  ['r^2<=a','a=sqrt(2)','r',{},[-1,0,1],[-2,2]],
 ]) {
  const result=await solve(formula,parameters);assert.equal(result.computed,true,formula);
  assert.ok(result.geometry,formula);
  const tree=context.SemiZeroCellTree.buildTree(result.cad.cells);
  const diagram=context.SemiZeroCellTree.layoutTree(tree.root,new Set(tree.nodes.keys()));
  assert.equal(diagram.nodes.length,result.cad.cells.length+1);
  assert.equal(diagram.edges.length,result.cad.cells.length);
  for(const {parent,child} of diagram.edges)assert.equal(child.node.id.split(',').slice(0,-1).join(','),parent.node.id);
  const coordinates=result.geometry.coordinates;
  const index=result.freeVariables.indexOf(axis),values=Object.fromEntries(Object.entries(fixed).map(([name,value])=>[coordinates[result.freeVariables.indexOf(name)],value]));
  const data=scan(result.geometry,coordinates[index],values,-3,3);
  for(const x of yes)assert.notEqual(inspect(result.geometry,coordinates[index],values,x).truth,false,`${formula} inspection at ${x}`);
  for(const x of no)assert.notEqual(inspect(result.geometry,coordinates[index],values,x).truth,true,`${formula} inspection at ${x}`);
  for(const x of yes)assert.ok(member(data,x),`${formula} includes ${x}`);
  for(const x of no)assert.ok(!member(data,x),`${formula} excludes ${x}`);
 }
 for(const [formula,truth] of [['forall t: t^2>=0',true],['exists t: t^2<0',false]]) {
  const result=await solve(formula);assert.equal(result.truth,truth);assert.deepEqual(result.geometry.coordinates,[]);
 }
 console.log('Generic polynomial/Boolean views, even roots, open boundaries, resource limits, arbitrary names, quantified CAD output, algebraic parameters, four-dimensional slices, and truth values passed.');
}finally{await worker.terminate();}})().catch(error=>{console.error(error);process.exitCode=1;});

// Exercise the real UI renderer and controls with a minimal DOM.
class Element {
 constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.textContent='';this.hidden=false;this.handlers={};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 querySelectorAll(tag){return this.children.flatMap(n=>[...(n.type==='number'&&tag==='input'?[n]:[]),...n.querySelectorAll(tag)]);}
 addEventListener(type,handler){this.handlers[type]=handler;}
 setAttribute(key,value){this[key]=value;}
 getAttribute(key){return this[key];}
}
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
const ui={document:{getElementById:node,createElement:()=>new Element()},setTimeout};vm.createContext(ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/cell-tree.js'),'utf8'),ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/visuals.js'),'utf8'),ui);
(async()=>{
 const view=ui.SemiZeroVisuals;let lang='en';view.mount({t:(key,params={})=>`${lang}:${key.replace(/\{(\w+)\}/g,(_,name)=>params[name]??`{${name}}`)}`});
 view.show({computed:true,freeVariables:['t'],geometry:{coordinates:['s0'],formula:['neq',['expt','s0','2'],'1']}});
 await view.render();assert.match(node('plot-drawing').innerHTML,/plot-excluded/);assert.equal(node('plot-y-control').hidden,true);
 view.show({computed:true,freeVariables:['a','b','c','d'],geometry:{coordinates:['s0','s1','s2','s3'],formula:['leq',['plus','s0','s1','s2','s3'],'0']}});
 await view.render();assert.equal(node('plot-slices').querySelectorAll('input').length,2);
 assert.match(node('plot-status').textContent,/not a projection/);
 node('plot-x').value='1';node('plot-x').handlers.change();await view.render();
 assert.notEqual(node('plot-x').value,node('plot-y').value,'Axes cannot coincide');
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:['equal','s1','0']}});await view.render();
 assert.match(node('plot-drawing').innerHTML,/plot-boundary/,'Horizontal equality curves survive the transposed sweep');
 node('plot-min').value='4';node('plot-max').value='-4';await view.render();
 assert.match(node('plot-status').textContent,/minimum less than maximum/);assert.equal(node('plot-drawing').innerHTML,'');
 node('plot-min').value='-2';node('plot-max').value='2';lang='de';await view.render();
 assert.match(node('plot-status').textContent,/^de:/);
 view.show({computed:true,truth:false,freeVariables:[]});await view.render();
 assert.match(node('plot-drawing').innerHTML,/plot-false/);assert.equal(node('plot-controls').hidden,true);
 view.show({computed:true,freeVariables:['x'],geometry:{coordinates:['s0'],formula:['equal',['expt','s0','1000'],'0']}});await view.render();
 assert.match(node('plot-status').textContent,/unavailable/);assert.equal(node('plot-drawing').innerHTML,'');
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:'true'}});
 const pending=view.render();view.show(null);await pending;
 assert.equal(node('visualization').hidden,true,'Editing hides the old view and cancels pending drawing');
 view.show({computed:false,freeVariables:['x']});assert.equal(node('visualization').hidden,true,'Uncomputed formulas are never plotted');
 // Linked cross-sections are drawn from the same formula at the selected height.
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:['leq',['plus',['expt','s0','2'],['expt','s1','2']],'1']}});
 node('plot-y-min').value='-1';node('plot-y-max').value='1';await view.render();
 assert.equal(node('plot-probe').hidden,false);
 assert.equal(node('plot-inspect-rows').children.length,0,'Inspection remains lazy while its disclosure is closed');
 node('plot-inspection').open=true;node('plot-inspection').handlers.toggle();
 assert.equal(node('plot-inspect-rows').children.length,1);
 const comparisonCell=node('plot-inspect-rows').children[0].children[0];
 assert.equal(comparisonCell.children[1].className,'inline-math');
 assert.equal(comparisonCell.children[0].textContent,'1. ');
 assert.match(node('plot-inspect-status').textContent,/True/,'The center of a disk is numerically inside');
 assert.match(node('plot-inspect-rows').children[0].children[1].textContent,/−/);
 assert.ok(node('plot-inspect-tree').children.length);
 const inspectedDrawing=node('plot-drawing').innerHTML;
 node('plot-inspect-slider').value='1000';node('plot-inspect-slider').handlers.input();
 assert.match(node('plot-inspect-status').textContent,/False/,'The selected point outside the disk is rejected');
 assert.equal(node('plot-drawing').innerHTML,inspectedDrawing,'Inspection reuses the main geometry');
 node('plot-inspect-slider').value='500';node('plot-inspect-slider').handlers.input();
 assert.equal((node('plot-cross-drawing').innerHTML.match(/plot-included/g)||[]).length,2,'Disk at height zero has two included endpoints');
 const baseDrawing=node('plot-drawing').innerHTML;
 node('plot-probe-slider').value='1000';node('plot-probe-slider').handlers.input();
 assert.equal((node('plot-cross-drawing').innerHTML.match(/plot-included/g)||[]).length,1,'Tangent cross-section is a singleton');
 assert.equal(node('plot-drawing').innerHTML,baseDrawing,'Probing reuses the main drawing');
 assert.match(node('plot-probe-overlay').innerHTML,/plot-probe-line/);
 assert.match(node('plot-probe-value').textContent,/y ≈ 1/);
 assert.match(node('plot-inspect-status').textContent,/Undetermined/,'A tangent point is not numerically certified');
 assert.match(node('plot-probe-overlay').innerHTML,/plot-inspect-line/);
 node('plot-inspection').open=false;node('plot-inspection').handlers.toggle();
 assert.doesNotMatch(node('plot-probe-overlay').innerHTML,/plot-inspect-line/,'Closing inspection removes its marker');
 node('solution-plot').getScreenCTM=()=>({inverse:()=>({})});
 node('solution-plot').createSVGPoint=()=>({matrixTransform(){return this;}});
 node('solution-plot').handlers.click({clientX:280,clientY:162});
 assert.equal(node('plot-probe-slider').value,'500','Plot click selects the corresponding height');
 assert.match(node('plot-cursor').textContent,/x ≈ 0.*y ≈ 0/);
 node('plot-zoom-in').handlers.click();await view.render();
 assert.equal(node('plot-min').value,'-1.5');assert.equal(node('plot-max').value,'1.5');
 assert.equal(node('plot-y-min').value,'-0.5');
 node('plot-right').handlers.click();await view.render();
 assert.equal(node('plot-min').value,'-0.75');assert.equal(node('plot-y-min').value,'-0.5','Horizontal pan preserves vertical bounds');
 node('plot-up').handlers.click();await view.render();
 assert.equal(node('plot-y-min').value,'-0.25');
 node('plot-min').value='invalid';node('plot-reset').handlers.click();await view.render();
 assert.equal(node('plot-min').value,'-3');assert.equal(node('plot-y-max').value,'3');
 node('plot-inspection').open=true;await view.render();
 assert.match(node('plot-inspect-status').textContent,/^de:/,'Numerical inspection follows locale changes');
 const cad={variables:['s0','s1'],cells:[...Array.from({length:70},(_,i)=>({id:String(i),depth:1,truth:i%2===0})),{id:'0,1',depth:2,truth:null}]};
 view.show({computed:true,freeVariables:[],truth:true,cad,mapping:{s0:{name:'alpha'},s1:{name:'beta'}}});
 assert.equal(node('cad-map').hidden,false);assert.equal(node('cad-tree-drawing').innerHTML,'','Cell tree stays lazy');
 node('cad-map').open=true;node('cad-map').handlers.toggle();
 assert.match(node('cad-tree-drawing').innerHTML,/data-cell-id="69"/,'All first-level cells remain accessible beyond 64');
 assert.doesNotMatch(node('cad-tree-drawing').innerHTML,/data-cell-id="0,1"/,'Descendants begin collapsed');
 assert.match(node('cad-tree-count').textContent,/70 of 71/);
 node('cad-tree-expand').handlers.click();
 assert.match(node('cad-tree-drawing').innerHTML,/data-cell-id="0,1"/);assert.match(node('cad-tree-count').textContent,/71 of 71/);
 assert.match(node('cad-tree-drawing').innerHTML,/cad-tree-edge/);
 assert.match(node('cad-tree-drawing').innerHTML,/cad-unknown/);
 node('cad-tree-collapse').handlers.click();assert.match(node('cad-tree-count').textContent,/70 of 71/);
 assert.equal(node('plot-navigation').hidden,true,'Truth values have no spatial navigation');
 assert.equal(node('plot-inspection').hidden,true,'Closed sentences retain their exact truth diagram');
 view.show(null);assert.equal(node('cad-map').hidden,true);assert.equal(node('cad-tree-drawing').innerHTML,'');
 assert.equal(view.plotCoordinate(10,20,{lo:-3,hi:3,ylo:-1,yhi:1}),null);
 assert.deepEqual(JSON.parse(JSON.stringify(view.plotCoordinate(280,162,{lo:-3,hi:3,ylo:-1,yhi:1}))),{x:0,y:0});
 assert.throws(()=>view.moveBounds({lo:-1e308,hi:1e308,ylo:-1,yhi:1},2),'Nonfinite navigation is rejected');
 console.log('Generic UI, independent bounds, navigation, linked sections, singleton sections, pointer coordinates, lazy trace cells, clipping notices, locale refresh, and cancellation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
