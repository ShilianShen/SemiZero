/* Recorded CAD hierarchy and aligned cell table, independent of plot sampling. */
globalThis.SemiZeroCellTable = (() => {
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
  function rational(term) {
    const reduce=(n,d)=>{if(d===0n)return null;let a=n<0n?-n:n,b=d<0n?-d:d;while(b){const r=a%b;a=b;b=r;}return {n:(d<0n?-n:n)/(a||1n),d:(d<0n?-d:d)/(a||1n)};};
    if(!Array.isArray(term))return /^-?\d+$/.test(term)?{n:BigInt(term),d:1n}:null;
    const [op,...args]=term,values=args.map(rational);if(values.some(v=>!v))return null;
    if(op==='minus')return {n:-values[0].n,d:values[0].d};
    if(op==='plus')return values.reduce((a,b)=>reduce(a.n*b.d+b.n*a.d,a.d*b.d),{n:0n,d:1n});
    if(op==='difference')return reduce(values[0].n*values[1].d-values[1].n*values[0].d,values[0].d*values[1].d);
    if(op==='times')return values.reduce((a,b)=>reduce(a.n*b.n,a.d*b.d),{n:1n,d:1n});
    if(op==='quotient')return reduce(values[0].n*values[1].d,values[0].d*values[1].n);
    return null;
  }
  function rootLatex(root,mapping) {
    const [,polynomial,variable,rank,total,rawCoefficients]=root,coefficients=new Map((Array.isArray(rawCoefficients)?rawCoefficients:[]).map(([degree,value,sign])=>[Number(degree),{value,sign:Number(sign)}]));
    const math=globalThis.SemiZeroMath,tex=term=>math.termLatex(term,mapping);
    const value=degree=>coefficients.get(degree)?.value||'0';
    const numeric=term=>{const q=rational(term);return q?(q.d===1n?String(q.n):`\\frac{${q.n}}{${q.d}}`):null;};
    const negative=term=>{
      const q=rational(term);if(q)return q.n===0n?'0':q.d===1n?String(-q.n):`\\frac{${-q.n}}{${q.d}}`;
      if(Array.isArray(term)&&term[0]==='minus')return tex(term[1]);
      if(Array.isArray(term)&&term[0]==='plus') {
        const children=term.slice(1).map(child=>({child,q:rational(child)})).sort((a,b)=>Number(!!b.q)-Number(!!a.q));
        return children.map(({child,q},i)=>{const text=q?negative(child):Array.isArray(child)&&child[0]==='minus'?tex(child[1]):`-${tex(child)}`;return i&& !text.startsWith('-')?`+${text}`:text;}).join('');
      }
      return `-\\left(${tex(term)}\\right)`;
    };
    const divide=(numerator,denominator)=>{
      const n=rational(numerator),d=rational(denominator);
      if(n&&d)return numeric(['quotient',numerator,denominator]);
      if(n?.n===0n)return '0';
      if(d&&d.n===d.d)return tex(numerator);
      return `\\frac{${numeric(numerator)||tex(numerator)}}{${numeric(denominator)||tex(denominator)}}`;
    };
    const degree=coefficients.size?Math.max(...coefficients.keys()):0;
    if(degree===1)return divide(['minus',value(0)],value(1));
    if(degree===2) {
      if(Number(total)===1)return divide(['minus',value(1)],['times','2',value(2)]);
      const b=rational(value(1));
      if(b?.n===0n) {
        const a=rational(value(2));
        const radicand=a&&a.n===a.d?negative(value(0)):divide(['minus',value(0)],value(2));
        return `${Number(rank)===1?'-':''}\\sqrt{${radicand}}`;
      }
      const discriminant=tex(['difference',['expt',value(1),'2'],['times','4',value(2),value(0)]]);
      const sign=(Number(rank)===1?-1:1)*coefficients.get(2).sign;
      return `\\frac{${negative(value(1))}${sign<0?'-':'+'}\\sqrt{${discriminant}}}{${tex(['times','2',value(2)])}}`;
    }
    return `\\operatorname{Root}_{${tex(variable)},${Number(rank)}}\\!\\left(${tex(polynomial)}\\right)`;
  }
  function intervalLatex(cell,roots,mapping) {
    const bounds=cell.bounds;if(!Array.isArray(bounds))return null;
    const endpoint=id=>id==='minf'?'-\\infty':id==='pinf'?'+\\infty':roots.has(String(id))?rootLatex(roots.get(String(id)),mapping):null;
    if(bounds[0]==='point'){const point=endpoint(bounds[1]);return point===null?null:`\\left\\{${point}\\right\\}`;}
    if(bounds[0]==='interval'){const lo=endpoint(bounds[1]),hi=endpoint(bounds[2]);return lo===null||hi===null?null:`\\left(${lo},\\,${hi}\\right)`;}
    return null;
  }
  const $=id=>document.getElementById(id);
  let result=null,model=null,selected='',t=key=>key,tableStamp=null,hovered=null,focused=null,roots=new Map();
  let formulaCells=[],fitPending=false,levelRows=true;
  const state=value=>value===null||value===undefined?'Undetermined':value?'True':'False';
  function setResult(next) {
    if(next===result)return;
    result=next;model=null;tableStamp=null;selected='';hovered=focused=null;formulaCells=[];
    roots=new Map((result?.cad?.boundaryRoots||[]).map(root=>[String(root[0]),root]));
    $('cad-cell-table').replaceChildren();$('cad-table-status').textContent='';
    $('cad-cell-detail').replaceChildren();
    renderPreview();
  }
  function fitCellFormulas() {
    const visible=formulaCells.map(entry=>({...entry,width:entry.button.clientWidth-4,height:entry.button.clientHeight-2}));
    const candidates=[];
    for(const entry of visible) {
      const {formula,node,width,height}=entry;
      if(!(width>0&&height>0)){formula.hidden=true;continue;}
      const latex=intervalLatex(node.cell,roots,result.mapping||{});
      if(!latex){formula.hidden=true;continue;}
      formula.hidden=false;formula.style.visibility='hidden';
      globalThis.SemiZeroMath.render(formula,latex);
      candidates.push(entry);
    }
    const measurements=candidates.map(entry=>({...entry,size:entry.formula.getBoundingClientRect()}));
    for(const {formula,width,height,size} of measurements) {
      formula.hidden=!(size.width>0&&size.height>0&&size.width<=width&&size.height<=height);
      formula.style.visibility='';
    }
  }
  function scheduleFit() {
    if(fitPending)return;
    fitPending=true;
    const fit=()=>{fitPending=false;fitCellFormulas();};
    if(globalThis.requestAnimationFrame)globalThis.requestAnimationFrame(fit);else fit();
  }
  function renderPreview() {
    const target=hovered||focused,node=target&&model?.nodes.get(target.id),formula=$('cad-cell-preview-formula');
    $('cad-cell-preview-label').textContent='';$('cad-cell-preview-status').textContent='';
    if(!node){formula.textContent=t('Hover over a cell or focus it to view its interval.');return;}
    if(target.placeholder){formula.textContent=t('No recorded cell at this level');return;}
    const variable=result.cad.variables[node.depth-1],coordinate=result.mapping?.[variable]?.name||variable;
    $('cad-cell-preview-label').textContent=t('Depth {depth}: {coordinate}',{depth:node.depth,coordinate});
    $('cad-cell-preview-status').textContent=t(state(node.cell.truth))+(node.cell.earlyTermination?` · ${t('Early termination')}`:'');
    const bounds=intervalLatex(node.cell,roots,result.mapping||{});
    if(bounds)globalThis.SemiZeroMath.render(formula,`${result.mapping?.[variable]?.latex||globalThis.SemiZeroMath.identifier(variable)}\\in ${bounds}`);
    else formula.textContent=t('Exact bounds not recorded');
  }
  const termLatex=(term,mapping)=>globalThis.SemiZeroMath.termLatex(term,mapping);
  function detail() {
    const container=$('cad-cell-detail');container.replaceChildren();
    const node=model.nodes.get(selected);if(!node?.cell)return;
    const heading=document.createElement('h4');heading.textContent=t('Cell {cell}',{cell:node.id});container.append(heading);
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
    if(tableStamp?.model===model&&tableStamp.selected===selected&&tableStamp.language===language&&tableStamp.levelRows===levelRows)return;
    const table=$('cad-cell-table'),levels=result.cad.variables,layout=layoutTable(model.root,levels.length);
    $('cad-table-status').textContent='';
    formulaCells=[];
    table.replaceChildren();table.className=`cad-cell-table${levelRows?' cad-level-rows':''}`;
    table.setAttribute('aria-rowcount',String(levelRows?levels.length:layout.columns+1));table.setAttribute('aria-colcount',String(levelRows?layout.columns+1:levels.length));
    $('cad-table-transpose').setAttribute('aria-pressed',String(levelRows));
    const head=document.createElement('thead'),heading=document.createElement('tr'),body=document.createElement('tbody');
    heading.setAttribute('aria-rowindex','1');head.append(heading);
    const rows=Array.from({length:levelRows?levels.length:layout.columns},(_,index)=>{
      const row=document.createElement('tr');row.className='cad-cell-data-row';row.setAttribute('role','row');row.setAttribute('aria-rowindex',String(index+(levelRows?1:2)));body.append(row);return row;
    });
    const ancestry=new Set();let ancestor=model.nodes.get(selected);
    while(ancestor){ancestry.add(ancestor.id);ancestor=ancestor.parent;}
    layout.rows.forEach((entries,index)=>{
      const header=document.createElement('th');header.className='cad-cell-colhead';header.setAttribute('scope',levelRows?'row':'col');header.setAttribute('role',levelRows?'rowheader':'columnheader');header.setAttribute('aria-colindex',String(levelRows?1:index+1));
      const prefix=document.createElement('div');prefix.className='inline-math';
      const names=levels.slice(0,index+1).map(key=>result.mapping?.[key]?.name||key);
      const latex=levels.slice(0,index+1).map(key=>result.mapping?.[key]?.latex||globalThis.SemiZeroMath.identifier(key));
      globalThis.SemiZeroMath.render(prefix,`(${latex.join(',\\allowbreak ')})`,{fallback:`(${names.join(', ')})`});
      const count=document.createElement('span');count.className='cad-cell-rowcount';count.textContent=t('Recorded cells: {count}',{count:entries.filter(entry=>!entry.placeholder).length});
      header.append(prefix,count);
      let rowCells;
      if(levelRows) {
        const container=document.createElement('td');container.className='cad-cell-rowcontainer';container.setAttribute('role','presentation');
        rowCells=document.createElement('div');rowCells.className='cad-cell-rowbody';rowCells.setAttribute('role','presentation');
        container.append(rowCells);rows[index].append(header,container);
      } else heading.append(header);
      for(const entry of entries) {
        const node=entry.node,cell=document.createElement(levelRows?'div':'td'),button=document.createElement('button');
        cell.className=entry.placeholder?'cad-table-gap':'cad-table-cell';cell.setAttribute('role','cell');
        cell.setAttribute('aria-colindex',String(levelRows?entry.start+2:index+1));
        if(levelRows){cell.setAttribute('aria-colspan',String(entry.span));cell.style.flex=`0 0 ${100*entry.span/layout.columns}%`;}
        else{cell.setAttribute('rowspan',String(entry.span));cell.setAttribute('aria-rowspan',String(entry.span));}
        button.type='button';button.dataset.cellId=node.id;button.setAttribute('data-cell-id',node.id);
        button.dataset.cellPlaceholder=String(entry.placeholder);button.setAttribute('data-cell-placeholder',String(entry.placeholder));
        button.setAttribute('aria-describedby','cad-cell-preview-formula');
        const truth=t(state(node.cell.truth));
        const excluded=node.cell.truth===false;
        button.className=`cad-cell-button${entry.placeholder?'':excluded?' cad-excluded':' cad-kept'}${selected===node.id?' selected':ancestry.has(node.id)?' ancestor':''}${node.cell.earlyTermination?' early-termination':''}`;
        button.setAttribute('aria-pressed',String(selected===node.id));
        if(entry.placeholder) {
          button.setAttribute('aria-label',`${t('Cell {cell}',{cell:node.id})} · ${t(node.cell.earlyTermination?'Early termination':'Not lifted')} · ${t('No recorded cell at this level')}`);
        } else {
          button.setAttribute('aria-label',`${t('Cell {cell}: {truth}',{cell:node.id,truth})} · ${t(excluded?'Excluded':'Not excluded')}${node.cell.earlyTermination?` · ${t('Early termination')}`:''}`);
          const formula=document.createElement('span');formula.className='cad-cell-formula';formula.hidden=true;formula.setAttribute('aria-hidden','true');
          button.append(formula);formulaCells.push({button,formula,node});
        }
        cell.append(button);(levelRows?rowCells:rows[entry.start]).append(cell);
      }
    });
    if(levelRows)table.append(body);else table.append(head,body);
    tableStamp={model,selected,language,levelRows};
    scheduleFit();
  }
  function render() {
    if(!$('cad-map').open||!result?.cad?.cells?.length)return;
    try {
      if(!model)model=buildTree(result.cad.cells);
      renderTable();renderPreview();detail();
    } catch {
      tableStamp=null;formulaCells=[];hovered=focused=null;renderPreview();
      $('cad-cell-table').replaceChildren();$('cad-cell-detail').replaceChildren();
      $('cad-table-status').textContent=t('The recorded cell table could not be displayed.');
    }
  }
  function mount({t:translate}) {
    t=translate;
    $('cad-table-transpose').addEventListener('click',()=>{levelRows=!levelRows;hovered=focused=null;render();});
    if(globalThis.ResizeObserver)new globalThis.ResizeObserver(scheduleFit).observe($('cad-cell-table'));
    globalThis.addEventListener?.('resize',scheduleFit);
    document.fonts?.ready.then(scheduleFit);
    document.fonts?.addEventListener('loadingdone',scheduleFit);
    const previewTarget=event=>{
      const button=event.target.closest('[data-cell-id]');
      return button&&model?.nodes.has(button.dataset.cellId)?{id:button.dataset.cellId,placeholder:button.dataset.cellPlaceholder==='true'}:null;
    };
    $('cad-cell-table').addEventListener('mouseover',event=>{hovered=previewTarget(event);renderPreview();});
    $('cad-cell-table').addEventListener('mouseleave',()=>{hovered=null;renderPreview();});
    $('cad-cell-table').addEventListener('focusin',event=>{focused=previewTarget(event);hovered=null;renderPreview();});
    $('cad-cell-table').addEventListener('focusout',()=>{focused=null;renderPreview();});
    $('cad-cell-table').addEventListener('click',event=>{
      const node=event.target.closest('[data-cell-id]');if(!node||!model?.nodes.has(node.dataset.cellId))return;
      selected=node.dataset.cellId;render();
      $('cad-cell-table').querySelector(`[data-cell-id="${selected}"]`)?.focus();
    });
  }
  return {buildTree,layoutTable,rootLatex,intervalLatex,setResult,render,mount};
})();
