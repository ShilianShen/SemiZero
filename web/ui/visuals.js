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
  const viewAnalyses=new WeakMap();
  function refineSamples(data) {
    const budget={left:200000},sampleCache=new Map(),samples=[];
    function constant(term) {const p=polynomial(term,'',{},budget);if(p.length!==1)throw Error('constant');return p[0];}
    // Certificates belong to an immutable solver result and can be reused across views.
    for(const cell of data.cad?.cells||[]) if(cell.truth===true) {
      if(budget.left<=0)break;
      const values={};let complete=true;
      for(const [name,defining,lower,upper] of cell.samples||[]) {
        try {
          const key=JSON.stringify([name,defining,lower,upper,values]);
          let value=sampleCache.get(key);
          if(value===undefined) {
            const lo=constant(lower),hi=constant(upper);
            if(lo===hi)value=lo;
            else {
              const isolated=roots(polynomial(defining,name,values,budget),lo,hi,budget);
              if(isolated.length!==1){complete=false;break;}
              value=isolated[0];
            }
            sampleCache.set(key,value);
          }
          values[name]=value;
        } catch {complete=false;break;}
      }
      if(complete&&Object.keys(values).length)samples.push(values);
    }
    return samples;
  }
  function automaticBounds(data,{xi,yi},fixed={}) {
    let analysis=viewAnalyses.get(data);
    if(!analysis) {analysis={samples:refineSamples(data),fits:new Map()};viewAnalyses.set(data,analysis);}
    const fixedEntries=Object.entries(fixed).sort(([a],[b])=>a.localeCompare(b));
    const key=JSON.stringify([xi,yi,fixedEntries]);
    if(analysis.fits.has(key)) {
      const bounds=analysis.fits.get(key);analysis.fits.delete(key);analysis.fits.set(key,bounds);return {...bounds};
    }
    const coordinates=data.geometry?.coordinates||[],indices=yi<0?[xi]:[xi,yi],points=indices.map(()=>[]),anchors=indices.map(()=>[0]);
    const budget={left:200000},atoms=[];
    // Sample points guide a finite viewport; isolating brackets are not cell bounds.
    for(const values of analysis.samples) {
      const sameSlice=fixedEntries.every(([name,value])=>!Object.hasOwn(values,name)||Math.abs(values[name]-value)<=Math.max(1e-8,Math.abs(value)*1e-12));
      if(sameSlice)indices.forEach((index,axis)=>{if(Object.hasOwn(values,coordinates[index]))points[axis].push(values[coordinates[index]]);});
    }
    function visit(node) {
      if(!Array.isArray(node))return;
      if(['equal','neq','lessp','leq','greaterp','geq'].includes(node[0]))atoms.push(node);
      else node.slice(1).forEach(visit);
    }
    visit(data.geometry?.formula);
    function windowFor(axis,values,critical=false) {
      let limit=1;
      for(const atom of atoms) {
        const p=add(polynomial(atom[1],axis,values,budget),polynomial(atom[2],axis,values,budget),-1);
        if(p.length<2)continue;
        const bound=finite(1+Math.max(...p.slice(0,-1).map(c=>Math.abs(c/p.at(-1)))));
        limit=Math.max(limit,bound);
        if(critical) {
          const derivative=p.slice(1).map((c,i)=>finite(c*(i+1)));
          // Critical points seed off-origin components even when an axis misses them.
          anchors[indices.findIndex(index=>coordinates[index]===axis)].push(...roots(p,-bound,bound,budget),...roots(derivative,-bound,bound,budget));
        }
      }
      return limit;
    }
    const probes=values=>{
      const sorted=[...new Set(values.filter(Number.isFinite))].sort((a,b)=>a-b);
      return sorted.length<=7?sorted:Array.from({length:7},(_,i)=>sorted[Math.round(i*(sorted.length-1)/6)]);
    };
    try {
      for(let axis=0;axis<indices.length;axis++) {
        const values={...fixed};if(yi>=0)values[coordinates[indices[1-axis]]]=0;
        windowFor(coordinates[indices[axis]],values,true);
      }
      for(let round=0;round<(yi<0?1:2);round++) for(let axis=0;axis<indices.length;axis++) {
        const others=yi<0?[0]:probes([...anchors[1-axis],...points[1-axis]]);
        for(const value of others) {
          const values={...fixed};if(yi>=0)values[coordinates[indices[1-axis]]]=value;
          const name=coordinates[indices[axis]],limit=windowFor(name,values);
          const section=scan(data.geometry,name,values,-limit,limit,budget);
          points[axis].push(...section.points.filter(point=>point.boundary).map(point=>point.x));
        }
      }
    } catch { /* Retain sample hints or the neutral window when numerical fitting reaches a limit. */ }
    function padded(values) {
      values=values.filter(Number.isFinite);if(!values.length)return [-3,3];
      const lo=Math.min(...values),hi=Math.max(...values),span=hi-lo;
      const margin=span?Math.max(span*.15,Math.max(Math.abs(lo),Math.abs(hi))*Number.EPSILON*16):Math.max(1,Math.abs(lo)*1e-6);
      const bounds=[lo-margin,hi+margin];
      if(!bounds.every(Number.isFinite)||!(bounds[1]>bounds[0]))return [-3,3];
      const rounded=bounds.map(value=>Number(value.toPrecision(8)));
      return rounded[1]>rounded[0]?rounded:bounds;
    }
    const [lo,hi]=padded(points[0]),[ylo,yhi]=yi<0?[lo,hi]:padded(points[1]);
    const bounds={lo,hi,ylo,yhi};
    if(analysis.fits.size>=16)analysis.fits.delete(analysis.fits.keys().next().value);
    analysis.fits.set(key,bounds);return {...bounds};
  }
  let result=null,t=key=>key,generation=0,sliceValues=new Map(),lastDrawing=null;
  const $=id=>document.getElementById(id);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=(x,y,value)=>`<text x="${x}" y="${y}">${typeof value==='number'?globalThis.SemiZeroMath.svgNumber(value):escape(value)}</text>`;
  const line=(x1,y1,x2,y2,cls)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
  const dot=(x,y,on)=>`<circle cx="${x}" cy="${y}" r="3" class="${on?'plot-included':'plot-excluded'}"/>`;
  function drawAxes(lo,hi,xname,yname,ylo=lo,yhi=hi) {
    let out='';
    for(let i=0;i<=6;i++) {
      const v=lo+(hi-lo)*i/6,x=48+464*i/6,y=294-264*i/6;
      out+=line(x,yname?30:130,x,yname?294:190,'plot-grid')+label(x,yname?315:214,Number(v.toPrecision(4)));
      if(yname)out+=line(48,y,512,y,'plot-grid')+label(25,y+4,Number((ylo+(yhi-ylo)*i/6).toPrecision(4)));
    }
    return out+label(505,yname?335:238,xname)+(yname?label(25,17,yname):'');
  }
  function selectedAxes() {
    const n=result?.freeVariables.length||0;
    if(n===1) return {xi:0,yi:-1};
    const x=$('plot-x').value,y=$('plot-y').value,xi=Number(x),yi=Number(y);
    return n>1&&x!==''&&y!==''&&Number.isInteger(xi)&&Number.isInteger(yi)&&xi>=0&&yi>=0&&xi<n&&yi<n&&xi!==yi?{xi,yi}:null;
  }
  function sliceControls() {
    const container=$('plot-slices');
    for(const input of container.querySelectorAll('input')) sliceValues.set(input.dataset.index,input.value);
    container.replaceChildren();
    const axes=selectedAxes();if(!axes)return;
    result.freeVariables.forEach((name,i)=>{
      if(i===axes.xi||i===axes.yi)return;
      const label=document.createElement('label'),input=document.createElement('input'),caption=document.createElement('span');
      caption.textContent=`${t('Slice coordinate')}: ${name}`;
      input.type='number';input.step='any';input.value=sliceValues.get(String(i))??'0';input.dataset.index=String(i);
      input.addEventListener('input',()=>{fitView();return render();});label.append(caption,input);container.append(label);
    });
  }
  function fitView() {
    const axes=selectedAxes();if(!axes)return;
    const fixed={};
    for(const input of $('plot-slices').querySelectorAll('input')) {
      if(!input.value||!Number.isFinite(Number(input.value)))return;
      fixed[result.geometry.coordinates[Number(input.dataset.index)]]=Number(input.value);
    }
    const bounds=automaticBounds(result,axes,fixed);
    for(const [id,value] of [['plot-min',bounds.lo],['plot-max',bounds.hi],['plot-y-min',bounds.ylo],['plot-y-max',bounds.yhi]])$(id).value=String(value);
  }
  function show(next) {
    generation++;result=next?.computed?next:null;sliceValues=new Map();lastDrawing=null;
    $('cad-map').hidden=!result?.cad?.cells?.length;
    globalThis.SemiZeroCellTable.setResult(result);
    $('visualization').hidden=!result?.freeVariables.length;
    if(!result)return;
    const names=result.freeVariables;
    for(const id of ['plot-x','plot-y']) {
      const select=$(id);select.replaceChildren();
      if(names.length>2) {const option=document.createElement('option');option.value='';option.textContent=t('Choose a coordinate');select.append(option);}
      names.forEach((name,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=name;select.append(option);});
      select.value=names.length>2?'':id==='plot-y'&&names.length===2?'1':'0';
    }
    for(const id of ['plot-min','plot-y-min'])$(id).value='-3';
    for(const id of ['plot-max','plot-y-max'])$(id).value='3';
    $('plot-slices').replaceChildren();sliceControls();fitView();render();
  }
  function clearPlot() {$('plot-drawing').innerHTML='';$('solution-plot').hidden=true;}
  function revealPlot(n) {
    $('solution-plot').hidden=false;
    $('plot-status').textContent=t(n>2?'Numerical slice; other coordinates are fixed. This is not a projection.':'Numerical view; unmarked areas are not certified empty.');
  }
  async function render() {
    const current=++generation;if(!result)return;
    renderCadMap();
    const names=result.freeVariables,n=names.length;
    $('plot-settings').hidden=!n;
    $('visualization').dataset.dimension=String(n);
    $('solution-plot').setAttribute('viewBox',n===1?'0 80 560 200':'0 0 560 340');
    $('plot-controls').hidden=!n;$('plot-navigation').hidden=!n;
    for(const id of ['plot-y-control','plot-y-min-control','plot-y-max-control','plot-down','plot-up'])$(id).hidden=n<2;
    if(!n) {clearPlot();$('plot-status').textContent='';return;}
    for(const id of ['plot-x','plot-y']) if(n>2)$(id).children[0].textContent=t('Choose a coordinate');
    for(const label of $('plot-slices').children) {
      const [caption,input]=label.children;
      caption.textContent=`${t('Slice coordinate')}: ${names[Number(input.dataset.index)]}`;
    }
    const axes=selectedAxes();
    $('plot-navigation').hidden=!axes;
    if(!axes) {clearPlot();$('plot-status').textContent=t('Select two different coordinates for the horizontal and vertical axes.');return;}
    try {
      if(!result.geometry)throw Error('missing');
      let bounds;
      try {bounds=readBounds(n);} catch {
        clearPlot();$('plot-status').textContent=t('Enter finite view bounds with minimum less than maximum.');return;
      }
      const {lo,hi,ylo,yhi}=bounds;
      const {xi,yi}=axes;
      const values={};
      for(const input of $('plot-slices').querySelectorAll('input')) {
        if(!input.value || !Number.isFinite(Number(input.value)))throw Error('slice');
        values[result.geometry.coordinates[Number(input.dataset.index)]]=Number(input.value);
      }
      const key=JSON.stringify([xi,yi,lo,hi,ylo,yhi,Object.entries(values)]);
      const drawing=$('plot-drawing');
      if(lastDrawing?.geometry===result.geometry&&lastDrawing.key===key) {
        if(drawing.innerHTML!==lastDrawing.dom) {drawing.innerHTML=lastDrawing.markup;lastDrawing.dom=drawing.innerHTML;}
        revealPlot(n);return;
      }
      clearPlot();
      const X=x=>48+464*(x-lo)/(hi-lo),Y=y=>294-264*(y-ylo)/(yhi-ylo);
      let svg=drawAxes(lo,hi,names[xi],n>1?names[yi]:null,ylo,yhi),body='';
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
      const markup=svg+body;drawing.innerHTML=markup;
      const dom=drawing.innerHTML;
      // Retain at most one drawing, with a 1 MiB combined string budget.
      lastDrawing=2*(key.length+markup.length+dom.length)<=1048576?{geometry:result.geometry,key,markup,dom}:null;
      revealPlot(n);
    } catch {
      if(current!==generation)return;
      clearPlot();$('plot-status').textContent=t('Numerical view unavailable at these settings. The exact result remains valid.');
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
    if(reset) {fitView();render();return;}
    try {
      const b=moveBounds(readBounds(result.freeVariables.length),scale,dx,dy);
      for(const [id,value] of [['plot-min',b.lo],['plot-max',b.hi],['plot-y-min',b.ylo],['plot-y-max',b.yhi]])$(id).value=String(value);
      render();
    } catch {$('plot-status').textContent=t('Enter finite view bounds with minimum less than maximum.');}
  }
  function renderCadMap() {
    globalThis.SemiZeroCellTable.render();
  }
  function mount({t:translate}) {
    t=translate;globalThis.SemiZeroCellTable.mount({t:translate});
    for(const id of ['plot-min','plot-max','plot-y-min','plot-y-max'])$(id).addEventListener('input',render);
    for(const id of ['plot-x','plot-y'])$(id).addEventListener('change',()=>{
      if(!result)return;
      sliceControls();fitView();render();
    });
    for(const [id,scale,dx,dy] of [['plot-zoom-in',.5,0,0],['plot-zoom-out',2,0,0],['plot-left',1,-.25,0],['plot-right',1,.25,0],['plot-down',1,0,-.25],['plot-up',1,0,.25]])$(id).addEventListener('click',()=>navigate(scale,dx,dy));
    $('plot-reset').addEventListener('click',()=>navigate(1,0,0,true));
    $('cad-map').addEventListener('toggle',renderCadMap);
  }
  return {mount,show,render,scan,roots,moveBounds,automaticBounds};
})();
