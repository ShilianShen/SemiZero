/* Verify that breakable display layout preserves symbols and scope. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context={};vm.createContext(context);
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'web/math.js'),'utf8'),context);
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
assert.ok(!html.includes('class="empty-symbol"'),'An uncomputed state must not use the empty-set symbol');
assert.match(html,/<details id="qe-result"/);
assert.match(html,/<details id="parameter-section"/);
console.log('Breakable math preserves symbols, Boolean scope, intervals, and existing aligned environments.');
