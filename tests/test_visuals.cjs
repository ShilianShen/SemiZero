/* Numerical geometry must follow arbitrary computed formulas, not preset names. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const root=path.resolve(__dirname,'..'),context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/cell-table.js'),'utf8'),context);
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
const automatic=context.SemiZeroVisuals.automaticBounds;
const sampleData=(formula,coordinates=['u'])=>({computed:true,geometry:{formula,coordinates}});
const fittedRoot=automatic(sampleData(['equal','u','1000000']),{xi:0,yi:-1});
assert.ok(fittedRoot.lo<1000000&&fittedRoot.hi>1000000&&fittedRoot.lo>999000,'Large translated roots are fitted without starting near zero');
const fittedRoots=automatic(sampleData(['equal',['plus',['expt','u','4'],['times','-5',square],'4'],'0']),{xi:0,yi:-1});
assert.ok(fittedRoots.lo<-2&&fittedRoots.hi>2&&fittedRoots.hi<4,'All univariate roots fit with a margin');
const shiftedDisk=['leq',['plus',['expt',['difference','u','100'],'2'],['expt',['difference','v','200'],'2']],'1'];
const fittedDisk=automatic(sampleData(shiftedDisk,['u','v']),{xi:0,yi:1});
assert.ok(fittedDisk.lo<99&&fittedDisk.hi>101&&fittedDisk.lo>95&&fittedDisk.hi<105,'Off-origin components are found even when neither axis crosses the disk');
assert.ok(fittedDisk.ylo<199&&fittedDisk.yhi>201&&fittedDisk.ylo>195&&fittedDisk.yhi<205);
const sphere=sampleData(['leq',['plus',['expt','u','2'],['expt','v','2'],['expt','w','2']],'4'],['u','v','w']);
const fittedSlice=automatic(sphere,{xi:0,yi:1},{w:1});
assert.ok(fittedSlice.lo<-Math.sqrt(3)&&fittedSlice.hi>Math.sqrt(3)&&fittedSlice.hi<3,'Fitting uses the fixed slice coordinates');
for(const formula of ['true','false']) assert.deepEqual(JSON.parse(JSON.stringify(automatic(sampleData(formula),{xi:0,yi:-1}))),{lo:-3,hi:3,ylo:-3,yhi:3});
const certifiedPoint=sampleData(['equal','u','1000000']);certifiedPoint.cad={cells:[{truth:true,samples:[['u',['difference','u','1000000'],'-1000001','1000001']]}]};
assert.ok(automatic(certifiedPoint,{xi:0,yi:-1}).lo>999000,'CAD sample certificates can anchor the numerical window');
let sampleReads=0,formulaReads=0;
const cachedGeometry={coordinates:['u']};
Object.defineProperty(cachedGeometry,'formula',{get(){formulaReads++;return ['equal','u','1000000'];}});
const reusable={geometry:cachedGeometry};
Object.defineProperty(reusable,'cad',{get(){sampleReads++;return certifiedPoint.cad;}});
const fitted=automatic(reusable,{xi:0,yi:-1}),readsAfterFit=formulaReads;
const expectedLo=fitted.lo;fitted.lo=0;
assert.equal(automatic(reusable,{xi:0,yi:-1}).lo,expectedLo,'Callers cannot mutate the cached fitted window');
assert.equal(formulaReads,readsAfterFit,'An identical fitted view does not repeat numerical searches');
automatic(reusable,{xi:0,yi:-1},{v:1});
assert.equal(sampleReads,1,'Changing a slice reuses the refined CAD samples');
assert.ok(formulaReads>readsAfterFit,'Different fixed coordinates trigger a fresh boundary search');
const partialSample=sampleData('true',['u','v']);
partialSample.cad={cells:[{truth:true,samples:[['u','u','1000000','1000000'],['v',['unsupported','v'],'-1','1']]}]};
assert.deepEqual(JSON.parse(JSON.stringify(automatic(partialSample,{xi:0,yi:1}))),{lo:-3,hi:3,ylo:-3,yhi:3},'A partially decoded certificate cannot shift the viewport');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes(fs.readFileSync(path.join(root,'web/ui/visuals.js'),'utf8')));
assert.ok(!html.includes('data-visual="roots"'),'Preset gallery removed');
for(const id of ['plot-probe','plot-inspection','plot-cursor','plot-cross-section']) assert.ok(!html.includes(`id="${id}"`),'Removed visualization control: '+id);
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
  const tree=context.SemiZeroCellTable.buildTree(result.cad.cells);
  const bands=context.SemiZeroCellTable.layoutTable(tree.root,result.cad.variables.length);
  assert.equal(bands.rows.flat().filter(entry=>!entry.placeholder).length,result.cad.cells.length);
  for(const node of tree.nodes.values())if(node.cell)assert.equal(node.id.split(',').slice(0,-1).join(','),node.parent.id);
  const coordinates=result.geometry.coordinates;
  const index=result.freeVariables.indexOf(axis),values=Object.fromEntries(Object.entries(fixed).map(([name,value])=>[coordinates[result.freeVariables.indexOf(name)],value]));
  const data=scan(result.geometry,coordinates[index],values,-3,3);
  for(const x of yes)assert.ok(member(data,x),`${formula} includes ${x}`);
  for(const x of no)assert.ok(!member(data,x),`${formula} excludes ${x}`);
 }
 for(const [formula,truth] of [['forall t: t^2>=0',true],['exists t: t^2<0',false]]) {
  const result=await solve(formula);assert.equal(result.truth,truth);assert.deepEqual(result.geometry.coordinates,[]);
 }
 const translated=await solve('(x-100)^2+(y-200)^2<=1');
 const translatedBounds=automatic(translated,{xi:0,yi:1});
 assert.ok(translatedBounds.lo<99&&translatedBounds.hi>101&&translatedBounds.lo>95&&translatedBounds.hi<105,'Shipped CAD sample certificates fit translated components tightly');
 assert.ok(translatedBounds.ylo<199&&translatedBounds.yhi>201&&translatedBounds.ylo>195&&translatedBounds.yhi<205);
 const distantRay=automatic(await solve('x>=1000000'),{xi:0,yi:-1});
 assert.ok(distantRay.lo<1000000&&distantRay.hi>1000000&&distantRay.lo>999000,'Broad isolating brackets do not pull the viewport back to the origin');
 const movingPoint=await solve('x=z and y=0');
 const movingBounds=automatic(movingPoint,{xi:0,yi:2},{[movingPoint.geometry.coordinates[1]]:100});
 assert.ok(movingBounds.lo>95&&movingBounds.hi<105,'Sample points from a different fixed slice do not distort the fitted window');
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
let drawingYields=0;
const ui={document:{getElementById:node,createElement:()=>new Element()},setTimeout:(callback,delay)=>{drawingYields++;return setTimeout(callback,delay);}};vm.createContext(ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/cell-table.js'),'utf8'),ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/visuals.js'),'utf8'),ui);
(async()=>{
 const view=ui.SemiZeroVisuals;let lang='en';view.mount({t:(key,params={})=>`${lang}:${key.replace(/\{(\w+)\}/g,(_,name)=>params[name]??`{${name}}`)}`});
 async function choose(x,y) {
  node('plot-x').value=String(x);node('plot-y').value=String(y);
  node('plot-x').handlers.change();await view.render();
 }
 view.show({computed:true,freeVariables:['t'],geometry:{coordinates:['s0'],formula:['neq',['expt','s0','2'],'1']}});
 await view.render();assert.match(node('plot-drawing').innerHTML,/plot-excluded/);assert.equal(node('plot-y-control').hidden,true);
 assert.equal(node('solution-plot').viewBox,'0 80 560 200');assert.equal(node('solution-plot').hidden,false);
 view.show({computed:true,freeVariables:['a','b','c','d'],geometry:{coordinates:['s0','s1','s2','s3'],formula:['leq',['plus','s0','s1','s2','s3'],'0']}});
 await view.render();
 assert.equal(node('plot-x').value,'');assert.equal(node('plot-y').value,'');
 assert.equal(node('solution-plot').hidden,true);assert.equal(node('plot-drawing').innerHTML,'');
 assert.match(node('plot-status').textContent,/Select two different coordinates/);
 assert.equal(node('plot-slices').querySelectorAll('input').length,0);
 node('plot-x').value='2';node('plot-x').handlers.change();await view.render();
 assert.equal(node('plot-y').value,'','The other axis is not silently selected');
 assert.equal(node('solution-plot').hidden,true,'A single selected axis is insufficient');
 await choose(2,2);assert.equal(node('solution-plot').hidden,true,'Duplicate axes are rejected');
 assert.equal(node('plot-x').value,node('plot-y').value,'Invalid selections remain visible for correction');
 await choose(2,0);
 assert.equal(node('solution-plot').viewBox,'0 0 560 340');assert.equal(node('solution-plot').hidden,false);
 assert.match(node('plot-status').textContent,/not a projection/);
 let slices=node('plot-slices').querySelectorAll('input');
 assert.deepEqual(slices.map(input=>input.dataset.index),['1','3'],'Only non-axis coordinates need fixed values');
 const oldDrawing=node('plot-drawing').innerHTML;
 slices[0].value='2';await slices[0].handlers.input();
 assert.notEqual(node('plot-drawing').innerHTML,oldDrawing,'Fixed coordinates affect the plotted slice');
 await choose(0,3);slices=node('plot-slices').querySelectorAll('input');
 assert.equal(slices.find(input=>input.dataset.index==='1').value,'2','Fixed values survive axis changes');
 lang='de';await view.render();assert.equal(node('plot-x').value,'0');assert.equal(node('plot-y').value,'3');
 assert.match(node('plot-x').children[0].textContent,/^de:/,'Axis prompts follow locale changes');
 assert.match(node('plot-slices').children[0].children[0].textContent,/^de:/,'Fixed-coordinate labels follow locale changes without resetting values');
 await choose(0,0);await choose(2,0);
 assert.equal(node('plot-slices').querySelectorAll('input').find(input=>input.dataset.index==='1').value,'2','Fixed values survive an invalid axis selection');
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:['equal','s1','0']}});
 await view.render();assert.equal(node('solution-plot').hidden,false,'Two variables select their axes automatically');
 assert.equal(node('plot-x').value,'0');assert.equal(node('plot-y').value,'1');
 assert.equal(node('plot-x').children[0].textContent,'x','Automatic axis labels keep their variable names');
 await choose(0,1);
 assert.match(node('plot-drawing').innerHTML,/plot-boundary/,'Horizontal equality curves survive the transposed sweep');
 node('plot-min').value='4';node('plot-max').value='-4';await view.render();
 assert.match(node('plot-status').textContent,/minimum less than maximum/);assert.equal(node('solution-plot').hidden,true);
 node('plot-min').value='-2';node('plot-max').value='2';await view.render();assert.equal(node('solution-plot').hidden,false);
 view.show({computed:true,truth:false,freeVariables:[]});await view.render();
 assert.equal(node('visualization').hidden,true,'Closed sentences retain exact truth results without geometry');
 assert.equal(node('plot-settings').hidden,true);
 view.show({computed:true,freeVariables:['x'],geometry:{coordinates:['s0'],formula:['equal',['expt','s0','1000'],'0']}});await view.render();
 assert.match(node('plot-status').textContent,/unavailable/);assert.equal(node('plot-drawing').innerHTML,'');
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:'true'}});
 node('plot-x').value='0';node('plot-y').value='1';const pending=view.render();view.show(null);await pending;
 assert.equal(node('visualization').hidden,true,'Editing cancels pending drawing');
 view.show({computed:false,freeVariables:['x']});assert.equal(node('visualization').hidden,true,'Uncomputed formulas are never plotted');
 view.show({computed:true,freeVariables:['x','y'],geometry:{coordinates:['s0','s1'],formula:['leq',['plus',['expt','s0','2'],['expt','s1','2']],'1']}});
 await view.render();
 const initial={lo:Number(node('plot-min').value),hi:Number(node('plot-max').value),ylo:Number(node('plot-y-min').value),yhi:Number(node('plot-y-max').value)};
 assert.ok(initial.lo<-1&&initial.hi>1&&initial.ylo<-1&&initial.yhi>1,'Both axes receive fitted bounds');
 const completedDrawing=node('plot-drawing').innerHTML,yieldsAfterDrawing=drawingYields;
 lang='ja';await view.render();
 assert.equal(drawingYields,yieldsAfterDrawing,'Changing locale reuses the completed geometry without sweeping again');
 assert.equal(node('plot-drawing').innerHTML,completedDrawing);assert.match(node('plot-status').textContent,/^ja:/);
 node('plot-drawing').innerHTML='';await view.render();
 assert.equal(node('plot-drawing').innerHTML,completedDrawing,'Cleared drawing nodes recover from cached markup');
 assert.equal(drawingYields,yieldsAfterDrawing,'Restoring a cleared drawing does not repeat root searches');
 node('plot-y-min').value='-1';node('plot-y-max').value='1';await view.render();
 assert.ok(drawingYields>yieldsAfterDrawing,'Changing view bounds recomputes the geometry');
 assert.equal(node('plot-y-min').value,'-1','Rendering preserves manually adjusted bounds');
 node('plot-zoom-in').handlers.click();await view.render();
 assert.equal(Number(node('plot-min').value),initial.lo/2);assert.equal(Number(node('plot-max').value),initial.hi/2);assert.equal(node('plot-y-min').value,'-0.5');
 node('plot-right').handlers.click();await view.render();assert.equal(Number(node('plot-min').value),initial.lo/4);assert.equal(node('plot-y-min').value,'-0.5');
 node('plot-up').handlers.click();await view.render();assert.equal(node('plot-y-min').value,'-0.25');
 node('plot-min').value='invalid';node('plot-reset').handlers.click();await view.render();
 assert.equal(Number(node('plot-min').value),initial.lo);assert.equal(Number(node('plot-y-max').value),initial.yhi,'Reset restores the fitted window');
 assert.equal(node('plot-x').value,'0');assert.equal(node('plot-y').value,'1','Navigation retains the selected axes');
 const cad={variables:['s0','s1'],cells:[...Array.from({length:70},(_,i)=>({id:String(i),depth:1,truth:i%2===0})),{id:'0,1',depth:2,truth:null}]};
 view.show({computed:true,freeVariables:[],truth:true,cad,mapping:{s0:{name:'alpha'},s1:{name:'beta'}}});
 assert.equal(node('cad-map').hidden,false);assert.equal(node('cad-cell-table').children.length,0,'Cell table stays lazy');
 node('cad-map').open=true;node('cad-map').handlers.toggle();
 const descendants=element=>element.children.flatMap(child=>[child,...descendants(child)]);
 const buttons=descendants(node('cad-cell-table')).filter(element=>element.dataset.cellPlaceholder==='false');
 assert.equal(buttons.length,71);assert.ok(buttons.some(button=>button.dataset.cellId==='69'));
 assert.ok(buttons.some(button=>button.dataset.cellId==='0,1'&&button.className.includes('cad-kept')));
 assert.equal(node('visualization').hidden,true);
 view.show(null);assert.equal(node('cad-map').hidden,true);assert.equal(node('cad-cell-table').children.length,0);
 assert.throws(()=>view.moveBounds({lo:-1e308,hi:1e308,ylo:-1,yhi:1},2));
 assert.equal(view.inspectFormula,undefined);assert.equal(view.plotCoordinate,undefined);
 assert.ok([...nodes.keys()].every(id=>!/^plot-(?:probe|inspect|cross|cursor)/.test(id)),'Removed controls have no runtime references');
 assert.equal(node('solution-plot').handlers.click,undefined,'Plot clicks do not open point inspectors');
 console.log('Explicit distinct axes, fixed slice values, number lines, coordinate changes, navigation, locale refresh, lazy CAD cells, removed inspectors, and cancellation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
