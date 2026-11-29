const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const parserSource = html.match(/<script id="parser-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
const source = parserSource + '\n;\n' + html.match(/<script id="solver-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
const previewSource = parserSource + '\n;\n' + html.match(/<script id="preview-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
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
assert.deepEqual(Array.from(i18n.locales),['en-US','zh-CN','de-DE','ru-RU','ja-JP']);
assert.equal(i18n.detect(null,['zh-CN','en-US']),'zh-CN');
assert.equal(i18n.detect('en-US',['zh-CN']),'en-US');
assert.equal(i18n.detect('invalid',['fr-FR','en-GB','zh-CN']),'en-US');
assert.equal(i18n.detect(null,['fr-FR']),'en-US');
assert.equal(i18n.detect(null,['zh-Hans-CN']),'zh-CN');
assert.equal(i18n.normalize('EN_us'),'en-US');
assert.equal(i18n.normalize(' DE_de '),'de-DE');
assert.equal(i18n.normalize('de-AT'),'de-DE');
assert.equal(i18n.detect(null,['fr-FR','de-CH','en-US']),'de-DE');
assert.equal(i18n.detect('de-DE',['zh-CN','en-US']),'de-DE');
assert.equal(i18n.detect('zh-CN',['de-DE']),'zh-CN');
assert.equal(i18n.t('Compute','de-DE'),'\u0042\u0065\u0072\u0065\u0063\u0068\u006e\u0065\u006e');
for(const [input,expected] of [['RU_ru','ru-RU'],['ru-BY','ru-RU'],[' ja-Jpan-JP ','ja-JP'],['ja','ja-JP']]) assert.equal(i18n.normalize(input),expected);
assert.equal(i18n.detect(null,['fr-FR','ru-KZ','ja-JP']),'ru-RU');
assert.equal(i18n.detect(null,['ja-JP','ru-RU']),'ja-JP');
assert.equal(i18n.detect('ru-RU',['ja-JP']),'ru-RU');
assert.equal(i18n.detect('ja-JP',['en-US']),'ja-JP');
assert.equal(i18n.normalize('japanese'),null);
assert.equal(i18n.normalize('russian'),null);
assert.equal(i18n.normalize('constructor'),null);
assert.equal(i18n.normalize('__proto__'),null);
assert.equal(i18n.t('Compute','ru-RU'),"\u0412\u044b\u0447\u0438\u0441\u043b\u0438\u0442\u044c");
assert.equal(i18n.t('Compute','ja-JP'),"\u8a08\u7b97");
const languageOptions=Array.from(html.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g));
assert.deepEqual(languageOptions.map(option=>option[1]).sort(),Array.from(i18n.locales).sort());
assert.equal(decodeAttribute(languageOptions.find(option=>option[1]==='de-DE')[2]),'\u0044\u0065\u0075\u0074\u0073\u0063\u0068');
assert.equal(decodeAttribute(languageOptions.find(option=>option[1]==='ru-RU')[2]),"\u0420\u0443\u0441\u0441\u043a\u0438\u0439");
assert.equal(decodeAttribute(languageOptions.find(option=>option[1]==='ja-JP')[2]),"\u65e5\u672c\u8a9e");
const translated=new Set(i18n.keys);
function checkTranslation(key) {
  assert.ok(translated.has(key),`Missing translation: ${key}`);
  assert.equal(i18n.t(key,'en-US'),key);
  const parameters=s=>Array.from(new Set(Array.from(s.matchAll(/\{(\w+)\}/g),m=>m[1]))).sort();
  for(const locale of i18n.locales.filter(locale=>locale!=='en-US')) {
    const localized=i18n.t(key,locale);
    assert.ok(localized.length,`Empty ${locale} message: ${key}`);
    // Some punctuation and German terminology match the English source.
    const identical = {'de-DE':['.','Variable'],'ru-RU':['.']};
    if(!identical[locale]?.includes(key)) assert.notEqual(localized,key,`Untranslated ${locale} message: ${key}`);
    assert.deepEqual(parameters(localized),parameters(key),`Mismatched ${locale} placeholders: ${key}`);
  }
}
for (const key of i18n.keys) checkTranslation(key);
for (const match of html.matchAll(/data-i18n(?:-(?:aria-label|title|content))?="([^"]*)"/g)) checkTranslation(decodeAttribute(match[1]));
for (const match of fs.readFileSync(path.join(root,'web/engine/solver.js'),'utf8').matchAll(/\bfail\('([^']*)'/g)) checkTranslation(match[1]);
assert.equal(i18n.t('1.189207115','zh-CN'),'1.189207115');
assert.equal(i18n.t('1.189207115','de-DE'),'1.189207115');
assert.equal(i18n.t('Unknown message','de-DE'),'Unknown message');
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
  const result = context.SemiZero.formatSeparable(data);
  assert.equal(result.steps.length,4);
  const entries=[];
  const visit=nodes=>{for(const item of nodes) {entries.push(item);visit(item.tree||item.children||[]);}};
  visit(result.steps);
  for (const entry of entries) { checkTranslation(entry.title); if(entry.text) checkTranslation(entry.text); }
  for (const formula of [result.formula,result.normalized,result.result,...entries.flatMap(s=>[s.latex,...(s.details||[]).map(d=>d.latex)]).filter(Boolean),...(result.quantifierFree?[result.quantifierFree]:[])]) {
    context.katex.renderToString(formula, {throwOnError:true}); formulas++;
  }
  cases++;
  return result;
};
const exampleFormulas=Array.from(html.matchAll(/<button\b[^>]*data-example="[^"]+"[^>]*>[\s\S]*?<code>([\s\S]*?)<\/code>/g),match=>decodeAttribute(match[1]));
assert.equal(exampleFormulas.length,6);
for(const formula of exampleFormulas) context.SemiZero.preview({formula});
const finite = (formula, expected, options={}) => {
  const actual=solve({formula,...options});
  assert.equal(actual.finite,true,formula);
  assert.deepEqual(Array.from(actual.approximations,r=>r.exact),expected.map(s=>context.Algebrite.run(`printlatex(simplify(${s}))`)),formula);
  assert.ok(!('graph_certified' in actual));
  assert.ok(!('projected' in actual));
  return actual;
};
const region = (formula, expected) => assert.equal(solve({formula}).result,expected,formula);
const ray = (lo,hi,lc=false,hc=false) => `\\left${lc?'[':'('}${lo},\\;${hi}\\right${hc?']':')'}`;
const join = (...sets) => sets.join('\\,\\cup\\,');
finite('x^2-a=0 and x>=0',['sqrt(4*sqrt(2))/2'],{parameters:'a=sqrt(2)'});
finite('x^2-1=0 and x!=1',['-1']);
finite('x^2+1=0',[]);
finite('(x-2)^2=0',['2']);
finite('-x^2+1=0',['-1','1']);
finite('0.1*x-0.3=0',['3']);
finite('x-b=0',['1+sqrt(2)'],{parameters:'a=sqrt(2)\nb=a+1'});
finite('x^2-2*sqrt(2)*x+2=0',['sqrt(2)']);
finite('x^2-1=0 and -1<=x<=1',['-1','1']);
finite('x^2-1=0 and -1<x<1',[]);
finite('x^2-2=0 and x<=sqrt(2)',['-sqrt(2)','sqrt(2)']);
finite('x-sqrt(2)=0 and x>sqrt(2)',[]);
finite('x=0',['0']);
finite('(x+1)^2=0',['-1']);
finite('(x=0 and x>=0) or (-x=0 and x<0)',['0']);
finite('x=0 or -x=0',['0']);
finite('not(x!=0)',['0']);
finite('x^2+1/100000000000*x=0',['-1/100000000000','0']);
finite('x-1/100000000000=0 and x>0',['1/100000000000']);
finite('x-sqrt(2)=0 and x<sqrt(2)-1/100000000000',[]);
finite('x^2-a=0 and x≥0',['sqrt(4*sqrt(2))/2'],{parameters:'a=sqrt(2)'});
finite('x-y=0',['2'],{parameters:'y=2'}); // A declared parameter is a constant, not another free variable.
assert.equal(solve({formula:'0=0'}).truth,true);
region('-1<=x<=1',ray('-1','1',true,true));
region('x>2 and x<1','\\varnothing');
region('x!=0',join(ray('-\\infty','0'),ray('0','\\infty')));
region('not(x^2<=1)',join(ray('-\\infty','-1'),ray('1','\\infty')));
region('x<0 or x>1',join(ray('-\\infty','0'),ray('1','\\infty')));
region('x<=0 or x>=0','\\mathbb{R}');
region('x<0 or x>0',join(ray('-\\infty','0'),ray('0','\\infty')));
region('1=0 and x<0 or 0=0 and x>=2',ray('2','\\infty',true));
region('not(x=0 or x<0)',ray('0','\\infty'));
region('x<0 or x=0',ray('-\\infty','0',false,true));
region('x>0 or x=0',ray('0','\\infty',true));
region('x^2<=2',ray('-\\sqrt{2}','\\sqrt{2}',true,true));
region('x/(-2)<1',ray('-2','\\infty'));
region('0*x^3=0','\\mathbb{R}');
region('x=0 or x=1','\\left\\{0,\\;1\\right\\}');
assert.equal(solve({formula:'true'}).truth,true);
assert.equal(solve({formula:'false'}).truth,false);
assert.equal(solve({formula:'not false'}).truth,true);
assert.equal(solve({formula:'not true'}).truth,false);
region('!(x<0 || x>1)',ray('0','1',true,true));
region('¬(x<0 ∨ x>1)',ray('0','1',true,true));
for (const formula of ['sqrt(x)=0','x/(x-1)=0','x^-1=0','sin(x)=0','2x=0','x+=0','(x=0','1/0=0','x^0.5=0','x=0 and','x^2-1',"__import__('os')=0",'exists x:','exists x x=0','forall x: (x=0','exists x,x: (x=0)','exists and: (true)']) {
  assert.throws(()=>solve({formula}),undefined,formula);cases++;
}
for (const parameters of ['a=sqrt(-1)','a=x','a=y','a=2\na=3','a=b\nb=2','and=1','exists=1','forall=2']) {
  assert.throws(()=>solve({formula:'x-a=0',parameters}));cases++;
}


const stageTitles=['Polynomial extraction','Cylindrical algebraic decomposition','Truth evaluation','Quantifier elimination'];
const staged=solve({formula:'x^2<=1 and y>=0'});
assert.deepEqual(Array.from(staged.steps,s=>s.title),stageTitles);
assert.equal(staged.steps.every(s=>s.state==='done'),true);
assert.equal(staged.steps[0].details.length,2);
assert.match(staged.quantifierFree,/y/);
assert.match(staged.quantifierFree,/\\land/);
assert.match(staged.quantifierFree,/x/);
assert.equal(staged.steps[1].tree[0].details.length,2);
assert.ok(staged.steps[1].tree[2].details.at(-1).latex.includes('N_{2}&=15'));
const workflowShape=nodes=>Array.from(nodes,node=>[node.kind,node.params.variable||node.params.coordinates,workflowShape(node.children||[])]);
const recursive=solve({formula:'x>=0 and y>=0 and z>=0'});
assert.deepEqual(workflowShape(recursive.steps[1].tree),[
  ['projection','z',[
    ['projection','y',[['isolation','x',[]]]],
    ['lifting','y',[]],
    ['isolation','x, y',[]],
  ]],
  ['lifting','z',[]],
  ['isolation','x, y, z',[]],
]);
const flatWorkflow=nodes=>Array.from(nodes).flatMap(node=>[node,...flatWorkflow(node.children||[])]);
assert.equal(flatWorkflow(recursive.steps[1].tree).every(node=>node.state==='done'),true);
assert.deepEqual(Array.from(staged.truthTables[0].values),[false,true,true,true,false]);
assert.deepEqual(Array.from(staged.truthTables[1].values),[false,true,true]);
const coupledStage=solve({formula:'exists y: (y^2=x)'});
assert.deepEqual(Array.from(coupledStage.steps,s=>s.state),['done','blocked','pending','pending']);
assert.equal(coupledStage.quantifierFree,null);
const cubicStage=solve({formula:'x^3=0'});
assert.equal(cubicStage.steps[1].tree[0].state,'blocked');
assert.equal(cubicStage.steps[2].state,'pending');
assert.deepEqual(workflowShape(solve({formula:'x=0'}).steps[1].tree),[['isolation','x',[]]]);
const blockedTree=flatWorkflow(coupledStage.steps[1].tree);
assert.equal(blockedTree[0].state,'blocked');
assert.equal(blockedTree.slice(1).every(node=>node.state==='pending'),true);
assert.equal(solve({formula:'true'}).steps[1].state,'skipped');
// Verify the displayed rational isolators independently of the CAS.
const q=s=>{const [n,d='1']=s.split('/');return [BigInt(n),BigInt(d)];};
const qcompare=(a,b)=>{const [an,ad]=q(a),[bn,bd]=q(b);return an*bd<bn*ad?-1:an*bd>bn*ad?1:0;};
const squareCompareTwo=(value,shift=false)=>{
  let [n,d]=q(value);
  if(shift) {n=n*100000000000n-d;d*=100000000000n;}
  assert.ok(n>0n);
  return n*n<2n*d*d?-1:n*n>2n*d*d?1:0;
};
const isolated=solve({formula:'x=sqrt(2) or x=sqrt(2)+1/100000000000'}).rootIsolations[0].roots;
assert.equal(isolated.length,2);
assert.equal(qcompare(isolated[0].upper,isolated[1].lower),-1);
for(let i=0;i<2;i++) {
  assert.equal(squareCompareTwo(isolated[i].lower,i===1),-1);
  assert.equal(squareCompareTwo(isolated[i].upper,i===1),1);
}
assert.equal(solve({formula:'x-a=0',parameters:'a=1/(sqrt(2)-1.414213562)'}).computed,true);
// Reparse the emitted quantifier-free formulas and compare point membership.
const formulaSource=tex=>tex.replace(/\\(?:left|right)/g,'').replace(/\\land/g,' and ').replace(/\\lor/g,' or ').replace(/\\ge/g,'>=').replace(/\\le/g,'<=').replace(/\\top/g,'true').replace(/\\bot/g,'false');
const compactSource=tex=>formulaSource(tex).replace(/\^\{(\d+)\}/g,'^$1').replace(/\\,/g,'').replace(/\\neg/g,'not ').replace(/\\ne/g,'!=');
const annulus=context.SemiZero.cadInput({formula:'(x^2+y^2 >= 1) and (x^2+y^2 <= 4)'});
assert.equal(annulus.quantifierFreeInput,'1 \\le x^{2}+y^{2} \\le 4');
assert.equal(context.SemiZero.cadInput({formula:'exists y: (y=x)'}).quantifierFreeInput,null);
// Compact displays must preserve strict boundaries, signs, and Boolean scope.
for(const original of [
  'x^2>=1 and x^2<=4', '4>=x^2 and 1<x^2',
  '-x^2<-1 and -x^2>=-4', 'x>=1 and y<=4',
  'x>=1 and (x<=4 or y<0)', 'not (x>=1 and x<=4)',
  'x=1 and x<=4', 'x>0 and x>=1 and x<=4 and x<3',
]) {
  const compact=compactSource(context.SemiZero.cadInput({formula:original}).quantifierFreeInput);
  for(const x of [-2,-1,0,1,2,3,4,5]) for(const y of [-1,0,4,5]) {
    const guard=`x=${x} and y=${y}`;
    const before=context.SemiZero.formatSeparable({formula:`(${original}) and ${guard}`});
    const after=context.SemiZero.formatSeparable({formula:`(${compact}) and ${guard}`});
    assert.equal(before.computed,true);assert.equal(after.computed,true);
    assert.equal(after.empty,before.empty,`${original} at (${x},${y})`);
  }
}
for(const original of [
  'exists t: (t^2=2 and x>=0)',
  'exists t: (t^2=2 and -1<=x<=1)',
  'forall t: (t^2>=0 or x=1)',
  '(exists t: (t^2=2)) and (x<0 or x>1)',
  'exists y: (y=0 and x=1)',
  'forall y: (y=0 and x=1)',
]) {
  const eliminated=solve({formula:original});
  assert.doesNotMatch(eliminated.quantifierFree,/\\(?:exists|forall)/);
  const output=formulaSource(eliminated.quantifierFree);
  for(const point of [-2,-1,0,1,2]) {
    const before=solve({formula:`(${original}) and x=${point}`});
    const after=solve({formula:`(${output}) and x=${point}`});
    assert.equal(after.result,before.result,`${original} at ${point}`);
  }
}


for(const original of [
  'exists t: (t^2=2 and x>=0 and y<=1)',
  'forall t: (t^2>=0 and (x=1 or y=0))',
]) {
  const eliminated=solve({formula:original});
  const output=formulaSource(eliminated.quantifierFree);
  for(const x of [-1,0,1]) for(const y of [-1,0,1]) {
    const before=solve({formula:`x=x and y=y and (${original}) and x=${x} and y=${y}`});
    const after=solve({formula:`x=x and y=y and (${output}) and x=${x} and y=${y}`});
    assert.equal(after.result,before.result,`${original} at (${x},${y})`);
  }
}

// Truth values are distinct from solution sets in R^n.
for (const [formula,expected] of [
  ['2=0',false],['0=1',false],
  ['exists x: (x^2=2)',true],['exists x: (x^2+1=0)',false],
  ['forall x: (x^2>=0)',true],['forall x: (x>0)',false],
  ['not exists x: (x^2<0)',true],
  ['exists x: (x<0 and x>0)',false],
  ['forall x: (x<0 or x>=0)',true],
  ['forall x: exists y: ((x=0) <-> (y=0))',true],
  ['exists y: forall x: ((x=0) <-> (y=0))',false],
  ['forall x: exists x: (x>0)',true],
  ['exists x: forall x: (x>0)',false],
  ['forall x,y: ((x^2>=0) and (y^2>=0))',true],
  ['exists x: (false)',false],['forall x: (true)',true],
  ['exists x (x=0)',true],['forall x (x=0)',false],
  ['∀x: (x^2≥0)',true],['∃t: (t^2=2)',true],
  ['false -> false -> false',true],['false => false => false',true],['true <-> false',false],
  ['forall x: (x>0 -> x>=0)',true],
]) {
  const result=solve({formula});
  assert.equal(result.computed,true,formula);
  assert.equal(result.truth,expected,formula);
  assert.equal(result.result,expected?'\\top':'\\bot');
  assert.equal(result.empty,null);
  assert.deepEqual(Array.from(result.freeVariables),[]);
}
finite('t^2-1=0 and t>0',['1']);
finite('exists y: (y^2=2 and x=3)',['3']);
finite('(exists x: (x>0)) and x=2',['2']);
finite('x=2 and (forall x: (x^2>=0))',['2']);
finite('x_1^2=1 and x_{1}>0',['1']);
finite('y_{2}+y_2=2',['1']);
const indexedPreview=context.SemiZero.preview({formula:'y_2=y_{2}'});
assert.deepEqual(Array.from(indexedPreview.freeVariables),['y_2'],'Subscript aliases share a single free variable');
assert.equal(indexedPreview.signature,'\\Phi(y_{2})');
const indexedInput=context.SemiZero.cadInput({formula:'exists y_{2}: y_2^2=x'});
assert.equal(indexedInput.input,context.SemiZero.cadInput({formula:'exists y_2: y_{2}^2=x'}).input,'Backend bindings do not depend on the subscript spelling');
assert.deepEqual(Array.from(indexedInput.boundVariables),['y_2']);
assert.ok(Object.values(indexedInput.mapping).some(variable=>variable.name==='y_2'&&variable.latex==='y_{2}'));
const indexedShadow=context.SemiZero.cadInput({formula:'(exists y_{2}: y_2>0) and y_2=3'});
assert.deepEqual(Array.from(indexedShadow.freeVariables),['y_2']);
assert.deepEqual(Array.from(indexedShadow.boundVariables),['y_2']);
assert.equal(Object.values(indexedShadow.mapping).filter(variable=>variable.name==='y_2').length,2,'Shadowed bindings keep distinct internal identities');
for(const formula of ['y2=0','exists y2: y2=0','forall y2: true','y2_3=0','y_{2}3=0','y_{2}z=0','y_{}=0','y_{-2}=0','y_{2=0','exists y_2,y_{2}: true']) {
  assert.throws(()=>context.SemiZero.preview({formula}),undefined,formula);
  assert.throws(()=>context.SemiZero.cadInput({formula}),undefined,formula);
}
try {context.SemiZero.preview({formula:'y2=0'});assert.fail('Expected an invalid variable name');}
catch(error) {assert.match(error.key,/Variable name/);assert.equal(error.params.name,'y2');checkTranslation(error.key);}
finite('pos_x=3',['3']);
region('x>0 and (forall x: (x^2>=0))',ray('0','\\infty'));
region('forall y: (y^2>=0 and x>0)',ray('0','\\infty'));
const plane=solve({formula:'x=0 and y=1'});
assert.deepEqual(Array.from(plane.freeVariables),['x','y']);
assert.equal(plane.result,'\\left\\{0\\right\\}\\times\\left\\{1\\right\\}');
assert.equal(plane.finite,true);
const quadrant=solve({formula:'x>0 and y<0'});
assert.equal(quadrant.result,`${ray('0','\\infty')}\\times${ray('-\\infty','0')}`);
assert.equal(quadrant.finite,false);
assert.equal(solve({formula:'-1<=x<=1 and y>=0'}).result,`${ray('-1','1',true,true)}\\times${ray('0','\\infty',true)}`);
assert.equal(solve({formula:'(x=0 and y=0) or (x=1 and y=1)'}).result,'\\left\\{0\\right\\}\\times\\left\\{0\\right\\}\\,\\cup\\,\\left\\{1\\right\\}\\times\\left\\{1\\right\\}');
assert.equal(solve({formula:'x!=0 and y=0'}).result,`${ray('-\\infty','0')}\\times\\left\\{0\\right\\}\\,\\cup\\,${ray('0','\\infty')}\\times\\left\\{0\\right\\}`);
assert.equal(solve({formula:'(x=0 or x=1) and (y=0 or y=1)'}).result.includes('\\infty'),false);
assert.equal(solve({formula:'x>0 and y>0 and z>0'}).freeVariables.length,3);

assert.equal(solve({formula:'x-x=0 and y-y=0'}).result,'\\mathbb R^{2}');
assert.equal(solve({formula:'x>0 and x<0 and y=0'}).empty,true);
assert.equal(solve({formula:'a^2>=0',parameters:'a=sqrt(2)'}).truth,true);
assert.equal(solve({formula:'x=1',parameters:'x=1'}).truth,true);
finite('t-a1=0',['2'],{parameters:'a1=2'});
finite('t-a_2=0',['2'],{parameters:'a_{2}=2'});
finite('t-b=0',['3'],{parameters:'a_2=2\nb=a_{2}+1'});
assert.throws(()=>solve({formula:'true',parameters:'a_2=2\na_{2}=3'}),'Subscript aliases cannot define the same parameter twice');
assert.throws(()=>solve({formula:'exists a_{2}: true',parameters:'a_2=2'}),'A parameter cannot be rebound through a subscript alias');
const namedParameter=solve({formula:'t-a_b=0',parameters:'a_b=2'});
context.katex.renderToString(`${namedParameter.parameters[0].latexName}=${namedParameter.parameters[0].latex}`,{throwOnError:true});

for (const formula of ['x^3-1=0','x^2+y^2<=1','exists y: (y^2=x)', 'forall x: exists y: (y>x)', 'y=x^2-a']) {
  const result=solve({formula});
  assert.equal(result.computed,false,formula);
  assert.equal(result.truth,null);
  assert.equal(result.empty,null);
  checkTranslation(result.reason);
  if (!result.freeVariables.length) assert.equal(result.result,'\\mathord{?}');
  context.self.onmessage({data:{data:{formula},preview:true}});
  assert.equal(context.reply.error,undefined);
  assert.equal(context.reply.result.steps,undefined);
}
for (const formula of ['exists a: (a=0)','forall a: (a>0)']) {
  assert.throws(()=>solve({formula,parameters:'a=2'}));cases++;
}
for (const formula of ['x^x=0','x^33=0','x/(y+1)=0','sin(x)=0','exp(x)=1','exists : (true)','forall x,: (x=0)','x<->y']) {
  assert.throws(()=>solve({formula}));cases++;
}
const largeGrid=solve({formula:Array.from({length:8},(_,i)=>`x_${i+1}!=0`).join(' and ')});
assert.equal(largeGrid.computed,false);
assert.match(largeGrid.reason,/4096/);
assert.equal(largeGrid.steps[1].state,'blocked');
assert.equal(largeGrid.steps[2].state,'pending');
assert.throws(()=>solve({formula:Array.from({length:9},(_,i)=>`x_${i+1}=0`).join(' and ')}));cases++;
// Check alternating quantifiers against an independent Boolean truth table.
for (const connective of ['and','or','->','=>','<->']) {
  for (const outer of ['exists','forall']) for (const inner of ['exists','forall']) {
    const boolean=(a,b)=>connective==='and'?a&&b:connective==='or'?a||b:['->','=>'].includes(connective)?!a||b:a===b;
    const aggregate=(kind,values)=>kind==='exists'?values.some(Boolean):values.every(Boolean);
    const expected=aggregate(outer,[false,true].map(a=>aggregate(inner,[false,true].map(b=>boolean(a,b)))));
    assert.equal(solve({formula:`${outer} x: ${inner} y: ((x>0) ${connective} (y>0))`}).truth,expected);
  }
}

context.self.onmessage({data:{data:{formula:'x^2-a=0 and x>=0',parameters:'a=sqrt(2)'},preview:true}});
assert.ok(context.reply.result.formula.includes('x'));
assert.ok(context.reply.result.normalized.includes('0'));
assert.ok(!('projected' in context.reply.result));
assert.equal(context.reply.result.steps,undefined);
assert.ok(!/<(?:input|textarea)\b[^>]*name="(?:variable|domain)"/.test(html),'No variable or domain declaration fields');
assert.ok(/<textarea\b[^>]*name="formula"/.test(html),'Formula input is present');
for (const data of [
  {formula:'2x=0'},
  {formula:'x=0',parameters:'a=2\na=3'},
]) {
  let error;
  try {context.SemiZero.formatSeparable(data);} catch(caught) {error={errorKey:caught.key,errorParams:caught.params||{},error:caught.message};}
  assert.ok(error);
  checkTranslation(error.errorKey);
  const chinese=i18n.t(error.errorKey,'zh-CN',error.errorParams);
  assert.match(chinese,/[\u3400-\u9fff]/);
  for(const locale of i18n.locales.filter(locale=>locale!=='en-US')) {
    const localized=i18n.t(error.errorKey,locale,error.errorParams);
    assert.ok(!/\{\w+\}/.test(localized));
    for(const value of Object.values(error.errorParams)) assert.ok(localized.includes(value));
  }
  assert.equal(i18n.t(error.errorKey,'en-US',error.errorParams),error.error);
}
assert.ok(!/<(?:script|link)[^>]+(?:src|href)="(?!data:)/i.test(html),'No external script/style/icon resources');
const embeddedIcon = html.match(/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml;base64,([^"]+)">/);
assert.ok(embeddedIcon, 'The standalone page has an embedded SVG icon');
assert.deepEqual(Buffer.from(embeddedIcon[1], 'base64'), fs.readFileSync(path.join(root, 'web/icon.svg')), 'The embedded icon matches its editable SVG source');
for (const style of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
  assert.ok(!/url\((?!data:)[^)]+\)/.test(style[1]),'All CSS font URLs must be data URLs');
}
assert.ok(!/\bimportScripts\s*\(/.test(source),'Embedded worker must not import external scripts');
assert.ok(source.includes('globalThis.SemiZeroCADWasm = '),'CAD WebAssembly is embedded');
const compressedWasm = JSON.parse(source.match(/globalThis\.SemiZeroCADWasm = ("[^"]+")/)[1]);
assert.deepEqual(require('node:zlib').gunzipSync(Buffer.from(compressedWasm,'base64')),fs.readFileSync(path.join(root,'web/vendor/reduce.wasm')),'The compressed payload preserves every engine byte');
assert.ok(!/\bimportScripts\s*\(/.test(previewSource),'Embedded preview must not import external scripts');
assert.ok(!/SemiZeroCAD|createReduceRuntime/.test(previewSource),'Preview does not include the CAD engine');
const previewContext = {postMessage: message => { previewContext.reply = message; }};
previewContext.self = previewContext;
vm.createContext(previewContext);
vm.runInContext(previewSource, previewContext, {timeout:8000});
previewContext.onmessage({data:{data:{formula:'exists y: (y^2=x)'},preview:true}});
assert.equal(previewContext.reply.error,undefined);
assert.deepEqual(Array.from(previewContext.reply.result.freeVariables),['x']);
previewContext.onmessage({data:{data:{formula:'exists :'},preview:true}});
assert.ok(previewContext.reply.error);
previewContext.onmessage({data:{data:{formula:'forall x: (x^2>=0)'},preview:true}});
assert.equal(previewContext.reply.error,undefined,'Preview recovers after an invalid formula');
const appSource=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).at(-1)[1];
assert.ok(!/\bfetch\s*\(/.test(appSource),'No API or network requests');
assert.ok(html.includes('Permission is hereby granted'),'Third-party licenses embedded');
// Exercise the actual bundled worker code in an isolated thread as well.
const {Worker}=require('node:worker_threads');
const worker=new Worker(`
  const {parentPort}=require('node:worker_threads');
  globalThis.self=globalThis;
  self.location={href:'file:///offline-worker.js'};
  globalThis.fetch=()=>{throw new Error('Unexpected network request');};
  self.postMessage=message=>parentPort.postMessage(message);
  ${source}
  parentPort.on('message',data=>self.onmessage({data}));
`,{eval:true});
const timer=setTimeout(()=>{worker.terminate();throw new Error('Embedded worker timed out');},30000);
worker.once('message',message=>{
  clearTimeout(timer); worker.terminate();
  assert.equal(message.error,undefined);
  assert.equal(message.result.computed,true,message.result.reason+' '+message.result.diagnostic);
  assert.equal(message.result.algorithm,'CAD');
  assert.equal(message.result.truth,true);
  console.log(`${cases} solver cases passed; ${formulas} formulas rendered; ${i18n.keys.length} messages in ${i18n.locales.length} locales, standalone resources, and isolated worker verified.`);
});
worker.once('error',error=>{clearTimeout(timer);throw error;});
worker.postMessage({data:{formula:'forall x: exists y: ((x=0) <-> (y=0))'},preview:false});
