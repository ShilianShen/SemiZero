/* Verify that breakable display layout preserves symbols and scope. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context={};vm.createContext(context);
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'web/vendor/katex.min.js'),'utf8'),context);
const layout=context.SemiZeroMath.layout;
const visible=tex=>context.katex.renderToString(tex,{output:'mathml',throwOnError:true})
  .replace(/<annotation\b[\s\S]*?<\/annotation>/g,'').replace(/<[^>]*>/g,'').replace(/\s/g,'');
for(const latex of [
  'x^2+y^2\\le4',
  '\\Phi(x):\\;\\exists y_1\\in\\mathbb R:\\;\\left(\\exists y_2\\in\\mathbb R:\\;\\left(\\left(y_1-2x^2+1=0\\right)\\land\\left(y_2-2y_1^2+1=0\\right)\\right)\\right)',
  'S=\\left\\{(x,y)\\in\\mathbb R^2:\\left(x\\,y<0\\right)\\lor\\left(\\left(x=0\\right)\\land\\left(y=0\\right)\\right)\\right\\}',
  'S=\\left\\{x\\in\\mathbb R:\\left(128\\,\\left(x\\right)^8-256\\,\\left(x\\right)^6+160\\,\\left(x\\right)^4-32\\,\\left(x\\right)^2+1\\right)=0\\right\\}',
  '\\left[\\frac{1}{1+\\sqrt{2}},\\;\\frac{1}{1-\\sqrt{2}}\\right)'+String.raw`\\quad `.repeat(15),
]) {
  assert.equal(visible(layout(latex)),visible(latex));
  assert.equal(layout(latex).replace(/\\bigl/g,'\\left').replace(/\\bigr/g,'\\right'),latex,'Only delimiter sizing may change');
}
for(const latex of ['\\begin{aligned}x&=1\\\\y&=2\\end{aligned}', '\\left. x \\right)'+String.raw`\quad `.repeat(30)]) assert.equal(layout(latex),latex);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const fontDirectory=path.join(root,'web/vendor/fonts');
const fontFiles=fs.readdirSync(fontDirectory).filter(name=>name.endsWith('.woff2'));
const sourceCss=fs.readFileSync(path.join(root,'web/vendor/katex.min.css'),'utf8');
const embeddedCss=Array.from(html.matchAll(/<style>([\s\S]*?)<\/style>/g),match=>match[1]).find(css=>css.includes('.katex .mathnormal'));
for(const [label,css] of [['source',sourceCss],['standalone',embeddedCss]]) {
 const faces=Array.from(css.matchAll(/@font-face\{([^}]+)\}/g),match=>match[1]);
 assert.equal(faces.length,fontFiles.length,`${label}: each bundled font needs its own font-face rule`);
 const declarations=new Map();
 for(const face of faces) {
  for(const property of ['font-family','font-style','font-weight','src'])assert.equal(face.split(`${property}:`).length-1,1,`${label}: font descriptors must not be merged`);
  const family=face.match(/font-family:([^;]+)/)[1].replaceAll('"',''),style=face.match(/font-style:([^;]+)/)[1],weight=face.match(/font-weight:([^;]+)/)[1];
  const identity=`${family}-${weight==='700'?'Bold':''}${style==='italic'?'Italic':''}`;
  assert.ok(!declarations.has(identity),`${label}: duplicate font variant`);declarations.set(identity,face);
 }
 for(const name of fontFiles) {
  const [family,variant]=name.replace('.woff2','').split('-'),identity=`${family}-${variant==='Regular'?'':variant}`;
  const face=declarations.get(identity);assert.ok(face,`${label}: missing ${name}`);
  const font=fs.readFileSync(path.join(fontDirectory,name));assert.equal(font.subarray(0,4).toString(),'wOF2');
  assert.ok(face.includes(label==='source'?`url(fonts/${name})`:`url(data:font/woff2;base64,${font.toString('base64')})`),`${label}: incorrect font resource for ${name}`);
 }
 assert.match(css,/\.katex\{font:normal 1\.21em KaTeX_Main,Times New Roman,serif;/,`${label}: the base math font must be declared`);
}
assert.ok(!html.includes('class="empty-symbol"'),'An uncomputed state must not use the empty-set symbol');
assert.match(html,/<details id="qe-result"/);
assert.doesNotMatch(html,/id="(?:parameters|parameter-section|parameter-preview)"/, 'Constants belong directly in the formula');
console.log('Breakable math preserves symbols, Boolean scope, intervals, and existing aligned environments.');

const math=context.SemiZeroMath;
assert.equal(math.identifier('x'),'x');
assert.equal(math.identifier('x_1'),'x_{1}','Numeric suffixes render as subscripts');
assert.equal(math.identifier('x_{1}'),math.identifier('x_1'),'Subscript aliases share the same rendering');
for(const name of ['y_2','y_{2}','alpha_12','pos_x_2']) {
  const latex=math.identifier(name);
  assert.match(context.katex.renderToString(latex,{output:'mathml',throwOnError:true}),/<msub>/,'Numeric indices use mathematical subscripts');
  context.katex.renderToString(`{${latex}}_{1}\\approx1`,{throwOnError:true});
}
assert.equal(math.identifier('alpha'),'\\mathrm{alpha}','Named variables do not become Greek symbols');
assert.throws(()=>math.identifier('x<script>'));
for(const node of [
 ['leq',['plus',['expt','x','2'],['expt','y','2']],'4'],
 ['neq',['quotient',['plus','x','1'],'3'],['times','-2','y']],
 ['equal',['expt','-2','2'],'4'],
 ['greaterp',['expt',['expt','x','2'],'3'],['minus',['difference','y','1']]],
 ['lessp',['times','2','3'],['quotient','7','2']],
]) {
 const latex=math.comparisonLatex(node);context.katex.renderToString(latex,{throwOnError:true});
 assert.ok(!latex.includes('undefined'));assert.ok(!latex.includes('*'));
}
assert.match(math.termLatex(['expt','x','2']),/^x\^\{2\}$/);
assert.match(math.termLatex(['expt','-2','2']),/\\left\(-2\\right\)\^\{2\}/,'Negative bases stay grouped');
assert.match(math.termLatex(['quotient','1','3']),/\\frac/);
assert.match(math.termLatex(['times','2','3']),/\\cdot/,'Adjacent numeric factors cannot read as one integer');
assert.equal(visible(math.comparisonLatex(['leq','sx','2'],{sx:'rate_x'})),visible('\\mathrm{rate\\_x}\\le2'));
assert.equal(math.numberLatex('1.25e-8'),'1.25\\times10^{-8}');
assert.equal(math.numberLatex(-2),'-2');assert.throws(()=>math.numberLatex('<img>'));
assert.match(context.katex.renderToString(math.numberLatex('2e30'),{output:'mathml',throwOnError:true}),/<msup>/);
assert.match(math.svgNumber(1e-8),/10<tspan[^>]*>-8<\/tspan>/);
assert.equal(math.svgNumber(-1),'−1');assert.throws(()=>math.svgNumber(Infinity));

class MathElement {
 constructor(){this._html='';this._text='';}
 set innerHTML(value){this._html=value;this._text='';}
 get innerHTML(){return this._html;}
 set textContent(value){this._text=value;this._html='';}
 get textContent(){return this._text;}
}
const original=context.katex;let calls=0,lastOptions;
context.katex={renderToString(latex,options){calls++;lastOptions=options;return original.renderToString(latex,options);}};
const first=new MathElement();math.render(first,'x^2');assert.equal(calls,1);
math.render(first,'x^2');assert.equal(calls,1,'Unchanged formula nodes are reused');
math.render(new MathElement(),'x^2');assert.equal(calls,1,'Identical formulas share cached markup');
math.render(new MathElement(),'x^2',{displayMode:true});assert.equal(calls,2);
assert.equal(lastOptions.displayMode,true);assert.equal(lastOptions.trust,false);
first.textContent='A parser error';math.render(first,'x^2');
assert.ok(first.innerHTML.includes('katex'),'An intervening error cannot suppress restoration of the same formula');
first.innerHTML='';math.render(first,'x^2');assert.ok(first.innerHTML.includes('katex'),'Cleared equivalent-formula nodes render again');
for(let i=0;i<260;i++)math.render(new MathElement(),`x+${i}`);
const before=calls;math.render(new MathElement(),'x^2');assert.equal(calls,before+1,'The markup cache has a bounded entry count');
let largeCalls=0;context.katex={renderToString(){largeCalls++;return 'x'.repeat(524289);}};
math.render(new MathElement(),'y');math.render(new MathElement(),'y');assert.equal(largeCalls,2,'Oversized markup is not cached');
let budgetCalls=0;context.katex={renderToString(){budgetCalls++;return 'x'.repeat(4000);}};
for(let i=0;i<150;i++)math.render(new MathElement(),`z+${i}`);
const budgetBefore=budgetCalls;math.render(new MathElement(),'z+0');assert.equal(budgetCalls,budgetBefore+1,'Markup also has a bounded string budget');
delete context.katex;const fallback=new MathElement();math.render(fallback,'x^2',{fallback:'x squared'});
assert.equal(fallback.textContent,'x squared');
context.katex=original;math.render(fallback,'x^2',{fallback:'x squared'});assert.ok(fallback.innerHTML.includes('katex'),'A newly available renderer replaces fallback text');
console.log('Inline powers, fractions, comparisons, numeric subscripts, literal names, SVG scripts, scientific notation, safe rendering, cache bounds, and cleared-node recovery passed.');
