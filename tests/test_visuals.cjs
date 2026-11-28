/* Numerical geometry must follow arbitrary computed formulas, not preset names. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const root=path.resolve(__dirname,'..'),context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'web/visuals.js'),'utf8'),context);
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
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes(fs.readFileSync(path.join(root,'web/visuals.js'),'utf8')));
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
  const coordinates=result.geometry.coordinates;
  const index=result.freeVariables.indexOf(axis),values=Object.fromEntries(Object.entries(fixed).map(([name,value])=>[coordinates[result.freeVariables.indexOf(name)],value]));
  const data=scan(result.geometry,coordinates[index],values,-3,3);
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
 constructor(){this.children=[];this.dataset={};this.value='';this.textContent='';this.hidden=false;this.handlers={};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 querySelectorAll(tag){return this.children.flatMap(n=>[...(n.type==='number'&&tag==='input'?[n]:[]),...n.querySelectorAll(tag)]);}
 addEventListener(type,handler){this.handlers[type]=handler;}
}
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
const ui={document:{getElementById:node,createElement:()=>new Element()},setTimeout};vm.createContext(ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/visuals.js'),'utf8'),ui);
(async()=>{
 const view=ui.SemiZeroVisuals;let lang='en';view.mount({t:key=>`${lang}:${key}`});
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
 console.log('Generic UI rendering, axis selection, slices, view validation, locale refresh, truth display, failure recovery, and stale-view cancellation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
