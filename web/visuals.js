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
  let result=null,t=key=>key,generation=0;
  const $=id=>document.getElementById(id);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=(x,y,value)=>`<text x="${x}" y="${y}">${escape(value)}</text>`;
  const line=(x1,y1,x2,y2,cls)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
  const dot=(x,y,on)=>`<circle cx="${x}" cy="${y}" r="3" class="${on?'plot-included':'plot-excluded'}"/>`;
  function axes(lo,hi,xname,yname) {
    let out='';
    for(let i=0;i<=6;i++) {
      const v=lo+(hi-lo)*i/6,x=48+464*i/6,y=294-264*i/6;
      out+=line(x,30,x,294,'plot-grid')+label(x,315,Number(v.toPrecision(4)));
      if(yname)out+=line(48,y,512,y,'plot-grid')+label(25,y+4,Number(v.toPrecision(4)));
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
    generation++;result=next?.computed?next:null;
    $('visualization').hidden=!result;
    if(!result)return;
    const names=result.freeVariables;
    for(const id of ['plot-x','plot-y']) {
      const select=$(id);select.replaceChildren();
      names.forEach((name,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=name;select.append(option);});
      select.value=id==='plot-y'&&names.length>1?'1':'0';
    }
    $('plot-min').value='-3';$('plot-max').value='3';
    $('plot-slices').replaceChildren();sliceControls();render();
  }
  async function render() {
    const current=++generation;if(!result)return;
    const names=result.freeVariables,n=names.length;
    $('plot-controls').hidden=!n;$('plot-y-control').hidden=n<2;
    if(!n) {
      $('plot-drawing').innerHTML=`<circle cx="280" cy="155" r="68" class="${result.truth?'plot-true':'plot-false'}"/>`+label(280,166,t(result.truth?'True':'False'));
      $('plot-status').textContent=t('Computed truth value');return;
    }
    $('plot-drawing').innerHTML='';
    try {
      if(!result.geometry)throw Error('missing');
      const lo=Number($('plot-min').value),hi=Number($('plot-max').value);
      if(!$('plot-min').value||!$('plot-max').value||!Number.isFinite(lo)||!Number.isFinite(hi)||!(hi>lo)||!Number.isFinite(hi-lo)) {
        $('plot-status').textContent=t('Enter finite view bounds with minimum less than maximum.');return;
      }
      const xi=Number($('plot-x').value),yi=n>1?Number($('plot-y').value):-1;
      const values={};
      for(const input of $('plot-slices').querySelectorAll('input')) {
        if(!input.value || !Number.isFinite(Number(input.value)))throw Error('slice');
        values[result.geometry.coordinates[Number(input.dataset.index)]]=Number(input.value);
      }
      const X=x=>48+464*(x-lo)/(hi-lo),Y=y=>294-264*(y-lo)/(hi-lo);
      let svg=axes(lo,hi,names[xi],n>1?names[yi]:null),body='';
      const rows=n>1?180:1,budget={left:5000000};
      $('plot-status').textContent=t('Drawing the computed set...');
      // Sweep both directions so axis-parallel equality curves are visible.
      for(let row=0;row<(n>1?rows*2:1);row++) {
        const transpose=row>=rows,offset=row%rows;
        const fixed=lo+(hi-lo)*(offset+.5)/rows,py=n>1?Y(fixed):162;
        if(n>1)values[result.geometry.coordinates[transpose?xi:yi]]=fixed;
        const data=scan(result.geometry,result.geometry.coordinates[transpose?yi:xi],values,lo,hi,budget);
        if(!transpose)for(const [a,b] of data.intervals)body+=`<rect x="${X(a)}" y="${py-(n>1?264/rows/2:4)}" width="${Math.max(0,X(b)-X(a))}" height="${n>1?264/rows+.1:8}" class="plot-region"/>`;
        for(const point of data.points) {
          // Viewport edges are clipping boundaries, not mathematical endpoints.
          if(point.x===lo||point.x===hi||!point.boundary)continue;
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
      $('plot-status').textContent=t(n>2?'Numerical slice; other coordinates are fixed. This is not a projection.':'Numerical view; unmarked areas are not certified empty.');
    } catch {
      if(current!==generation)return;
      $('plot-drawing').innerHTML='';$('plot-status').textContent=t('Numerical view unavailable at these settings. The exact result remains valid.');
    }
  }
  function mount({t:translate}) {
    t=translate;
    for(const id of ['plot-min','plot-max'])$(id).addEventListener('input',render);
    for(const id of ['plot-x','plot-y'])$(id).addEventListener('change',()=>{
      if(!result)return;
      if(result.freeVariables.length>1 && $('plot-x').value===$('plot-y').value) {
        $(id==='plot-x'?'plot-y':'plot-x').value=String((Number($(id).value)+1)%result.freeVariables.length);
      }
      sliceControls();render();
    });
  }
  return {mount,show,render,scan,roots};
})();
