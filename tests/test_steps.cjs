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
  async fire(type, extra={}) {for(const handler of this.handlers.get(type)||[]) await handler({target:this,preventDefault(){},...extra});}
  setAttribute(name,value) {this[name]=value;}
  focus() {this.focused=true;}
  select() {}
}
const step=(title,latex)=>({title,latex,text:'Each row records the defining polynomial and isolating interval of a sample coordinate. These data specify a sample point within the cell.',state:'done',details:[]});
const result={cad:{cells:[{id:'0',truth:true}]},computed:true,truth:null,empty:false,freeVariables:['x','y'],approximations:[],signature:'F',resultLabel:'S',result:'R',quantifierFree:'Q',steps:[
  {...step('Polynomial extraction','P'),details:[{latex:'p_1=x^2-1'},{latex:'p_2=y-2'}]},
  {...step('Cylindrical algebraic decomposition','D'),tree:[{
    title:'Projection with respect to {variable}',params:{variable:'y'},state:'done',details:[{latex:'A'}],
    children:[{title:'Root isolation and cell construction: ({coordinates})',params:{coordinates:'x'},state:'done',latex:'B',notice:{text:'Recorded cells in this partial CAD; this is not the count of a fully lifted decomposition.'},details:[{text:'Section cell {cell}',params:{cell:'1'},latex:'C'}]}],
  }]},
  {...step('Truth evaluation','T'),details:[{latex:'CELL_TRUTH'}]},step('Quantifier elimination','Q'),
]};
const nodes=new Map(),renders=[];
const select=selector=>{if(!nodes.has(selector))nodes.set(selector,new Element());return nodes.get(selector);};
const form=select('#problem-form');
form.elements={formula:select('#formula')};
form.elements.formula.value='x=0';
let mode='success',pendingSolve;
const copied=[],savedLocales=[],wikiLocales=[];
const document={querySelector:select,querySelectorAll:()=>[],createElement:tag=>new Element(tag),documentElement:{}};
const context={
  document,navigator:{languages:['en-US'],clipboard:{writeText:async text=>copied.push(text)}},localStorage:{getItem:()=>null,setItem(key,value){savedLocales.push([key,value]);}},
  AbortController,DOMException,setTimeout,clearTimeout,addEventListener(){},
  FormData:class {constructor(form){this.data=Object.entries(form.elements).map(([key,field])=>[key,field.value]);}[Symbol.iterator](){return this.data[Symbol.iterator]();}},
  katex:{render(latex,element){renders.push(latex);element.textContent=latex;}},
  SemiZeroWiki:{render(){wikiLocales.push(document.documentElement.lang);}},
  SemiZeroWorkerClient:class {
    async request(preview,data,signal,progress) {
      assert.deepEqual(Object.keys(data), ['formula'], 'The browser submits only the formula');
      if(preview) return {freeVariables:['x','y'],signature:'F',formula:'P',parameters:[]};
      progress?.('Projecting polynomials');
      if(mode==='pending') return new Promise((resolve,reject)=>{
        pendingSolve={resolve,reject,progress};
        signal.addEventListener('abort',()=>reject(new DOMException('Canceled','AbortError')),{once:true});
      });
      if(mode==='approx') return {...structuredClone(result),freeVariables:['x_1'],approximations:[{decimal:'1.2e-8'},{decimal:'See the exact value'}]};
      if(mode==='error') throw new Error('Failure');
      if(mode==='closed') return {...structuredClone(result),freeVariables:[],truth:true};
      if(mode==='blocked') return {...structuredClone(result),computed:false,reason:'CAD exceeded its exact computation limits. Reduce the formula.'};
      return structuredClone(result);
    }
    dispose() {}
  },
};
context.window=context;vm.createContext(context);
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/i18n.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/app.js'),'utf8'),context);
(async()=>{
  await Promise.resolve();await Promise.resolve();
  const list=select('#steps'),tabs=()=>select('#step-navigation').children;
  const geometry=select('#visualization'),cadMap=select('#cad-map'),card=select('#result-card'),parking=select('#step-visuals');
  const active=()=>tabs().findIndex(tab=>tab['aria-selected']==='true');
  const go=async index=>tabs()[index].fire('click');
  assert.equal(tabs().length,5);assert.ok(tabs()[0].textContent.includes('User input'));
  assert.equal(active(),0);assert.equal(select('#input-step').hidden,false);assert.equal(select('#computation-step').hidden,true);
  assert.ok(tabs().slice(1).every(tab=>tab.disabled));assert.equal(select('#next-step').disabled,true);
  assert.equal(select('#previous-step').disabled,true);
  await tabs()[0].fire('keydown',{key:'End'});assert.equal(active(),0,'Unavailable stages cannot be selected with the keyboard');
  await form.fire('submit');
  assert.equal(active(),1);assert.equal(list.children.length,1,'Only one computation stage is mounted');
  assert.equal(select('#input-step').hidden,true);assert.equal(select('#computation-step').hidden,false);
  assert.equal(select('#step-count').textContent,'2 / 5');assert.ok(tabs().every(tab=>!tab.disabled));
  const first=list.children[0];
  const extractionDetails=first.children.find(element=>element.className==='extraction-details');
  assert.equal(first.className,'polynomial-extraction');assert.equal(extractionDetails.tagName,'div','Polynomial extraction has no folding control');
  assert.ok(first.children.every(element=>element.tagName!=='details'));
  const alignedPolynomials='\\begin{equation*}\\begin{aligned}p_1&=x^2-1\\\\p_2&=y-2\\end{aligned}\\end{equation*}';
  assert.ok(renders.includes(alignedPolynomials),'Extracted polynomial equations share one equals-aligned environment');
  assert.equal(extractionDetails.children.length,1,'The entire polynomial list is one centered math block');
  const strictMath={};vm.createContext(strictMath);vm.runInContext(fs.readFileSync(path.join(root,'web/vendor/katex.min.js'),'utf8'),strictMath);
  strictMath.katex.renderToString(alignedPolynomials,{displayMode:true,throwOnError:true});
  assert.ok(renders.includes('\\begin{equation*}P\\end{equation*}'),'The extraction formula also remains visible');
  assert.equal(geometry.parent,parking);assert.equal(cadMap.parent,parking);assert.equal(card.parent,parking);
  renders.length=0;await select('#next-step').fire('click');
  const second=list.children[0];
  assert.equal(active(),2);assert.equal(list.children.length,1);assert.notEqual(first,second);
  assert.equal(cadMap.parent,parking);assert.equal(geometry.parent,parking);
  assert.deepEqual(renders,['D','B'],'Only the selected CAD stage renders, with details deferred');
  const descendants=element=>element.children.flatMap(child=>[child,...descendants(child)]);
  const disclosures=descendants(second).filter(element=>element.className==='step-details');
  assert.equal(disclosures.length,2);
  for(const disclosure of disclosures){disclosure.open=true;await disclosure.fire('toggle');}
  assert.deepEqual(renders,['D','B','A','C']);
  cadMap.open=false;select('#plot-min').value='-1.25';
  await select('#next-step').fire('click');
  const truthStep=list.children[0];assert.equal(active(),3);assert.equal(cadMap.parent,truthStep);assert.equal(cadMap.open,true,'The cell table opens on the first visit to truth evaluation');assert.equal(geometry.parent,parking);
  assert.ok(!renders.includes('CELL_TRUTH'),'The cell table replaces the duplicate truth listing');
  cadMap.open=false;
  await select('#next-step').fire('click');
  const finalStep=list.children[0];assert.equal(active(),4);assert.equal(list.children.length,1);
  assert.equal(geometry.parent,finalStep);assert.equal(card.parent,finalStep);assert.equal(select('#next-step').disabled,true);
  assert.equal(select('#step-count').textContent,'5 / 5');
  select('#qe-result').open=true;const before=renders.length;await select('#qe-result').fire('toggle');
  assert.equal(renders.length,before+1);await select('#qe-result').fire('toggle');assert.equal(renders.length,before+1);
  await select('#copy-qe').fire('click');assert.equal(copied.at(-1),'F\\iff Q');
  await select('#copy-result').fire('click');assert.equal(copied.at(-1),'S = R');
  renders.length=0;
  await select('#previous-step').fire('click');assert.equal(list.children[0],truthStep);assert.equal(cadMap.parent,truthStep);assert.equal(cadMap.open,false,'Returning to truth evaluation preserves the disclosure state');
  cadMap.open=true;
  await go(2);assert.equal(list.children[0],second);assert.equal(cadMap.open,true);
  await go(0);assert.equal(list.children.length,0);assert.equal(select('#input-step').hidden,false);
  assert.equal(geometry.parent,parking);assert.equal(cadMap.parent,parking);assert.equal(card.parent,parking);
  assert.equal(form.elements.formula.value,'x=0');
  await go(4);assert.equal(list.children[0],finalStep);assert.equal(geometry.parent,finalStep);assert.equal(select('#qe-result').open,true);
  assert.equal(select('#plot-min').value,'-1.25');
  assert.equal(renders.length,0,'Returning to a stage reuses its formulas and controls');
  await go(1);assert.equal(list.children[0],first);assert.equal(extractionDetails.parent,first,'Extraction equations remain mounted when revisiting the step');assert.equal(renders.length,0);await go(4);
  await tabs()[4].fire('keydown',{key:'ArrowLeft'});assert.equal(active(),3);assert.equal(tabs()[3].focused,true);
  await tabs()[3].fire('keydown',{key:'Home'});assert.equal(active(),0);
  await tabs()[0].fire('keydown',{key:'End'});assert.equal(active(),4);
  for(const locale of ['de-DE','ru-RU','ja-JP','zh-CN']) {
    select('#language').value=locale;await select('#language').fire('change');
    assert.equal(document.documentElement.lang,locale);assert.equal(active(),4);assert.equal(list.children[0],finalStep);
    assert.equal(geometry.parent,finalStep);assert.equal(renders.length,0,'Locale changes preserve already-rendered mathematics');
    assert.equal(form.elements.formula.value,'x=0');
    assert.ok(tabs()[0].textContent.includes(context.SemiZeroI18n.t('User input',locale)));
    await go(2);assert.equal(list.children[0],second);
    assert.equal(second.children[0].children[0].textContent,context.SemiZeroI18n.t('Cylindrical algebraic decomposition',locale));
    assert.equal(second.children[0].children[1].textContent,context.SemiZeroI18n.t('Completed',locale));
    assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Section cell {cell}',locale,{cell:'1'})));
    assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Recorded cells in this partial CAD; this is not the count of a fully lifted decomposition.',locale)),'Count notices follow stage locale changes');
    await go(4);
  }
  assert.deepEqual(savedLocales.map(([,value])=>value),['de-DE','ru-RU','ja-JP','zh-CN'],'Language preferences persist for the new locales');
  assert.deepEqual(wikiLocales,['en-US','de-DE','ru-RU','ja-JP','zh-CN'],'Wiki refreshes on initial locale application and every language change');
  await go(0);await form.fire('input');
  assert.equal(active(),0);assert.equal(list.children.length,0);assert.ok(tabs().slice(1).every(tab=>tab.disabled));
  assert.equal(geometry.parent,parking);assert.equal(cadMap.parent,parking);assert.equal(card.parent,parking);
  form.elements.formula.value=Array(7).fill('x=0').join('\n');await form.fire('input');
  assert.ok(parseInt(form.elements.formula.style.height)>110);
  await form.fire('submit');assert.notEqual(list.children[0],first,'New results replace cached stage nodes');
  mode='pending';const solving=form.fire('submit');
  assert.equal(active(),0);assert.equal(select('#stop-button').hidden,false);assert.equal(select('#solve-button').disabled,true);
  assert.equal(select('#calculation-phase').textContent,context.SemiZeroI18n.t('Projecting polynomials','zh-CN'));
  await select('#stop-button').fire('click');await solving;
  assert.equal(select('#solve-button').disabled,false);assert.equal(select('#stop-button').hidden,true);assert.equal(active(),0);
  const phase=select('#calculation-phase').textContent;pendingSolve.progress('Constructing the result');
  assert.equal(select('#calculation-phase').textContent,phase);
  mode='blocked';await form.fire('submit');
  assert.equal(select('#result-card').hidden,true);assert.equal(select('#error-box').hidden,false);
  assert.equal(select('#result-status').textContent,context.SemiZeroI18n.t('Computation incomplete','zh-CN'));
  await go(4);assert.equal(list.children.length,1);assert.equal(geometry.parent,parking);assert.equal(card.parent,parking);
  mode='closed';await form.fire('submit');await go(3);
  const closedTruth=list.children[0];assert.equal(geometry.parent,parking,'Closed sentences have no solution geometry');assert.equal(cadMap.parent,closedTruth,'Closed truth and recorded cells share the same step');
  await go(4);assert.equal(geometry.parent,parking);assert.equal(card.parent,list.children[0]);
  await go(3);assert.equal(geometry.parent,parking);
  mode='approx';await form.fire('submit');
  assert.ok(renders.includes('{x_{1}}_{1}\\approx 1.2\\times10^{-8}'),'Approximate roots use scientific notation and preserve variable subscripts');
  assert.ok(select('#approximations').textContent.includes(context.SemiZeroI18n.t('See the exact value','zh-CN')),'Nonnumeric approximation notices stay localized');
  mode='error';await form.fire('submit');
  assert.equal(active(),0);assert.equal(select('#error-box').hidden,false);assert.equal(select('#input-step').hidden,false);
  assert.ok(tabs().slice(1).every(tab=>tab.disabled));
  console.log('Horizontal input-first navigation, one stage at a time, keyboard tabs, retained visualizations, lazy details, locale changes, copy, progress, cancellation, errors, and incomplete results passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
