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
  for (const formula of [result.formula,result.domain,result.result,...result.steps.map(s=>s.latex)]) {
    context.katex.renderToString(formula, {throwOnError:true}); formulas++;
  }
  cases++;
  return result;
};
const roots = (expression, expected, options={}) => {
  const actual = solve({expression,...options});
  assert.deepEqual(Array.from(actual.approximations, r=>r.exact), expected.map(s=>context.Algebrite.run(`printlatex(simplify(${s}))`)), expression);
  return actual;
};
roots('x^2-a',['sqrt(4*sqrt(2))/2'],{parameters:'a=sqrt(2)',domain:'x>=0'});
const canceled=roots('(x^2-1)/(x-1)',['-1']);
assert.match(canceled.effective_domain,/setminus.*1/);
assert.equal(solve({expression:'(x-1)/(x-1)-1'}).result,'\\mathbb{R}\\setminus \\left\\{1\\right\\}');
for (const expression of ['x^2+1','2','1/(1/x)','(1/x)^(-1)','0*(1/x)+x']) assert.equal(solve({expression}).empty,true,expression);
assert.equal(solve({expression:'0'}).result,'\\mathbb{R}');
roots('(x-2)^2',['2']);
roots('-x^2+1',['-1','1']);
roots('0.1*x-0.3',['3']);
roots('t-b',['1+sqrt(2)'],{variable:'t',parameters:'a=sqrt(2)\nb=a+1'});
roots('x^2-2*sqrt(2)*x+2',['sqrt(2)']);
roots('x^2-1',['-1','1'],{domain:'x>=-1 and x<=1'});
roots('x^2-1',[],{domain:'x>-1 and x<1'});
roots('x^2-2',['-sqrt(2)','sqrt(2)'],{domain:'x<=sqrt(2)'});
roots('x-sqrt(2)',[],{domain:'x>sqrt(2)'});
assert.equal(solve({expression:'0',domain:'x>2 and x<1'}).empty,true);
assert.equal(solve({expression:'0/x',domain:'x=0'}).empty,true);
assert.equal(solve({expression:'(sqrt(8)-2*sqrt(2))*x'}).result,'\\mathbb{R}');
// Close, distinct roots and boundaries must not merge through a float epsilon.
roots('(x-1/100000000000)/(x-2/100000000000)',['1/100000000000']);
roots('x^2+1/100000000000*x',['-1/100000000000','0']);
roots('x-1/100000000000',['1/100000000000'],{domain:'x>0'});
roots('x-sqrt(2)',[],{domain:'x<sqrt(2)-1/100000000000'});
for (const expression of ['x^3-1','sqrt(x)','sqrt(x)^2','sin(x)','2x','x+','(x+1','1/0','x^0.5',"__import__('os')"]) {
  assert.throws(()=>solve({expression}),undefined,expression); cases++;
}
for (const parameters of ['a=sqrt(-1)','a=x','a=2\na=3','a=b\nb=2']) {
  assert.throws(()=>solve({expression:'x-a',parameters})); cases++;
}
context.self.onmessage({data:{data:{expression:'x^2-a',parameters:'a=sqrt(2)'},preview:true}});
assert.ok(context.reply.result.formula.includes('sqrt'));
assert.equal(context.reply.result.steps,undefined);
for (const data of [
  {expression:'x+missing'},
  {expression:'2x'},
  {expression:'x',parameters:'a=2\na=3'},
  {expression:'t',variable:'t',domain:'0<t'},
]) {
  context.self.onmessage({data:{data,preview:false}});
  const error=context.reply;
  checkTranslation(error.errorKey);
  const chinese=i18n.t(error.errorKey,'zh-CN',error.errorParams);
  assert.match(chinese,/[\u3400-\u9fff]/);
  assert.ok(!/\{\w+\}/.test(chinese),'Error parameters must be interpolated');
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
worker.postMessage({data:{expression:'(x^2-1)/(x-1)'},preview:false});
