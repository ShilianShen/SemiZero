/* Exercise the actual app events with a small DOM to count formula renders. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
class Element {
  constructor(tag='div') {
    this.tagName=tag;this.children=[];this.handlers=new Map();this.dataset={};this.style={};
    this.className='';this._text='';this.hidden=false;this.value='';this.open=false;this.disabled=false;
    this.classList={toggle:(name,enabled)=>{
      const classes=new Set(this.className.split(' ').filter(Boolean));
      if(enabled) classes.add(name);else classes.delete(name);
      this.className=Array.from(classes).join(' ');
    }};
  }
  set textContent(text) {this.replaceChildren();this._text=String(text);}
  get textContent() {return this._text+this.children.map(child=>child.textContent).join('');}
  append(...children) {
    for(const child of children) {child.remove();child.parent=this;this.children.push(child);}
  }
  replaceChildren(...children) {
    for(const child of this.children) child.parent=null;
    this.children=[];this._text='';this.append(...children);
  }
  remove() {
    if(this.parent) this.parent.children.splice(this.parent.children.indexOf(this),1);
    this.parent=null;
  }
  get lastElementChild() {return this.children.at(-1);}
  get scrollHeight() {return this.value.split('\n').length*26+20;}
  addEventListener(type,handler) {
    if(!this.handlers.has(type))this.handlers.set(type,[]);
    this.handlers.get(type).push(handler);
  }
  async fire(type) {for(const handler of this.handlers.get(type)||[]) await handler({target:this,preventDefault(){}});}
  focus() {}
  select() {}
}
const step=(title,latex)=>({title,latex,text:'Each row records the defining polynomial and isolating interval of a sample coordinate. These data specify a sample point within the cell.',state:'done',details:[]});
const result={computed:true,truth:null,empty:false,freeVariables:['x','y'],approximations:[],signature:'F',resultLabel:'S',result:'R',quantifierFree:'Q',steps:[
  step('Polynomial extraction','P'),
  {...step('Cylindrical algebraic decomposition','D'),tree:[{
    title:'Projection with respect to {variable}',params:{variable:'y'},state:'done',details:[{latex:'A'}],
    children:[{title:'Root isolation and cell construction: ({coordinates})',params:{coordinates:'x'},state:'done',latex:'B',details:[{text:'Section cell {cell}',params:{cell:'1'},latex:'C'}]}],
  }]},
  step('Truth evaluation','T'),step('Quantifier elimination','Q'),
]};
const nodes=new Map(),renders=[];
const select=selector=>{if(!nodes.has(selector))nodes.set(selector,new Element());return nodes.get(selector);};
const form=select('#problem-form');
form.elements={formula:select('#formula'),parameters:select('#parameters')};
form.elements.formula.value='x=0';
let mode='success',pendingSolve;
const copied=[];
const document={querySelector:select,querySelectorAll:()=>[],createElement:tag=>new Element(tag),documentElement:{}};
const context={
  document,navigator:{languages:['en-US'],clipboard:{writeText:async text=>copied.push(text)}},localStorage:{getItem:()=>null,setItem(){}},
  AbortController,DOMException,setTimeout,clearTimeout,addEventListener(){},
  FormData:class {constructor(form){this.data=Object.entries(form.elements).map(([key,field])=>[key,field.value]);}[Symbol.iterator](){return this.data[Symbol.iterator]();}},
  katex:{render(latex,element){renders.push(latex);element.textContent=latex;}},
  SemiZeroWorkerClient:class {
    async request(preview,data,signal,progress) {
      if(preview) return {freeVariables:['x','y'],signature:'F',formula:'P',parameters:[]};
      progress?.('Projecting polynomials');
      if(mode==='pending') return new Promise((resolve,reject)=>{
        pendingSolve={resolve,reject,progress};
        signal.addEventListener('abort',()=>reject(new DOMException('Canceled','AbortError')),{once:true});
      });
      if(mode==='closed') return {...structuredClone(result),freeVariables:[],truth:true};
      if(mode==='blocked') return {...structuredClone(result),computed:false,reason:'CAD exceeded its exact computation limits. Reduce the formula.'};
      return structuredClone(result);
    }
    dispose() {}
  },
};
context.window=context;vm.createContext(context);
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'web/i18n.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/math.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/app.js'),'utf8'),context);
(async()=>{
  await Promise.resolve();await Promise.resolve();
  await form.fire('submit');
  const list=select('#steps'),first=list.children[0];
  const geometry=select('#visualization'),cadMap=select('#cad-map'),parking=select('#step-visuals');
  assert.equal(geometry.parent,parking,'The solution view waits for its corresponding step');
  assert.equal(cadMap.parent,parking,'The cell overview waits for the CAD step');
  assert.equal(select('#qe-result').open,false,'The equivalent formula starts collapsed');
  const previous=renders.length;
  select('#qe-result').open=true;await select('#qe-result').fire('toggle');
  assert.equal(renders.length,previous+1,'The equivalent formula renders on demand');
  select('#qe-result').open=false;await select('#qe-result').fire('toggle');
  select('#qe-result').open=true;await select('#qe-result').fire('toggle');
  assert.equal(renders.length,previous+1,'Reopening the equivalent formula reuses its math');
  await select('#copy-qe').fire('click');assert.equal(copied.at(-1),'F\\iff Q');
  renders.length=0;
  await select('#next-step').fire('click');
  assert.equal(list.children[0],first,'Expanding preserves existing DOM nodes');
  assert.deepEqual(renders,['D','B'],'Detailed polynomial and sample rows remain deferred');
  const second=list.children[1];
  assert.equal(cadMap.parent,second,'Visited cells belong to the CAD step');
  assert.equal(geometry.parent,parking,'Revealing CAD does not reveal the final solution view');
  const descendants=element=>element.children.flatMap(child=>[child,...descendants(child)]);
  const disclosures=descendants(second).filter(element=>element.className==='step-details');
  assert.equal(disclosures.length,2);
  for(const disclosure of disclosures) {disclosure.open=true;await disclosure.fire('toggle');}
  assert.deepEqual(renders,['D','B','A','C'],'Computation details render only when explicitly opened');
  await select('#next-step').fire('click');await select('#next-step').fire('click');
  assert.equal(list.children.length,4);
  assert.equal(geometry.parent,list.children[3],'Solution geometry belongs to quantifier elimination');
  cadMap.open=true;select('#plot-min').value='-1.25';select('#plot-probe-slider').value='725';
  assert.equal(list.children[3].className,'active');assert.equal(first.className,'');
  renders.length=0;
  await select('#show-all').fire('click');
  assert.equal(list.children.length,1);assert.equal(first.className,'active');
  assert.equal(geometry.parent,parking,'Collapsing steps keeps plot controls attached to the document');
  assert.equal(cadMap.parent,parking);
  await select('#show-all').fire('click');
  assert.equal(list.children[1],second);
  assert.equal(cadMap.parent,second);assert.equal(cadMap.open,true,'The cell disclosure keeps its state');
  assert.equal(geometry.parent,list.children[3]);
  assert.equal(select('#plot-min').value,'-1.25');assert.equal(select('#plot-probe-slider').value,'725','Re-expanding preserves the cross-section');
  assert.equal(renders.length,0,'Re-expanding reuses all rendered formulas');
  await select('#show-all').fire('click');
  for(const locale of ['de-DE','zh-CN']) {
    select('#language').value=locale;await select('#language').fire('change');
    await select('#show-all').fire('click');
    assert.equal(document.documentElement.lang,locale);
    assert.equal(form.elements.formula.value,'x=0','Language changes preserve formula input');
    assert.equal(renders.length,0,'Language changes translate text without rendering math again');
    assert.equal(list.children[1],second,'Language changes preserve expanded step nodes');
    assert.equal(cadMap.parent,second);assert.equal(geometry.parent,list.children[3],'Locale changes preserve visualization placement');
    assert.equal(second.children[0].children[0].textContent,context.SemiZeroI18n.t('Cylindrical algebraic decomposition',locale));
    assert.equal(second.children[0].children[1].textContent,context.SemiZeroI18n.t('Completed',locale),'Status spans survive translation');
    assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Projection with respect to {variable}',locale,{variable:'y'})));
    assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Section cell {cell}',locale,{cell:'1'})));
    if(locale==='de-DE') await select('#show-all').fire('click');
  }
  await form.fire('input');
  assert.equal(list.children.length,0,'Invalidating input releases old step nodes');
  assert.equal(geometry.parent,parking);assert.equal(cadMap.parent,parking,'Input edits release steps without discarding visual controls');
  form.elements.formula.value=Array(7).fill('x=0').join('\n');
  await form.fire('input');
  assert.ok(parseInt(form.elements.formula.style.height)>110,'Multiline formulas grow beyond the initial height');
  await form.fire('submit');
  assert.notEqual(list.children[0],first,'A new result gets new nodes');
  mode='pending';
  const solving=form.fire('submit');
  assert.equal(select('#stop-button').hidden,false);assert.equal(select('#solve-button').disabled,true);
  assert.equal(select('#calculation-phase').textContent,context.SemiZeroI18n.t('Projecting polynomials','zh-CN'));
  await select('#stop-button').fire('click');await solving;
  assert.equal(select('#solve-button').disabled,false);assert.equal(select('#stop-button').hidden,true);
  assert.equal(select('#empty-title').textContent,context.SemiZeroI18n.t('Calculation stopped','zh-CN'));
  const phase=select('#calculation-phase').textContent;
  pendingSolve.progress('Constructing the result');
  assert.equal(select('#calculation-phase').textContent,phase,'Canceled progress cannot change the page');
  mode='blocked';await form.fire('submit');
  assert.equal(select('#result-card').hidden,true,'An incomplete run does not show an unevaluated set as a result');
  assert.equal(select('#error-box').hidden,false);
  assert.equal(select('#result-status').textContent,context.SemiZeroI18n.t('Computation incomplete','zh-CN'));
  assert.equal(geometry.parent,parking);assert.equal(cadMap.parent,parking,'Incomplete runs do not attach computed visualizations');
  mode='closed';await form.fire('submit');
  await select('#next-step').fire('click');await select('#next-step').fire('click');
  assert.equal(geometry.parent,list.children[2],'Closed-sentence truth belongs to truth evaluation');
  const truthStep=list.children[2];await select('#next-step').fire('click');
  assert.equal(geometry.parent,truthStep,'Revealing quantifier elimination does not move a truth-value view');
  console.log('Step-associated visualizations, retained controls, truth placement, lazy math and details, node reuse, locale updates, copy, multiline input, progress, stop, and incomplete-result states passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
