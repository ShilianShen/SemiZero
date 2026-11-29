/* Parent-child structure of the recorded partial CAD, independent of plot sampling. */
globalThis.SemiZeroCellTree = (() => {
  'use strict';
  function buildTree(cells) {
    const root={id:'',cell:null,children:[],depth:0,dimension:0},nodes=new Map([['',root]]);
    for(const cell of cells) {
      if(!/^\d+(,\d+)*$/.test(cell.id)||nodes.has(cell.id))throw Error('Invalid cell path');
      const path=cell.id.split(',');
      if(cell.depth!==path.length)throw Error('Invalid cell depth');
      nodes.set(cell.id,{id:cell.id,cell,children:[],depth:cell.depth,dimension:0,index:Number(path.at(-1))});
    }
    for(const node of nodes.values()) {
      if(node===root)continue;
      const parentId=node.id.includes(',')?node.id.slice(0,node.id.lastIndexOf(',')):'';
      const parent=nodes.get(parentId);if(!parent)throw Error('Missing cell parent');
      parent.children.push(node);node.parent=parent;
    }
    function visit(node) {
      for(const child of node.children){child.dimension=node.dimension+(child.index%2===0?1:0);visit(child);}
    }
    visit(root);return {root,nodes};
  }
  function layoutTree(root,expanded) {
    const nodes=[],edges=[];let next=50,maxDepth=0;
    function visit(node) {
      const placed={node,x:24+node.depth*220,y:0};nodes.push(placed);maxDepth=Math.max(maxDepth,node.depth);
      const children=expanded.has(node.id)?node.children:[];
      const positions=children.map(child=>{const position=visit(child);edges.push({parent:placed,child:position});return position;});
      if(positions.length)placed.y=(positions[0].y+positions.at(-1).y)/2;
      else{placed.y=next;next+=78;}
      return placed;
    }
    visit(root);return {nodes,edges,width:244+maxDepth*220,height:Math.max(140,next)};
  }
  function layoutTable(root,levelCount) {
    const spans=new Map(),rows=Array.from({length:levelCount},()=>[]);
    function measure(node) {
      const span=node.children.length?node.children.reduce((total,child)=>total+measure(child),0):1;
      spans.set(node.id,span);return span;
    }
    const columns=measure(root);
    function place(node,start) {
      const span=spans.get(node.id);
      if(node.cell)rows[node.depth-1].push({node,start,span,placeholder:false});
      if(node.children.length) {
        let position=start;
        for(const child of node.children){place(child,position);position+=spans.get(child.id);}
      } else if(node.cell) {
        for(let depth=node.depth;depth<levelCount;depth++)rows[depth].push({node,start,span,placeholder:true});
      }
    }
    place(root,0);return {columns,rows};
  }
  const $=id=>document.getElementById(id);
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let result=null,model=null,expanded=new Set(['']),selected='',zoom=1,t=key=>key,tableStamp=null;
  const state=value=>value===null||value===undefined?'Undetermined':value?'True':'False';
  function setResult(next) {
    if(next===result)return;
    result=next;model=null;tableStamp=null;expanded=new Set(['']);selected='';zoom=1;
    $('cad-cell-table').replaceChildren();$('cad-table-status').textContent='';
    $('cad-tree-drawing').innerHTML='';$('cad-cell-detail').replaceChildren();$('cad-tree-count').textContent='';
  }
  const termLatex=(term,mapping)=>globalThis.SemiZeroMath.termLatex(term,mapping);
  function detail() {
    const container=$('cad-cell-detail');container.replaceChildren();
    const node=model.nodes.get(selected),heading=document.createElement('h4');
    heading.textContent=node.cell?t('Cell {cell}',{cell:node.id}):t('Base point in R^0');container.append(heading);
    if(!node.cell) {
      const text=document.createElement('p');text.textContent=t('The root represents the base point in R^0; it is not an additional exported cell.');container.append(text);return;
    }
    const coordinate=result.mapping?.[result.cad.variables[node.depth-1]]?.name||result.cad.variables[node.depth-1];
    for(const text of [t('Depth {depth}: {coordinate}',{depth:node.depth,coordinate}),t('Cell dimension: {dimension}',{dimension:node.dimension}),t('Cell {cell}: {truth}',{cell:node.id,truth:t(state(node.cell.truth))}),node.children.length?t('Recorded children: {count}',{count:node.children.length}):node.cell.earlyTermination?t('Truth is determined before the final coordinate; no higher-level cells were recorded for this branch.'):node.depth===result.cad.variables.length?t('Final coordinate level reached.'):t('No higher-level cells were recorded; their count and truth are not inferred.')]) {
      const p=document.createElement('p');p.textContent=text;container.append(p);
    }
    const samples=node.cell.samples||[];
    if(!samples.length)return;
    const note=document.createElement('p');note.className='visualization-note';note.textContent=t('These isolating intervals describe sample points, not cell boundaries.');container.append(note);
    const mapping={...result.mapping},path=node.id.split(',');
    samples.forEach(([variable],i)=>{mapping[variable]={...mapping[variable],latex:`\\sigma_{${path.slice(0,i+1).join(',')}}`};});
    for(const [variable,polynomial,lower,upper] of samples) {
      const row=document.createElement('div');row.className='math step-math';
      try {
        const sigma=termLatex(variable,mapping),name=result.mapping?.[variable]?.latex||variable;
        const latex=`${name}=${sigma},\\quad ${termLatex(polynomial,mapping)}=0,\\quad ${sigma}\\in\\left[${termLatex(lower,mapping)},${termLatex(upper,mapping)}\\right]`;
        globalThis.SemiZeroMath.render(row,latex,{displayMode:true});
      } catch {row.textContent=t('Sample data unavailable.');}
      container.append(row);
    }
  }
  function renderTable() {
    const language=t('CAD cell table');
    if(tableStamp?.model===model&&tableStamp.selected===selected&&tableStamp.language===language)return;
    const table=$('cad-cell-table'),levels=result.cad.variables,layout=layoutTable(model.root,levels.length);
    $('cad-table-status').textContent='';
    table.replaceChildren();table.setAttribute('aria-rowcount',String(levels.length));table.setAttribute('aria-colcount',String(layout.columns+1));
    const headerWidth=Math.max(128,...levels.map(key=>(result.mapping?.[key]?.name||key).length*14+32));
    table.style.minWidth=`${headerWidth+layout.columns*78}px`;
    const ancestry=new Set();let ancestor=model.nodes.get(selected);
    while(ancestor){ancestry.add(ancestor.id);ancestor=ancestor.parent;}
    layout.rows.forEach((entries,index)=>{
      const row=document.createElement('div');row.className='cad-cell-row';row.setAttribute('role','row');row.setAttribute('aria-rowindex',String(index+1));
      const header=document.createElement('div');header.className='cad-cell-rowhead';header.style.flexBasis=`${headerWidth}px`;header.setAttribute('role','rowheader');header.setAttribute('aria-colindex','1');
      const prefix=document.createElement('div');prefix.className='inline-math';
      const names=levels.slice(0,index+1).map(key=>result.mapping?.[key]?.name||key);
      const latex=levels.slice(0,index+1).map(key=>result.mapping?.[key]?.latex||globalThis.SemiZeroMath.identifier(key));
      globalThis.SemiZeroMath.render(prefix,`(${latex.join(',\\allowbreak ')})`,{fallback:`(${names.join(', ')})`});
      const count=document.createElement('span');count.className='cad-cell-rowcount';count.textContent=t('Recorded cells: {count}',{count:entries.filter(entry=>!entry.placeholder).length});
      header.append(prefix,count);row.append(header);
      const cells=document.createElement('div');cells.className='cad-cell-rowbody';cells.setAttribute('role','presentation');
      for(const entry of entries) {
        const node=entry.node,cell=document.createElement('div'),button=document.createElement('button'),symbol=document.createElement('span'),caption=document.createElement('span');
        cell.className=entry.placeholder?'cad-table-gap':'cad-table-cell';cell.setAttribute('role','cell');cell.setAttribute('aria-colindex',String(entry.start+2));cell.setAttribute('aria-colspan',String(entry.span));cell.style.flex=`0 0 ${100*entry.span/layout.columns}%`;
        button.type='button';button.dataset.cellId=node.id;button.setAttribute('data-cell-id',node.id);
        const truth=t(state(node.cell.truth));
        button.className=`cad-cell-button ${node.cell.truth===true?'cad-yes':node.cell.truth===false?'cad-no':'cad-unknown'}${selected===node.id?' selected':ancestry.has(node.id)?' ancestor':''}${node.cell.earlyTermination?' early-termination':''}`;
        button.setAttribute('aria-pressed',String(selected===node.id));
        if(entry.placeholder) {
          symbol.textContent=t(node.cell.earlyTermination?'Early termination':'Not lifted');
          caption.textContent=t('No recorded cell at this level');
          button.setAttribute('aria-label',`${t('Cell {cell}',{cell:node.id})} · ${symbol.textContent} · ${caption.textContent}`);
        } else {
          const letter=document.createElement('i'),path=document.createElement('sub');letter.textContent='C';path.textContent=node.id;symbol.append(letter,path);symbol.className='cad-cell-symbol';
          caption.textContent=node.cell.earlyTermination?t('Early termination'):`${t(node.index%2?'Section':'Sector')} · d=${node.dimension}`;
          button.setAttribute('aria-label',`${t('Cell {cell}: {truth}',{cell:node.id,truth})} · ${caption.textContent}`);
        }
        caption.className='cad-cell-caption';button.title=button.getAttribute('aria-label');button.append(symbol,caption);cell.append(button);cells.append(cell);
      }
      row.append(cells);table.append(row);
    });
    tableStamp={model,selected,language};
  }
  function render(focus=false) {
    if(!$('cad-map').open||!result?.cad?.cells?.length)return;
    try {
      if(!model)model=buildTree(result.cad.cells);
      renderTable();
      const diagram=layoutTree(model.root,expanded),path=new Set();let ancestor=model.nodes.get(selected);
      while(ancestor){path.add(ancestor.id);ancestor=ancestor.parent;}
      let svg='';
      for(const {parent,child} of diagram.edges) {
        const x=parent.x+180,y=parent.y,cx=child.x,cy=child.y;
        svg+=`<path class="cad-tree-edge${path.has(child.node.id)?' on-path':''}" d="M${x},${y} C${x+20},${y} ${cx-20},${cy} ${cx},${cy}"/>`;
      }
      for(const {node,x,y} of diagram.nodes) {
        const key=result.cad.variables[node.depth-1],coordinate=result.mapping?.[key]?.name||key;
        const title=node.cell?t('Cell {cell}',{cell:node.id}):t('Base point in R^0');
        const name=node.id.length>22?`…${node.id.slice(-20)}`:node.id;
        const caption=node.cell?.earlyTermination?t('Early termination'):node.cell?`${coordinate} · ${t(node.index%2?'Section':'Sector')} · d=${node.dimension}`:t('Base point in R^0');
        const truth=t(state(node.cell?.truth)),status=node.cell?.truth===true?'cad-yes':node.cell?.truth===false?'cad-no':'cad-unknown';
        const canExpand=node.children.length>0,open=expanded.has(node.id);
        const accessible=`${title} · ${caption} · ${truth}${canExpand?` · ${t(open?'Collapse branch':'Expand branch')}`:''}`;
        svg+=`<g class="cad-tree-node ${status}${selected===node.id?' selected':''}${node.cell?.earlyTermination?' early-termination':''}" data-cell-id="${escape(node.id)}" role="button" tabindex="0" aria-label="${escape(accessible)}"${canExpand?` aria-expanded="${open}"`:''} transform="translate(${x},${y-26})"><title>${escape(accessible)}</title><rect width="180" height="52" rx="${node.cell&&node.index%2?8:2}"/><text class="cad-cell-symbol" x="10" y="20">${globalThis.SemiZeroMath.svgCell(name)}</text><text class="cad-tree-caption" x="10" y="39">${escape(caption.length>27?`${caption.slice(0,26)}…`:caption)}</text>${canExpand?`<text class="cad-tree-toggle" x="165" y="21">${open?'−':'+'}</text>`:''}</g>`;
      }
      const drawing=$('cad-tree-drawing');drawing.setAttribute('viewBox',`0 0 ${diagram.width} ${diagram.height}`);drawing.setAttribute('width',String(diagram.width*zoom));drawing.setAttribute('height',String(diagram.height*zoom));drawing.innerHTML=svg;
      $('cad-tree-count').textContent=t('Showing {shown} of {total} recorded cells.',{shown:diagram.nodes.length-1,total:result.cad.cells.length});
      $('cad-tree-zoom-value').textContent=`${Math.round(zoom*100)}%`;
      detail();
      if(focus)drawing.querySelector(`[data-cell-id="${selected}"]`)?.focus();
    } catch {
      tableStamp=null;
      $('cad-cell-table').replaceChildren();$('cad-tree-drawing').innerHTML='';$('cad-cell-detail').replaceChildren();$('cad-tree-count').textContent=t('The recorded cell tree could not be displayed.');$('cad-table-status').textContent=t('The recorded cell tree could not be displayed.');
    }
  }
  function activate(id,focus=false) {
    if(!model?.nodes.has(id))return;
    selected=id;const node=model.nodes.get(id);
    if(node.children.length){if(expanded.has(id))expanded.delete(id);else expanded.add(id);}
    render(focus);
  }
  function mount({t:translate}) {
    t=translate;
    $('cad-cell-table').addEventListener('click',event=>{
      const node=event.target.closest('[data-cell-id]');if(!node||!model?.nodes.has(node.dataset.cellId))return;
      selected=node.dataset.cellId;render();
      $('cad-cell-table').querySelector(`[data-cell-id="${selected}"]`)?.focus();
    });
    $('cad-tree-drawing').addEventListener('click',event=>{const node=event.target.closest('[data-cell-id]');if(node)activate(node.dataset.cellId);});
    $('cad-tree-drawing').addEventListener('keydown',event=>{
      if(!['Enter',' '].includes(event.key))return;
      const node=event.target.closest('[data-cell-id]');if(!node)return;
      event.preventDefault();activate(node.dataset.cellId,true);
    });
    $('cad-tree-expand').addEventListener('click',()=>{if(!model)return;expanded=new Set(model.nodes.keys());render();});
    $('cad-tree-collapse').addEventListener('click',()=>{expanded=new Set(['']);selected='';render();});
    for(const [id,factor] of [['cad-tree-zoom-in',1.25],['cad-tree-zoom-out',.8]])$(id).addEventListener('click',()=>{zoom=Math.min(2,Math.max(.25,zoom*factor));render();});
  }
  return {buildTree,layoutTree,layoutTable,setResult,render,mount};
})();
