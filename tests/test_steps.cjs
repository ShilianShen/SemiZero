/* Exercise the actual app events with a small DOM to count formula renders. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
class Element {
  constructor(tag='div') {
    this.tagName=tag;this.children=[];this.handlers=new Map();this.dataset={};this.style={};
    this.className='';this._text='';this.hidden=false;this.value='';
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
  addEventListener(type,handler) {
    if(!this.handlers.has(type))this.handlers.set(type,[]);
    this.handlers.get(type).push(handler);
  }
  async fire(type) {for(const handler of this.handlers.get(type)||[]) await handler({target:this,preventDefault(){}});}
  focus() {}
  select() {}
}
const step=(title,latex)=>({title,latex,text:'Each row describes an exact sample point and its isolating interval, rather than the full bounds of a cell.',state:'done',details:[]});
const result={computed:true,truth:null,empty:false,freeVariables:['x','y'],approximations:[],signature:'F',resultLabel:'S',result:'R',quantifierFree:'Q',steps:[
  step('Extract polynomials','P'),
  {...step('Construct cell decomposition','D'),tree:[{
    title:'Projection: eliminate {variable}',params:{variable:'y'},state:'done',details:[{latex:'A'}],
    children:[{title:'Isolation: obtain cells in ({coordinates})',params:{coordinates:'x'},state:'done',latex:'B',details:[{text:'Section cell {cell}',params:{cell:'1'},latex:'C'}]}],
  }]},
  step('Determine truth values','T'),step('Eliminate quantifiers','Q'),
]};
const nodes=new Map(),renders=[];
const select=selector=>{if(!nodes.has(selector))nodes.set(selector,new Element());return nodes.get(selector);};
const form=select('#problem-form');
form.elements={formula:{value:'x=0'},parameters:{value:''}};
const document={querySelector:select,querySelectorAll:()=>[],createElement:tag=>new Element(tag),documentElement:{}};
const context={
  document,navigator:{languages:['en-US'],clipboard:{writeText:async()=>{}}},localStorage:{getItem:()=>null,setItem(){}},
  AbortController,DOMException,setTimeout,clearTimeout,addEventListener(){},
  FormData:class {constructor(form){this.data=Object.entries(form.elements).map(([key,field])=>[key,field.value]);}[Symbol.iterator](){return this.data[Symbol.iterator]();}},
  katex:{render(latex,element){renders.push(latex);element.textContent=latex;}},
  SemiZeroWorkerClient:class {
    async request(preview) {return preview?{freeVariables:['x','y'],signature:'F',formula:'P',parameters:[]}:structuredClone(result);}
    dispose() {}
  },
};
context.window=context;vm.createContext(context);
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'web/i18n.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/app.js'),'utf8'),context);
(async()=>{
  await Promise.resolve();await Promise.resolve();
  await form.fire('submit');
  const list=select('#steps'),first=list.children[0];
  renders.length=0;
  await select('#next-step').fire('click');
  assert.equal(list.children[0],first,'Expanding preserves existing DOM nodes');
  assert.deepEqual(renders,['D','A','B','C'],'Only newly revealed formulas render');
  const second=list.children[1];
  await select('#next-step').fire('click');await select('#next-step').fire('click');
  assert.equal(list.children.length,4);
  assert.equal(list.children[3].className,'active');assert.equal(first.className,'');
  renders.length=0;
  await select('#show-all').fire('click');
  assert.equal(list.children.length,1);assert.equal(first.className,'active');
  await select('#show-all').fire('click');
  assert.equal(list.children[1],second);
  assert.equal(renders.length,0,'Re-expanding reuses all rendered formulas');
  await select('#show-all').fire('click');
  select('#language').value='zh-CN';await select('#language').fire('change');
  await select('#show-all').fire('click');
  assert.equal(renders.length,0,'Language changes translate text without rendering math again');
  assert.equal(second.children[0].children[0].textContent,context.SemiZeroI18n.t('Construct cell decomposition','zh-CN'));
  assert.equal(second.children[0].children[1].textContent,context.SemiZeroI18n.t('Completed','zh-CN'),'Status spans survive translation');
  assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Projection: eliminate {variable}','zh-CN',{variable:'y'})));
  assert.ok(second.textContent.includes(context.SemiZeroI18n.t('Section cell {cell}','zh-CN',{cell:'1'})));
  await form.fire('input');
  assert.equal(list.children.length,0,'Invalidating input releases old step nodes');
  await form.fire('submit');
  assert.notEqual(list.children[0],first,'A new result gets new nodes');
  console.log('Incremental step rendering, collapse/re-expand reuse, locale updates, and invalidation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
