/* Verify recorded parentage, complete reachability, layout, and interactive selection. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'web/ui/cell-tree.js'),'utf8');
const context={};vm.createContext(context);vm.runInContext(source,context);
const {buildTree,layoutTree,layoutTable}=context.SemiZeroCellTree;
const cell=(id,truth=null)=>({id,index:Number(id.split(',').at(-1)),depth:id.split(',').length,truth,samples:[]});
const cells=['0,1,0','10','1,0','0,2','1','0,1','0'].map(id=>cell(id));
const model=buildTree(cells);
assert.deepEqual(Array.from(model.root.children,n=>n.id),['10','1','0'],'Stack order follows the recorded trace, not insertion indices');
assert.equal(model.nodes.get('0,1,0').parent.id,'0,1');assert.equal(model.nodes.get('0,1').parent.id,'0');
assert.equal(model.nodes.get('0').parent,model.root);
for(const [id,dimension] of [['0',1],['1',0],['0,1',1],['0,2',2],['0,1,0',2]])assert.equal(model.nodes.get(id).dimension,dimension);
const collapsed=layoutTree(model.root,new Set(['']));
assert.equal(collapsed.nodes.length,4);assert.equal(collapsed.edges.length,3);
const all=layoutTree(model.root,new Set(model.nodes.keys()));
assert.equal(all.nodes.length,cells.length+1);assert.equal(all.edges.length,cells.length);
for(const edge of all.edges) {
 assert.equal(edge.child.node.parent,edge.parent.node);assert.ok(edge.child.x>edge.parent.x);
}
for(const placed of all.nodes)assert.ok(placed.x>=0&&placed.y>=0&&placed.x+180<=all.width&&placed.y+26<=all.height);
const leafYs=all.nodes.filter(p=>!p.node.children.length).map(p=>p.y);
assert.equal(new Set(leafYs).size,leafYs.length,'Leaf boxes never overlap');
const bands=layoutTable(model.root,3);
assert.equal(bands.rows.length,3);
for(const row of bands.rows) {
 assert.equal(row.reduce((sum,entry)=>sum+entry.span,0),bands.columns,'Every row covers the same horizontal slots');
 let boundary=0;for(const entry of row){assert.equal(entry.start,boundary);boundary+=entry.span;}
}
assert.equal(bands.rows.flat().filter(entry=>!entry.placeholder).length,cells.length,'Each actual cell occurs exactly once');
for(let i=1;i<bands.rows.length;i++)for(const entry of bands.rows[i]) {
 const parent=bands.rows[i-1].find(candidate=>candidate.start<=entry.start&&candidate.start+candidate.span>=entry.start+entry.span);
 assert.ok(parent,'A lower cell is horizontally contained in its ancestor band');
 if(!entry.placeholder)assert.equal(entry.node.parent.id,parent.node.id);
}
assert.throws(()=>buildTree([cell('0,1')]),/parent/);
assert.throws(()=>buildTree([cell('0'),cell('0')]),/path/);
assert.throws(()=>buildTree([{...cell('0'),depth:2}]),/depth/);
assert.throws(()=>buildTree([cell('0<script>')]),/path/);
const large=[],queue=['0','1'];
for(let i=0;i<4096;i++){const id=queue[i];large.push(cell(id));queue.push(`${id},0`,`${id},1`);}
const big=buildTree(large),bigLayout=layoutTree(big.root,new Set(big.nodes.keys()));
assert.equal(bigLayout.nodes.length,4097);assert.equal(bigLayout.edges.length,4096);
assert.equal(new Set(bigLayout.nodes.map(n=>n.node.id)).size,4097,'All recorded cells remain reachable');
const bigBands=layoutTable(big.root,Math.max(...large.map(c=>c.depth)));
assert.equal(bigBands.rows.flat().filter(entry=>!entry.placeholder).length,4096);
for(const row of bigBands.rows)assert.equal(row.reduce((sum,entry)=>sum+entry.span,0),bigBands.columns);
assert.ok(bigBands.rows.some(row=>row.some(entry=>entry.span>1000)),'Large spans remain supported without native colspan clamping');
assert.deepEqual(cells.map(c=>Object.keys(c)),cells.map(()=>['id','index','depth','truth','samples']),'Backend records remain unmodified');

vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),context);
const {rootLatex,intervalLatex}=context.SemiZeroCellTree;
const mapping={x:{name:'x',latex:'x'},y:{name:'y',latex:'y'}};
const boundaryRoot=(rank,total,coefficients)=>[1,['plus',['expt','y','2'],'x'],'y',rank,total,coefficients];
assert.equal(rootLatex(boundaryRoot(1,2,[[2,'x',1],[0,'-1',-1]]),mapping),'-\\sqrt{\\frac{1}{x}}','A symbolic leading coefficient must remain in the denominator');
assert.equal(rootLatex(boundaryRoot(1,1,[[1,'x',1],[0,'-1',-1]]),mapping),'\\frac{1}{x}');
assert.equal(rootLatex(boundaryRoot(1,2,[[2,'1',1],[1,'x',0],[0,'-1',-1]]),mapping).includes('x'),true,'Nonleading coefficients cannot be erased just because the sample sign is zero');
const negativeLeading=rootLatex(boundaryRoot(1,2,[[2,'-1',-1],[1,'1',1],[0,'1',1]]),mapping);
assert.ok(negativeLeading.includes('+\\sqrt'),'The smaller root uses the plus sign when the leading coefficient is negative');
assert.match(rootLatex([1,['plus',['expt','y','3'],'y','x'],'y',2,3,[]],mapping),/Root/);
assert.equal(intervalLatex({samples:[['y','y','0','0']]},new Map(),mapping),null,'Sample isolating intervals never become cell bounds');
assert.equal(intervalLatex({bounds:['interval','minf',42]},new Map(),mapping),null,'Missing boundary definitions are not guessed');

class Element {
 constructor(tagName){this.tagName=tagName;this.children=[];this.handlers={};this.style={};this.dataset={};this.innerHTML='';this.textContent='';this.open=false;this.scrollTop=0;this.scrollLeft=0;}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;this.textContent='';}
 setAttribute(key,value){this[key]=value;}
 getAttribute(key){return this[key];}
 addEventListener(key,handler){this.handlers[key]=handler;}
 querySelector(){return {focus:()=>{this.focused=true;}};}
 getBoundingClientRect(){return {width:this.measuredWidth||0,height:this.measuredHeight||0};}
}
const elements=new Map(),node=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const resizeObservers=[],fontEvents={};
const ui={document:{getElementById:node,createElement:tagName=>new Element(tagName),fonts:{ready:{then(callback){fontEvents.ready=callback;}},addEventListener(type,callback){fontEvents[type]=callback;}}},ResizeObserver:class{constructor(callback){this.callback=callback;resizeObservers.push(this);}observe(element){this.element=element;}}};vm.createContext(ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/i18n.js'),'utf8'),ui);
vm.runInContext(fs.readFileSync(path.join(root,'web/ui/math.js'),'utf8'),ui);
vm.runInContext(source,ui);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ui);
const realRender=ui.katex.renderToString,rendered=[];
delete ui.katex.renderToString;
ui.katex.render=(latex,element)=>{realRender(latex,{throwOnError:true});rendered.push(latex);element.textContent=latex;};
let locale='en-US';const tree=ui.SemiZeroCellTree;
tree.mount({t:(key,params)=>ui.SemiZeroI18n.t(key,locale,params)});
const result={cad:{variables:['sx','sy'],boundaryRoots:[[1,'sy','sy',1,1,[[1,'1',1]]]],partial:true,cells:[
 {...cell('0',true),bounds:['interval','minf','pinf'],samples:[['sx',['plus','sx','1'],'-1','-1']]},
 {...cell('0,1',false),bounds:['point',1],samples:[['sx',['plus','sx','1'],'-1','-1'],['sy',['plus','sy','sx'],'1','1']]},
 {...cell('1',false),earlyTermination:true},
]},mapping:{sx:{name:'alpha',latex:'\\alpha'},sy:{name:'beta',latex:'\\beta'}}};
tree.setResult(result);tree.render();assert.equal(node('cad-tree-drawing').innerHTML,'','Closed disclosure stays lazy');
node('cad-map').open=true;tree.render();
const initialTable=node('cad-cell-table');
assert.equal(initialTable['aria-rowcount'],'2');assert.equal(initialTable['aria-colcount'],'3');
assert.equal(initialTable.children[0].children[0].children[0].scope,'row','Coordinate prefixes start in the left row headers');
assert.equal(node('cad-table-transpose')['aria-pressed'],'true');
node('cad-table-transpose').handlers.click();

const table=node('cad-cell-table');assert.equal(table.children.length,2);
const headings=()=>table.children[0].children[0].children,bodyRows=()=>table.children[1].children;
assert.equal(table['aria-rowcount'],'3');assert.equal(table['aria-colcount'],'2');
assert.ok(headings()[1].children[0].textContent.includes('\\beta'),'Column headers contain coordinate prefixes');
assert.equal(headings()[1].children[1].textContent,'Recorded cells: 1');
assert.ok(Array.from(headings()).every(header=>header.tagName==='th'&&header.scope==='col'));
assert.equal(bodyRows().length,2);
assert.equal(bodyRows()[1].children.filter(cell=>cell.className==='cad-table-gap').length,1,'Early leaves receive non-cell continuation slots');
for(const row of bodyRows())for(const cell of row.children)assert.equal(cell.children[0].children.length,cell.className==='cad-table-gap'?0:1,'Only actual cells receive an interval formula, without captions');
assert.match(bodyRows()[0].children[0].children[0].className,/cad-kept/);
assert.match(bodyRows()[0].children[1].children[0].className,/cad-excluded/);
assert.match(bodyRows()[0].children[0].children[0]['aria-label'],/True/,'Truth remains available to assistive technology');
assert.match(bodyRows()[1].children[0].children[0].className,/early-termination/);
assert.match(bodyRows()[1].children[1].children[0]['aria-label'],/No recorded cell at this level/);
assert.doesNotMatch(bodyRows()[1].children[1].children[0].className,/cad-kept|cad-excluded/,'Unrecorded cells do not receive an exclusion color');
const firstButton=bodyRows()[0].children[0].children[0],secondButton=bodyRows()[0].children[1].children[0];
const firstFormula=firstButton.children[0],secondFormula=secondButton.children[0];
assert.equal(firstFormula.hidden,true,'Unmeasurable formulas stay hidden until the table has a layout');
assert.equal(resizeObservers[0].element,table);
Object.assign(firstButton,{clientWidth:120,clientHeight:32});Object.assign(firstFormula,{measuredWidth:90,measuredHeight:12});
Object.assign(secondButton,{clientWidth:24,clientHeight:32});Object.assign(secondFormula,{measuredWidth:60,measuredHeight:12});
resizeObservers[0].callback();
assert.equal(firstFormula.hidden,false,'A formula that fits is displayed');
assert.equal(secondFormula.hidden,true,'A formula wider than its cell is omitted');
secondButton.clientWidth=120;secondButton.clientHeight=8;resizeObservers[0].callback();
assert.equal(secondFormula.hidden,true,'Vertical overflow also hides the formula');
secondButton.clientHeight=32;resizeObservers[0].callback();
assert.equal(secondFormula.hidden,false,'Increasing available space restores the formula');
firstFormula.measuredHeight=40;fontEvents.loadingdone();
assert.equal(firstFormula.hidden,true,'Font metric changes trigger a new fit check');
firstFormula.measuredHeight=12;fontEvents.ready();
assert.equal(firstFormula.hidden,false);
firstButton.clientWidth=0;resizeObservers[0].callback();assert.equal(firstFormula.hidden,true,'Hidden steps do not leave visible formulas');
firstButton.clientWidth=120;resizeObservers[0].callback();assert.equal(firstFormula.hidden,false);
assert.equal(firstButton.clientHeight,32,'Fitting never enlarges a cell');
assert.match(node('cad-tree-count').textContent,/2 of 3/);assert.match(node('cad-tree-drawing').innerHTML,/early-termination/);assert.match(node('cad-tree-drawing').innerHTML,/Early termination/);assert.doesNotMatch(node('cad-tree-drawing').innerHTML,/data-cell-id="0,1"/);
const event=(id,key,placeholder=false)=>({target:{closest:()=>({dataset:{cellId:id,cellPlaceholder:String(placeholder)}})},key,preventDefault(){}});
const preview=node('cad-cell-preview-formula'),initialTableRow=bodyRows()[0],initialDetail=node('cad-cell-detail').children[0];
assert.equal(preview.textContent,'Hover over a cell or focus it to view its interval.');
assert.ok(rendered.every(latex=>!latex.includes('\\in ')),'Inline intervals omit the variable prefix used by the preview');
node('cad-cell-table').handlers.mouseover(event('0'));
assert.ok(preview.textContent.includes('\\alpha\\in ')&&preview.textContent.includes('-\\infty')&&preview.textContent.includes('+\\infty'));
assert.equal(bodyRows()[0],initialTableRow,'Hovering never rebuilds the table');
assert.equal(node('cad-cell-detail').children[0],initialDetail,'Hovering does not select cells or render sample details');
node('cad-cell-table').handlers.mouseover(event('0,1'));
assert.equal(preview.textContent,'\\beta\\in \\left\\{0\\right\\}');
node('cad-cell-table').handlers.mouseleave();
assert.equal(preview.textContent,'Hover over a cell or focus it to view its interval.');
node('cad-cell-table').handlers.focusin(event('0'));
node('cad-cell-table').handlers.mouseover(event('0,1'));
node('cad-cell-table').handlers.mouseleave();
assert.ok(preview.textContent.includes('\\alpha\\in '),'Keyboard focus survives the pointer leaving the table');
node('cad-cell-table').handlers.focusout();
assert.equal(preview.textContent,'Hover over a cell or focus it to view its interval.');
node('cad-cell-table').handlers.mouseover(event('1',undefined,true));
assert.equal(preview.textContent,'No recorded cell at this level','Placeholders never preview parent bounds');
node('cad-cell-table').handlers.mouseover(event('1'));
assert.equal(preview.textContent,'Exact bounds not recorded');
node('cad-cell-table').handlers.mouseleave();
node('cad-tree-drawing').handlers.click(event('1'));
assert.ok(node('cad-cell-detail').children.some(child=>child.textContent.includes('Truth is determined before the final coordinate')));
assert.equal(node('cad-tree-drawing').innerHTML.match(/early-termination/g).length,1,'Final-coordinate leaves do not receive an early-stop marker');
node('cad-tree-drawing').handlers.click(event('0'));
assert.match(node('cad-tree-count').textContent,/3 of 3/);assert.match(node('cad-tree-drawing').innerHTML,/data-cell-id="0,1"/);
assert.equal(node('cad-cell-detail').children[0].textContent,'Cell 0');
assert.ok(rendered.some(latex=>latex.includes('\\sigma_{0}')),'Selected cells expose exact sample data');
node('cad-tree-drawing').handlers.keydown(event('0,1','Enter'));
assert.equal(node('cad-cell-detail').children[0].textContent,'Cell 0,1');
assert.ok(node('cad-cell-detail').children.some(child=>child.textContent==='Final coordinate level reached.'));
assert.ok(rendered.some(latex=>latex.includes('\\sigma_{0,1}')&&latex.includes('\\sigma_{0}')),'Sample dependencies refer to ancestor samples');
assert.match(node('cad-tree-drawing').innerHTML,/on-path/);assert.equal(node('cad-tree-drawing').focused,true);
node('cad-tree-drawing').handlers.keydown(event('0',' '));
assert.match(node('cad-tree-count').textContent,/2 of 3/);assert.equal(node('cad-cell-detail').children[0].textContent,'Cell 0');
const expandedBefore=node('cad-tree-count').textContent;
node('cad-cell-table').handlers.click(event('0,1'));
assert.equal(node('cad-cell-detail').children[0].textContent,'Cell 0,1');
assert.equal(node('cad-tree-count').textContent,expandedBefore,'Table selection does not collapse tree branches');
assert.equal(table.focused,true);
assert.ok(bodyRows()[0].children[0].children[0].className.includes('ancestor'));
node('cad-cell-table').handlers.click(event('0'));
node('cad-tree-expand').handlers.click();assert.match(node('cad-tree-count').textContent,/3 of 3/);
node('cad-tree-zoom-in').handlers.click();assert.equal(node('cad-tree-zoom-value').textContent,'125%');
const priorWidth=Number(node('cad-tree-drawing').width);
const transpose=node('cad-table-transpose'),beforeTransposeTree=node('cad-tree-count').textContent;
transpose.handlers.click();
assert.equal(transpose['aria-pressed'],'true');assert.equal(table['aria-rowcount'],'2');assert.equal(table['aria-colcount'],'3');
const levelRows=()=>table.children[0].children,levelCells=index=>levelRows()[index].children[1].children[0].children;
assert.equal(levelRows()[0].children[0].scope,'row');assert.equal(levelRows()[0].children[0].role,'rowheader');
assert.equal(levelCells(0)[0]['aria-colspan'],'1');assert.equal(levelCells(1)[0]['aria-colindex'],'2');
assert.equal(levelCells(1)[1].className,'cad-table-gap');
assert.ok(levelCells(0)[0].children[0].className.includes('selected'),'Transposition preserves the selected cell');
assert.equal(node('cad-tree-count').textContent,beforeTransposeTree);assert.equal(node('cad-tree-zoom-value').textContent,'125%');
assert.equal(preview.textContent,'Hover over a cell or focus it to view its interval.');
node('cad-cell-table').handlers.mouseover(event('0,1'));assert.ok(preview.textContent.includes('0'));
const horizontalButton=levelCells(0)[0].children[0],horizontalFormula=horizontalButton.children[0];
Object.assign(horizontalButton,{clientWidth:200,clientHeight:32});Object.assign(horizontalFormula,{measuredWidth:90,measuredHeight:12});
resizeObservers[0].callback();assert.equal(horizontalFormula.hidden,false,'Formula fitting works after transposition');
transpose.handlers.click();
assert.equal(transpose['aria-pressed'],'false');assert.equal(table['aria-rowcount'],'3');assert.equal(table['aria-colcount'],'2');
assert.ok(bodyRows()[0].children[0].children[0].className.includes('selected'));
transpose.handlers.click();

node('cad-cell-table').handlers.focusin(event('0'));
for(locale of ['ru-RU','ja-JP']) {
 tree.render();assert.equal(node('cad-cell-detail').children[0].textContent,ui.SemiZeroI18n.t('Cell {cell}',locale,{cell:'0'}));
 assert.equal(node('cad-tree-count').textContent,ui.SemiZeroI18n.t('Showing {shown} of {total} recorded cells.',locale,{shown:3,total:3}));
 assert.equal(Number(node('cad-tree-drawing').width),priorWidth,'Tree state survives Russian and Japanese selection');
 assert.equal(transpose['aria-pressed'],'true','Orientation survives locale changes');assert.equal(levelRows()[0].children[0].scope,'row');
 assert.equal(node('cad-cell-preview-label').textContent,ui.SemiZeroI18n.t('Depth {depth}: {coordinate}',locale,{depth:1,coordinate:'alpha'}));
}
locale='zh-CN';tree.render();assert.match(node('cad-cell-detail').children[0].textContent,/胞腔/);
assert.match(node('cad-tree-count').textContent,/3 \/ 3/);assert.equal(Number(node('cad-tree-drawing').width),priorWidth);
node('cad-tree-collapse').handlers.click();assert.match(node('cad-tree-count').textContent,/2 \/ 3/);
assert.equal(node('cad-cell-detail').children[0].textContent,'R^0 中的基点');
tree.setResult({cad:{variables:['sx','sy'],cells:['0','0,0','0,1','0,2','1'].map(id=>cell(id))},mapping:result.mapping});tree.render();
assert.equal(transpose['aria-pressed'],'true','New results preserve the chosen orientation');
assert.equal(levelCells(0)[0]['aria-colspan'],'3');
transpose.handlers.click();
assert.equal(table['aria-rowcount'],'5');assert.equal(table['aria-colcount'],'2');
assert.equal(bodyRows()[0].children[0].rowspan,'3','Parent cells span the vertical rows occupied by descendants');
assert.match(bodyRows()[0].children[0].children[0].className,/cad-kept/,'An undetermined parent stays green while later coordinates remain');
assert.ok(bodyRows()[0].children[0].children[0]['aria-label'].includes(ui.SemiZeroI18n.t('Undetermined',locale)),'Green does not overwrite the actual undetermined truth');
assert.equal(bodyRows()[0].children[0]['aria-rowspan'],'3');
assert.equal(bodyRows()[1].children.length,1,'A spanning parent is not repeated in subsequent rows');
assert.equal(bodyRows()[1].children[0]['aria-colindex'],'2');
assert.equal(bodyRows()[3].children.length,2,'The next parent starts after the previous descendant group');
tree.setResult({cad:{variables:Array.from({length:bigBands.rows.length},(_,i)=>`v${i}`),cells:large}});tree.render();
transpose.handlers.click();
assert.ok(levelCells(0).some(cell=>Number(cell['aria-colspan'])>1000),'Horizontal spans avoid native colspan limits');
assert.equal(Array.from(levelRows()).flatMap((row,i)=>Array.from(levelCells(i))).filter(cell=>cell.className==='cad-table-cell').length,4096,'Both orientations preserve every recorded cell');
tree.setResult(null);assert.equal(preview.textContent,ui.SemiZeroI18n.t('Hover over a cell or focus it to view its interval.',locale),'New results clear any stale interval preview');assert.equal(node('cad-tree-drawing').innerHTML,'');assert.equal(node('cad-cell-detail').children.length,0);
tree.setResult({cad:{cells:[cell('0,1')],variables:['sx','sy']}});tree.render();assert.match(node('cad-tree-count').textContent,/无法显示/);
assert.equal(node('cad-cell-table').children.length,0);assert.ok(node('cad-table-status').textContent);
assert.ok(html.includes(source),'Standalone bundles the current cell-tree renderer');
console.log('CAD transpose control, both orientations, formula fitting, horizontal and vertical spans, placeholders, selection, parent paths, all 4096 cells, dimensions, layout, lazy branches, selection, keyboard activation, exact samples, zoom, locale preservation, and recovery passed.');
