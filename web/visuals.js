/* Approximate views of validated CAD formulas. No editor text is executed. */
globalThis.SemiZeroVisuals = (() => {
  'use strict';
  const EPS=1e-9, MAX_DEGREE=64;
  const finite=n=>{if(!Number.isFinite(n)) throw Error('numeric');return n;};
  const trim=p=>{while(p.length>1 && p.at(-1)===0)p.pop();return p;};
  function add(a,b,sign=1) {return trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>finite((a[i]||0)+sign*(b[i]||0))));}
  function multiply(a,b) {
    if(a.length+b.length-2>MAX_DEGREE)throw Error('degree');
    const p=Array(a.length+b.length-1).fill(0);
    for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)p[i+j]=finite(p[i+j]+a[i]*b[j]);
    return trim(p);
  }
  function polynomial(term,axis,values,budget) {
    if(--budget.left<0)throw Error('budget');
    if(!Array.isArray(term)) {
      if(term===axis)return [0,1];
      if(Object.hasOwn(values,term))return [finite(values[term])];
      if(!/^-?\d+$/.test(term))throw Error('symbol');
      return [finite(Number(term))];
    }
    const [op,...args]=term;
    if(op==='expt') {
      const n=Number(args[1]);if(!Number.isInteger(n)||n<0||n>MAX_DEGREE)throw Error('power');
      const base=polynomial(args[0],axis,values,budget);let p=[1];
      for(let i=0;i<n;i++)p=multiply(p,base);return p;
    }
    const children=args.map(a=>polynomial(a,axis,values,budget));
    if(op==='plus')return children.reduce((a,b)=>add(a,b),[0]);
    if(op==='times')return children.reduce(multiply,[1]);
    if(op==='minus' && children.length===1)return children[0].map(n=>-n);
    if(op==='difference' && children.length===2)return add(children[0],children[1],-1);
    if(op==='quotient' && children.length===2 && children[1].length===1 && children[1][0]!==0)return children[0].map(n=>finite(n/children[1][0]));
    throw Error('operation');
  }
  function at(p,x) {return p.reduceRight((v,c)=>finite(v*x+c),0);}
  function near(p,x) {
    const scale=p.reduceRight((v,c)=>finite(v*Math.abs(x)+Math.abs(c)),0);
    return Math.abs(at(p,x))<=EPS*Math.max(1,scale);
  }
  function unique(points) {return points.sort((a,b)=>a-b).filter((x,i,a)=>!i||Math.abs(x-a[i-1])>1e-7*Math.max(1,Math.abs(x)));}
  function roots(p,lo,hi,budget) {
    if(--budget.left<0)throw Error('budget');
    const scale=Math.max(...p.map(Math.abs));
    if(!scale || p.length===1)return [];
    p=p.map(c=>c/scale);
    if(p.length===2) {const x=-p[0]/p[1];return x>=lo&&x<=hi?[x]:[];}
    const critical=roots(p.slice(1).map((c,i)=>c*(i+1)),lo,hi,budget);
    const cuts=unique([lo,...critical,hi]),found=cuts.filter(x=>near(p,x));
    for(let i=1;i<cuts.length;i++) {
      let a=cuts[i-1],b=cuts[i],fa=at(p,a),fb=at(p,b);
      if(fa===0||fb===0||Math.sign(fa)===Math.sign(fb))continue;
      for(let j=0;j<48;j++) {
        if(--budget.left<0)throw Error('budget');
        const m=(a+b)/2,fm=at(p,m);
        if(fm===0){a=b=m;break;}
        if(Math.sign(fa)===Math.sign(fm)){a=m;fa=fm;}else b=m;
      }
      found.push((a+b)/2);
    }
    return unique(found);
  }
  function scan(geometry,axis,values,lo,hi,budget={left:100000}) {
    const atoms=[];
    function compile(node) {
      if(--budget.left<0)throw Error('budget');
      if(node==='true'||node==='false')return ()=>node==='true';
      if(!Array.isArray(node))throw Error('formula');
      const [op,...args]=node;
      if(['equal','neq','lessp','leq','greaterp','geq'].includes(op)) {
        if(atoms.length>=128)throw Error('atoms');
        const p=add(polynomial(args[0],axis,values,budget),polynomial(args[1],axis,values,budget),-1);
        atoms.push(p);
        return (x,boundary)=>{
          let v=at(p,x);if(boundary&&near(p,x))v=0;
          return {equal:v===0,neq:v!==0,lessp:v<0,leq:v<=0,greaterp:v>0,geq:v>=0}[op];
        };
      }
      const children=args.map(compile);
      if(op==='and')return (x,b)=>children.every(f=>f(x,b));
      if(op==='or')return (x,b)=>children.some(f=>f(x,b));
      if(op==='not'&&children.length===1)return (x,b)=>!children[0](x,b);
      if(op==='impl'&&children.length===2)return (x,b)=>!children[0](x,b)||children[1](x,b);
      if(op==='equiv'&&children.length===2)return (x,b)=>children[0](x,b)===children[1](x,b);
      throw Error('formula');
    }
    const test=compile(geometry.formula),cuts=unique([lo,...atoms.flatMap(p=>roots(p,lo,hi,budget)),hi]);
    const accepted=cuts.slice(1).map((b,i)=>test((cuts[i]+b)/2,false));
    return {intervals:cuts.slice(1).flatMap((b,i)=>accepted[i]?[[cuts[i],b]]:[]),points:cuts.map((x,i)=>{
      const included=test(x,true);
      return {x,included,boundary:(i>0&&accepted[i-1]!==included)||(i<accepted.length&&accepted[i]!==included)};
    })};
  }
  function inspectFormula(geometry,axis,values,x,names={},budget={left:100000}) {
    const rows=[];let nodes=0;
    const negate=a=>a===null?null:!a;
    const conjunction=a=>a.includes(false)?false:a.includes(null)?null:true;
    const disjunction=a=>a.includes(true)?true:a.includes(null)?null:false;
    function source(term) {
      if(--budget.left<0)throw Error('budget');
      if(!Array.isArray(term))return names[term]||String(term);
      const [op,...args]=term,children=args.map(source);
      if(op==='minus')return `(-${children[0]})`;
      const operator={plus:' + ',difference:' - ',times:' * ',quotient:' / ',expt:' ^ '}[op];
      if(!operator)throw Error('operation');
      return `(${children.join(operator)})`;
    }
    function visit(node) {
      if(--budget.left<0||++nodes>1024)throw Error('budget');
      if(node==='true'||node==='false')return {kind:'constant',truth:node==='true',children:[]};
      if(!Array.isArray(node))throw Error('formula');
      const [op,...args]=node,relation={equal:'=',neq:'!=',lessp:'<',leq:'<=',greaterp:'>',geq:'>='}[op];
      if(relation) {
        if(rows.length>=128||args.length!==2)throw Error('atoms');
        const p=add(polynomial(args[0],axis,values,budget),polynomial(args[1],axis,values,budget),-1);
        const value=at(p,x),sign=near(p,x)?null:Math.sign(value);
        const truth=sign===null?null:{equal:false,neq:true,lessp:sign<0,leq:sign<0,greaterp:sign>0,geq:sign>0}[op];
        const index=rows.length+1;rows.push({index,formula:node,source:`${source(args[0])} ${relation} ${source(args[1])}`,sign,truth,value});
        return {kind:'comparison',index,truth,children:[]};
      }
      const children=args.map(visit),truths=children.map(child=>child.truth);let truth;
      if(op==='and')truth=conjunction(truths);
      else if(op==='or')truth=disjunction(truths);
      else if(op==='not'&&children.length===1)truth=negate(truths[0]);
      else if(op==='impl'&&children.length===2)truth=disjunction([negate(truths[0]),truths[1]]);
      else if(op==='equiv'&&children.length===2)truth=truths.includes(null)?null:truths[0]===truths[1];
      else throw Error('formula');
      return {kind:op,truth,children};
    }
    const tree=visit(geometry.formula);return {rows,tree,truth:tree.truth};
  }
  let result=null,t=key=>key,generation=0,currentView=null;
  const $=id=>document.getElementById(id);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=(x,y,value)=>`<text x="${x}" y="${y}">${typeof value==='number'?globalThis.SemiZeroMath.svgNumber(value):escape(value)}</text>`;
  const line=(x1,y1,x2,y2,cls)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
  const dot=(x,y,on)=>`<circle cx="${x}" cy="${y}" r="3" class="${on?'plot-included':'plot-excluded'}"/>`;
  function axes(lo,hi,xname,yname,ylo=lo,yhi=hi) {
    let out='';
    for(let i=0;i<=6;i++) {
      const v=lo+(hi-lo)*i/6,x=48+464*i/6,y=294-264*i/6;
      out+=line(x,30,x,294,'plot-grid')+label(x,315,Number(v.toPrecision(4)));
      if(yname)out+=line(48,y,512,y,'plot-grid')+label(25,y+4,Number((ylo+(yhi-ylo)*i/6).toPrecision(4)));
    }
    return out+label(505,335,xname)+(yname?label(25,17,yname):'');
  }
  function sliceControls() {
    const names=result.freeVariables,x=Number($('plot-x').value),y=names.length>1?Number($('plot-y').value):-1;
    const container=$('plot-slices'),old=new Map(Array.from(container.querySelectorAll('input')).map(n=>[n.dataset.index,n.value]));
    container.replaceChildren();
    names.forEach((name,i)=>{
      if(i===x||i===y)return;
      const label=document.createElement('label'),input=document.createElement('input'),caption=document.createElement('span');
      caption.textContent=`${t('Slice coordinate')}: ${name}`;
      input.type='number';input.step='any';input.value=old.get(String(i))||'0';input.dataset.index=String(i);
      input.addEventListener('input',render);label.append(caption,input);container.append(label);
    });
  }
  function show(next) {
    generation++;currentView=null;result=next?.computed?next:null;
    $('cad-map').hidden=!result?.cad?.cells?.length;
    globalThis.SemiZeroCellTree.setResult(result);
    $('plot-inspect-rows').replaceChildren();$('plot-inspect-tree').replaceChildren();
    $('visualization').hidden=!result;
    if(!result)return;
    const names=result.freeVariables;
    for(const id of ['plot-x','plot-y']) {
      const select=$(id);select.replaceChildren();
      names.forEach((name,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=name;select.append(option);});
      select.value=id==='plot-y'&&names.length>1?'1':'0';
    }
    for(const id of ['plot-min','plot-y-min'])$(id).value='-3';
    for(const id of ['plot-max','plot-y-max'])$(id).value='3';
    $('plot-probe-slider').value='500';$('plot-inspect-slider').value='500';
    $('plot-slices').replaceChildren();sliceControls();render();
  }
  async function render() {
    const current=++generation;currentView=null;if(!result)return;
    $('plot-cursor').textContent='';$('plot-probe-overlay').innerHTML='';$('plot-probe').hidden=true;$('plot-inspection').hidden=true;
    renderCadMap();
    const names=result.freeVariables,n=names.length;
    $('plot-controls').hidden=!n;$('plot-navigation').hidden=!n;
    for(const id of ['plot-y-control','plot-y-min-control','plot-y-max-control','plot-down','plot-up'])$(id).hidden=n<2;
    if(!n) {
      $('plot-drawing').innerHTML=`<circle cx="280" cy="155" r="68" class="${result.truth?'plot-true':'plot-false'}"/>`+label(280,166,t(result.truth?'True':'False'));
      $('plot-status').textContent=t('Computed truth value');return;
    }
    $('plot-drawing').innerHTML='';
    try {
      if(!result.geometry)throw Error('missing');
      let bounds;
      try {bounds=readBounds(n);} catch {
        $('plot-status').textContent=t('Enter finite view bounds with minimum less than maximum.');return;
      }
      const {lo,hi,ylo,yhi}=bounds;
      const xi=Number($('plot-x').value),yi=n>1?Number($('plot-y').value):-1;
      const values={};
      for(const input of $('plot-slices').querySelectorAll('input')) {
        if(!input.value || !Number.isFinite(Number(input.value)))throw Error('slice');
        values[result.geometry.coordinates[Number(input.dataset.index)]]=Number(input.value);
      }
      const X=x=>48+464*(x-lo)/(hi-lo),Y=y=>294-264*(y-ylo)/(yhi-ylo);
      let svg=axes(lo,hi,names[xi],n>1?names[yi]:null,ylo,yhi),body='';
      const rows=n>1?180:1,budget={left:5000000};
      $('plot-status').textContent=t('Drawing the computed set...');
      // Sweep both directions so axis-parallel equality curves are visible.
      for(let row=0;row<(n>1?rows*2:1);row++) {
        const transpose=row>=rows,offset=row%rows;
        const fixed=(transpose?lo:ylo)+((transpose?hi:yhi)-(transpose?lo:ylo))*(offset+.5)/rows,py=n>1?Y(fixed):162;
        if(n>1)values[result.geometry.coordinates[transpose?xi:yi]]=fixed;
        const data=scan(result.geometry,result.geometry.coordinates[transpose?yi:xi],values,transpose?ylo:lo,transpose?yhi:hi,budget);
        if(!transpose)for(const [a,b] of data.intervals)body+=`<rect x="${X(a)}" y="${py-(n>1?264/rows/2:4)}" width="${Math.max(0,X(b)-X(a))}" height="${n>1?264/rows+.1:8}" class="plot-region"/>`;
        for(const point of data.points) {
          // Viewport edges are clipping boundaries, not mathematical endpoints.
          if(point.x===(transpose?ylo:lo)||point.x===(transpose?yhi:hi)||!point.boundary)continue;
          if(n===1)body+=dot(X(point.x),py,point.included);
          else {
            const px=transpose?X(fixed):X(point.x),qy=transpose?Y(point.x):py;
            body+=`<rect x="${px-(transpose?464/rows/2:.8)}" y="${qy-(transpose?.8:264/rows/2)}" width="${transpose?464/rows+.1:1.6}" height="${transpose?1.6:264/rows+.1}" class="${point.included?'plot-boundary':'plot-hole'}"/>`;
          }
        }
        if(row%12===11) {await new Promise(resolve=>setTimeout(resolve,0));if(current!==generation)return;}
      }
      if(n===1)svg+=line(48,162,512,162,'plot-axis');
      if(current!==generation)return;
      $('plot-drawing').innerHTML=svg+body;
      currentView={...bounds,xi,yi,values:{...values},X,Y};
      $('plot-probe').hidden=n<2;$('plot-inspection').hidden=false;drawProbe();
      $('plot-status').textContent=t(n>2?'Numerical slice; other coordinates are fixed. This is not a projection.':'Numerical view; unmarked areas are not certified empty.');
    } catch {
      if(current!==generation)return;
      $('plot-drawing').innerHTML='';$('plot-status').textContent=t('Numerical view unavailable at these settings. The exact result remains valid.');
    }
  }
  function readBounds(n) {
    const read=id=>{const raw=$(id).value;if(!raw || !Number.isFinite(Number(raw)))throw Error('bounds');return Number(raw);};
    const lo=read('plot-min'),hi=read('plot-max'),ylo=n>1?read('plot-y-min'):lo,yhi=n>1?read('plot-y-max'):hi;
    if(!(hi>lo)||!(yhi>ylo)||!Number.isFinite(hi-lo)||!Number.isFinite(yhi-ylo))throw Error('bounds');
    return {lo,hi,ylo,yhi};
  }
  function moveBounds(bounds,scale,dx=0,dy=0) {
    const transform=(lo,hi,shift)=>{const mid=lo+(hi-lo)/2+(hi-lo)*shift,half=(hi-lo)*scale/2;return [mid-half,mid+half];};
    const [lo,hi]=transform(bounds.lo,bounds.hi,dx),[ylo,yhi]=transform(bounds.ylo,bounds.yhi,dy);
    if(![lo,hi,ylo,yhi].every(Number.isFinite)||!(hi>lo)||!(yhi>ylo))throw Error('bounds');
    return {lo,hi,ylo,yhi};
  }
  function navigate(scale,dx=0,dy=0,reset=false) {
    if(!result?.freeVariables.length)return;
    try {
      const b=reset?{lo:-3,hi:3,ylo:-3,yhi:3}:moveBounds(readBounds(result.freeVariables.length),scale,dx,dy);
      for(const [id,value] of [['plot-min',b.lo],['plot-max',b.hi],['plot-y-min',b.ylo],['plot-y-max',b.yhi]])$(id).value=String(value);
      render();
    } catch {$('plot-status').textContent=t('Enter finite view bounds with minimum less than maximum.');}
  }
  function drawProbe() {
    if(!currentView||!result)return;
    $('plot-probe-overlay').innerHTML='';
    if(result.freeVariables.length<2){drawInspection();return;}
    const v=currentView,{lo,hi,ylo,yhi,xi,yi,X,Y}=v;
    const value=ylo+(yhi-ylo)*Number($('plot-probe-slider').value)/1000;
    globalThis.SemiZeroMath.render($('plot-probe-value'),`${globalThis.SemiZeroMath.identifier(result.freeVariables[yi])}\\approx ${globalThis.SemiZeroMath.numberLatex(Number(value.toPrecision(6)))}`,{fallback:`${result.freeVariables[yi]} ≈ ${Number(value.toPrecision(6))}`});
    try {
      const values={...v.values,[result.geometry.coordinates[yi]]:value};
      const data=scan(result.geometry,result.geometry.coordinates[xi],values,lo,hi);
      $('plot-probe-overlay').innerHTML=line(48,Y(value),512,Y(value),'plot-probe-line');
      let svg=line(48,28,512,28,'plot-axis');
      for(const [a,b] of data.intervals)svg+=`<rect x="${X(a)}" y="24" width="${X(b)-X(a)}" height="8" class="plot-region"/>`;
      for(const p of data.points)if(p.x!==lo&&p.x!==hi&&p.boundary)svg+=dot(X(p.x),28,p.included);
      for(let i=0;i<=6;i++)svg+=label(48+464*i/6,55,Number((lo+(hi-lo)*i/6).toPrecision(4)));
      $('plot-cross-drawing').innerHTML=svg;
    } catch {$('plot-cross-drawing').innerHTML=label(280,35,t('Numerical cross-section unavailable.'));}
    drawInspection();
  }
  function drawInspection() {
    if(!currentView||!result||!$('plot-inspection').open)return;
    const v=currentView,x=v.lo+(v.hi-v.lo)*Number($('plot-inspect-slider').value)/1000;
    const values={...v.values};
    if(v.yi>=0)values[result.geometry.coordinates[v.yi]]=v.ylo+(v.yhi-v.ylo)*Number($('plot-probe-slider').value)/1000;
    const name=result.freeVariables[v.xi],names=Object.fromEntries(result.geometry.coordinates.map((key,i)=>[key,result.freeVariables[i]]));
    globalThis.SemiZeroMath.render($('plot-inspect-value'),`${globalThis.SemiZeroMath.identifier(name)}\\approx ${globalThis.SemiZeroMath.numberLatex(Number(x.toPrecision(6)))}`,{fallback:`${name} ≈ ${Number(x.toPrecision(6))}`});
    const point={...values,[result.geometry.coordinates[v.xi]]:x};
    globalThis.SemiZeroMath.render($('plot-inspect-point'),result.geometry.coordinates.map(key=>`${globalThis.SemiZeroMath.identifier(names[key])}\\approx ${globalThis.SemiZeroMath.numberLatex(Number(point[key].toPrecision(6)))}`).join('\\quad '),{fallback:result.geometry.coordinates.map(key=>`${names[key]} ≈ ${Number(point[key].toPrecision(6))}`).join(' · ')});
    $('plot-probe-overlay').innerHTML+=line(v.X(x),30,v.X(x),294,'plot-inspect-line');
    const body=$('plot-inspect-rows'),tree=$('plot-inspect-tree');body.replaceChildren();tree.replaceChildren();
    const state=truth=>truth===null?'Undetermined':truth?'True':'False';
    const style=truth=>truth===null?'inspection-unknown':truth?'inspection-true':'inspection-false';
    try {
      const data=inspectFormula(result.geometry,result.geometry.coordinates[v.xi],values,x,names);
      for(const row of data.rows) {
        const tr=document.createElement('tr');
        const comparison=document.createElement('td'),index=document.createElement('span'),formula=document.createElement('span');
        comparison.className='inspection-source';index.className='comparison-number';index.textContent=`${row.index}. `;formula.className='inline-math';
        globalThis.SemiZeroMath.render(formula,globalThis.SemiZeroMath.comparisonLatex(row.formula,names),{fallback:row.source});
        comparison.append(index,formula);tr.append(comparison);
        for(const [text,cls] of [[row.sign===null?t('Near zero'):row.sign<0?'−':'+',row.sign===null?'inspection-unknown':row.sign<0?'inspection-negative':'inspection-positive'],[t(state(row.truth)),style(row.truth)]]) {
          const td=document.createElement('td');td.textContent=text;td.className=cls;tr.append(td);
        }
        body.append(tr);
      }
      function branch(node) {
        const item=document.createElement('li'),heading=document.createElement('span');heading.className=style(node.truth);
        const label=node.kind==='comparison'?t('Comparison {number}',{number:node.index}):node.kind==='constant'?t('Constant'):({and:'AND',or:'OR',not:'NOT',impl:'⇒',equiv:'⇔'}[node.kind]);
        if(node.children.length) {
          const operator=document.createElement('span'),value=document.createElement('span');operator.className='inline-math';
          globalThis.SemiZeroMath.render(operator,{and:'\\land',or:'\\lor',not:'\\neg',impl:'\\Rightarrow',equiv:'\\Leftrightarrow'}[node.kind],{fallback:label});
          value.textContent=` · ${t(state(node.truth))}`;heading.append(operator,value);
        } else heading.textContent=`${label} · ${t(state(node.truth))}`;
        item.append(heading);
        if(node.children.length){const list=document.createElement('ul');node.children.forEach(child=>list.append(branch(child)));item.append(list);}
        return item;
      }
      const list=document.createElement('ul');list.append(branch(data.tree));tree.append(list);
      $('plot-inspect-status').textContent=t('Numerical formula value: {truth}',{truth:t(state(data.truth))});
    } catch {$('plot-inspect-status').textContent=t('Numerical inspection unavailable at this point.');}
  }
  function plotCoordinate(px,py,bounds) {
    if(px<48||px>512||py<30||py>294)return null;
    return {x:bounds.lo+(bounds.hi-bounds.lo)*(px-48)/464,y:bounds.ylo+(bounds.yhi-bounds.ylo)*(294-py)/264};
  }
  function pointer(event,select=false) {
    if(!currentView)return;
    const svg=$('solution-plot'),matrix=svg.getScreenCTM();if(!matrix)return;
    const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(matrix.inverse()),coordinates=plotCoordinate(local.x,local.y,currentView);
    if(!coordinates){$('plot-cursor').textContent='';return;}
    const {xi,yi,ylo,yhi}=currentView;
    const cursorLatex=`${globalThis.SemiZeroMath.identifier(result.freeVariables[xi])}\\approx ${globalThis.SemiZeroMath.numberLatex(Number(coordinates.x.toPrecision(6)))}`+(yi<0?'':`\\quad ${globalThis.SemiZeroMath.identifier(result.freeVariables[yi])}\\approx ${globalThis.SemiZeroMath.numberLatex(Number(coordinates.y.toPrecision(6)))}`);
    globalThis.SemiZeroMath.render($('plot-cursor'),cursorLatex,{fallback:`${result.freeVariables[xi]} ≈ ${Number(coordinates.x.toPrecision(6))}`+(yi<0?'':` · ${result.freeVariables[yi]} ≈ ${Number(coordinates.y.toPrecision(6))}`)});
    if(select){
      $('plot-inspect-slider').value=String(Math.round(1000*(coordinates.x-currentView.lo)/(currentView.hi-currentView.lo)));
      if(yi>=0)$('plot-probe-slider').value=String(Math.round(1000*(coordinates.y-ylo)/(yhi-ylo)));
      drawProbe();
    }
  }
  function renderCadMap() {
    globalThis.SemiZeroCellTree.render();
  }
  function mount({t:translate}) {
    t=translate;globalThis.SemiZeroCellTree.mount({t:translate});
    for(const id of ['plot-min','plot-max','plot-y-min','plot-y-max'])$(id).addEventListener('input',render);
    for(const id of ['plot-x','plot-y'])$(id).addEventListener('change',()=>{
      if(!result)return;
      if(result.freeVariables.length>1 && $('plot-x').value===$('plot-y').value) {
        $(id==='plot-x'?'plot-y':'plot-x').value=String((Number($(id).value)+1)%result.freeVariables.length);
      }
      sliceControls();render();
    });
    for(const [id,scale,dx,dy] of [['plot-zoom-in',.5,0,0],['plot-zoom-out',2,0,0],['plot-left',1,-.25,0],['plot-right',1,.25,0],['plot-down',1,0,-.25],['plot-up',1,0,.25]])$(id).addEventListener('click',()=>navigate(scale,dx,dy));
    $('plot-reset').addEventListener('click',()=>navigate(1,0,0,true));
    $('plot-probe-slider').addEventListener('input',drawProbe);
    $('plot-inspect-slider').addEventListener('input',drawProbe);
    $('plot-inspection').addEventListener('toggle',drawProbe);
    $('solution-plot').addEventListener('pointermove',event=>pointer(event));
    $('solution-plot').addEventListener('pointerleave',()=>{$('plot-cursor').textContent='';});
    $('solution-plot').addEventListener('click',event=>pointer(event,true));
    $('cad-map').addEventListener('toggle',renderCadMap);
  }
  return {mount,show,render,scan,roots,moveBounds,plotCoordinate,inspectFormula};
})();
