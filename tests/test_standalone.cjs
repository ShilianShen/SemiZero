const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = html.match(/<script id="solver-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
const katexSource = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context = {postMessage: message => { context.reply = message; }};
context.self = context;
vm.createContext(context);
vm.runInContext(source, context, {timeout:8000});
vm.runInContext(katexSource, context);
const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
vm.runInContext(scripts[1][1], context);
const i18n=context.SemiZeroI18n;
function decodeAttribute(value) {
  const entities={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"};
  return value.replace(/&(#x[\da-f]+|#\d+|lt|gt|amp|quot|apos);/gi,(_,entity)=>
    entity[0]==='#' ? String.fromCodePoint(entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1))) : entities[entity.toLowerCase()]);
}
assert.deepEqual(Array.from(i18n.locales),['en-US','zh-CN']);
assert.equal(i18n.detect(null,['zh-CN','en-US']),'zh-CN');
assert.equal(i18n.detect('en-US',['zh-CN']),'en-US');
assert.equal(i18n.detect('invalid',['fr-FR','en-GB','zh-CN']),'en-US');
assert.equal(i18n.detect(null,['fr-FR']),'en-US');
assert.equal(i18n.detect(null,['zh-Hans-CN']),'zh-CN');
assert.equal(i18n.normalize('EN_us'),'en-US');
const translated=new Set(i18n.keys);
function checkTranslation(key) {
  assert.ok(translated.has(key),`Missing translation: ${key}`);
  assert.equal(i18n.t(key,'en-US'),key);
  const chinese=i18n.t(key,'zh-CN');
  assert.notEqual(chinese,key,`Untranslated Chinese message: ${key}`);
  const parameters=s=>Array.from(new Set(Array.from(s.matchAll(/\{(\w+)\}/g),m=>m[1]))).sort();
  assert.deepEqual(parameters(chinese),parameters(key),`Mismatched placeholders: ${key}`);
}
for (const key of i18n.keys) checkTranslation(key);
for (const match of html.matchAll(/data-i18n(?:-(?:aria-label|title|content))?="([^"]*)"/g)) checkTranslation(decodeAttribute(match[1]));
for (const match of fs.readFileSync(path.join(root,'web/solver.js'),'utf8').matchAll(/\bfail\('([^']*)'/g)) checkTranslation(match[1]);
assert.equal(i18n.t('1.189207115','zh-CN'),'1.189207115');
let cases=0, formulas=0;
const definitionFormulas=Array.from(html.matchAll(/data-definition-math="([^"]*)"/g),match=>decodeAttribute(match[1]));
assert.equal(definitionFormulas.length,6);
for (const formula of definitionFormulas) { context.katex.renderToString(formula,{throwOnError:true}); formulas++; }
const definitions=html.match(/<details id="definitions"[\s\S]*?<\/details>/)[0];
assert.equal(Array.from(definitions.matchAll(/<article class="definition-card">/g)).length,6);
const references=Array.from(definitions.matchAll(/<a[^>]*href="(https:[^"]+)"[^>]*>/g),match=>match[0]);
assert.equal(references.length,6);
for (const reference of references) {
  assert.match(reference,/target="_blank"/);
  assert.match(reference,/rel="noopener noreferrer"/);
}
const solve = data => {
  context.self.onmessage({data:{data,preview:false}});
  if (context.reply.error) throw new Error(context.reply.error);
  const result = context.reply.result;
  for (const step of result.steps) { checkTranslation(step.title); checkTranslation(step.text); }
  for (const formula of [result.formula,result.projected,result.result,...result.steps.map(s=>s.latex)]) {
    context.katex.renderToString(formula, {throwOnError:true}); formulas++;
  }
  cases++;
  return result;
};
const finite = (formula, expected, options={}) => {
  const actual=solve({formula,...options});
  assert.equal(actual.finite,true,formula);
  assert.deepEqual(Array.from(actual.approximations,r=>r.exact),expected.map(s=>context.Algebrite.run(`printlatex(simplify(${s}))`)),formula);
  assert.equal(actual.graph_certified,false);
  return actual;
};
const region = (formula, expected) => assert.equal(solve({formula}).result,expected,formula);
const ray = (lo,hi,lc=false,hc=false) => `\\left${lc?'[':'('}${lo},\\;${hi}\\right${hc?']':')'}`;
const join = (...sets) => sets.join('\\,\\cup\\,');
finite('y=x^2-a and x>=0',['sqrt(4*sqrt(2))/2'],{parameters:'a=sqrt(2)'});
finite('(x-1)*y=x^2-1 and x!=1',['-1']);
finite('y=x^2+1',[]);
finite('y=2',[]);
finite('y=(x-2)^2',['2']);
finite('y=-x^2+1',['-1','1']);
finite('y=0.1*x-0.3',['3']);
finite('y=x-b',['1+sqrt(2)'],{parameters:'a=sqrt(2)\nb=a+1'});
finite('y=x^2-2*sqrt(2)*x+2',['sqrt(2)']);
finite('y=x^2-1 and -1<=x<=1',['-1','1']);
finite('y=x^2-1 and -1<x<1',[]);
finite('y=x^2-2 and x<=sqrt(2)',['-sqrt(2)','sqrt(2)']);
finite('y=x-sqrt(2) and x>sqrt(2)',[]);
finite('y^2=x and y>=0',['0']);
finite('y^2=x+1 and y>=0',['-1']);
finite('(y=x and x>=0) or (y=-x and x<0)',['0']);
finite('y=x or y=-x',['0']);
finite('not(y!=x)',['0']);
finite('x*y=1',[]);
finite('y=x^2+1/100000000000*x',['-1/100000000000','0']);
finite('y=x-1/100000000000 and x>0',['1/100000000000']);
finite('y=x-sqrt(2) and x<sqrt(2)-1/100000000000',[]);
finite('y=x^2-a and x≥0',['sqrt(4*sqrt(2))/2'],{parameters:'a=sqrt(2)'});
region('y=0','\\mathbb{R}');
region('y=0 and -1<=x<=1',ray('-1','1',true,true));
region('y=0 and x>2 and x<1','\\varnothing');
region('y=0 and x!=0',join(ray('-\\infty','0'),ray('0','\\infty')));
region('y=0 and not(x^2<=1)',join(ray('-\\infty','-1'),ray('1','\\infty')));
region('y=0 and (x<0 or x>1)',join(ray('-\\infty','0'),ray('1','\\infty')));
region('y=0 and (x<=0 or x>=0)','\\mathbb{R}');
region('y=0 and (x<0 or x>0)',join(ray('-\\infty','0'),ray('0','\\infty')));
region('y=1 and x<0 or y=0 and x>=2',ray('2','\\infty',true));
region('not(y=x or x<0)',ray('0','\\infty'));
region('y=0 and (x<0 or x=0)',ray('-\\infty','0',false,true));
region('y=0 and (x>0 or x=0)',ray('0','\\infty',true));
region('y=0 and x^2<=2',ray('-\\sqrt{2}','\\sqrt{2}',true,true));
region('y=0 and x/(-2)<1',ray('-2','\\infty'));
region('y*x^3=0','\\mathbb{R}');
region('y=0 and (x=0 or x=1)','\\left\\{0,\\;1\\right\\}');
region('true','\\mathbb{R}');
region('false','\\varnothing');
region('not false','\\mathbb{R}');
region('not true','\\varnothing');
region('y=0 && !(x<0 || x>1)',ray('0','1',true,true));
region('y=0 ∧ ¬(x<0 ∨ x>1)',ray('0','1',true,true));
for (const formula of ['y=x^3-1','y=sqrt(x)','sqrt(y)=x','y=x/(x-1)','y=(y-x)/y','y^-1=x','y=sin(x)','y=2x','y=x+','(y=x','y=1/0','y=x^0.5','y=x and','x^2-1',"__import__('os')=0",'y=t']) {
  assert.throws(()=>solve({formula}),undefined,formula);cases++;
}
for (const parameters of ['a=sqrt(-1)','a=x','a=y','a=2\na=3','a=b\nb=2','x=1','y=0','and=1']) {
  assert.throws(()=>solve({formula:'y=x-a',parameters}));cases++;
}
context.self.onmessage({data:{data:{formula:'y=x^2-a and x>=0',parameters:'a=sqrt(2)'},preview:true}});
assert.ok(context.reply.result.formula.includes('y'));
assert.ok(context.reply.result.projected.includes('0'));
assert.equal(context.reply.result.steps,undefined);
assert.ok(!/<(?:input|textarea)\b[^>]*name="(?:variable|domain)"/.test(html),'No variable or domain declaration fields');
assert.ok(/<textarea\b[^>]*name="formula"/.test(html),'Graph formula input is present');
for (const data of [
  {formula:'y=x+missing'},
  {formula:'y=2x'},
  {formula:'y=x',parameters:'a=2\na=3'},
]) {
  context.self.onmessage({data:{data,preview:false}});
  const error=context.reply;
  checkTranslation(error.errorKey);
  const chinese=i18n.t(error.errorKey,'zh-CN',error.errorParams);
  assert.match(chinese,/[\u3400-\u9fff]/);
  assert.ok(!/\{\w+\}/.test(chinese));
  for (const value of Object.values(error.errorParams)) assert.ok(chinese.includes(value));
  assert.equal(i18n.t(error.errorKey,'en-US',error.errorParams),error.error);
}
assert.ok(!/<(?:script|link)[^>]+(?:src|href)=/i.test(html),'No external script/style resources');
for (const style of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
  assert.ok(!/url\((?!data:)[^)]+\)/.test(style[1]),'All CSS font URLs must be data URLs');
}
assert.ok(!/\b(?:fetch|importScripts)\s*\(/.test(source),'Embedded worker must be self-contained');
const appSource=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).at(-1)[1];
assert.ok(!/\bfetch\s*\(/.test(appSource),'No API or network requests');
assert.ok(html.includes('Permission is hereby granted'),'Third-party licenses embedded');
// Exercise the actual bundled worker code in an isolated thread as well.
const {Worker}=require('node:worker_threads');
const worker=new Worker(`
  const {parentPort}=require('node:worker_threads');
  globalThis.self=globalThis;
  self.postMessage=message=>parentPort.postMessage(message);
  ${source}
  parentPort.on('message',data=>self.onmessage({data}));
`,{eval:true});
const timer=setTimeout(()=>{worker.terminate();throw new Error('Embedded worker timed out');},8000);
worker.once('message',message=>{
  clearTimeout(timer); worker.terminate();
  assert.equal(message.error,undefined);
  assert.equal(message.result.approximations[0].exact,'-1');
  console.log(`${cases} solver cases passed; ${formulas} formulas rendered; ${i18n.keys.length} bilingual messages, standalone resources, and isolated worker verified.`);
});
worker.once('error',error=>{clearTimeout(timer);throw error;});
worker.postMessage({data:{formula:'(x-1)*y=x^2-1 and x!=1'},preview:false});
