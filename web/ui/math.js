/* Presentation helpers preserve formula structure and literal variable names. */
globalThis.SemiZeroMath = (() => {
  'use strict';
  function layout(latex) {
    if(latex.length<100 || latex.includes('\\begin{')) return latex;
    const fixed=latex.replace(/\\left(?=[([\\])/g,'\\bigl').replace(/\\right(?=[)\]\\])/g,'\\bigr');
    // Leave unsupported or invisible delimiters paired exactly as supplied.
    return /\\(?:left|right)\b/.test(fixed)?latex:fixed;
  }
  function identifier(name) {
    name=name.replace(/_\{(\d+)\}$/,'_$1');
    if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(name))throw Error('Invalid mathematical identifier');
    const literal=value=>value.length===1?value:`\\mathrm{${value.replaceAll('_','\\_')}}`;
    const indexed=/^(.+)_(\d+)$/.exec(name);
    return indexed?`${literal(indexed[1])}_{${indexed[2]}}`:literal(name);
  }
  function termLatex(term,mapping={}) {
    if(!Array.isArray(term)) {
      if(Object.hasOwn(mapping,term))return typeof mapping[term]==='string'?identifier(mapping[term]):mapping[term].latex;
      if(/^-?\d+$/.test(term))return String(term);
      return identifier(String(term));
    }
    const [op,...args]=term,children=args.map(a=>termLatex(a,mapping));
    if(op==='plus')return `\\left(${children.join('+').replaceAll('+-','-')}\\right)`;
    if(op==='difference')return `\\left(${children[0]}-${children[1]}\\right)`;
    if(op==='minus')return `-${children[0]}`;
    if(op==='times')return children.join('\\cdot ');
    if(op==='quotient')return `\\frac{${children[0]}}{${children[1]}}`;
    if(op==='expt') {
      const base=!Array.isArray(args[0])&&!String(args[0]).startsWith('-')?children[0]:`\\left(${children[0]}\\right)`;
      return `${base}^{${children[1]}}`;
    }
    throw Error('Unsupported mathematical term');
  }
  function comparisonLatex(node,mapping={}) {
    const relation={equal:'=',neq:'\\ne',lessp:'<',leq:'\\le',greaterp:'>',geq:'\\ge'}[node[0]];
    if(!relation||node.length!==3)throw Error('Invalid mathematical comparison');
    return `${termLatex(node[1],mapping)} ${relation} ${termLatex(node[2],mapping)}`;
  }
  function numberLatex(value) {
    const source=String(value),match=source.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:e([+-]?\d+))?$/i);
    if(!match)throw Error('Invalid mathematical number');
    return match[2]===undefined?match[1]:`${match[1]}\\times10^{${Number(match[2])}}`;
  }
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function svgNumber(value) {
    if(!Number.isFinite(value))throw Error('Invalid plot number');
    const [base,power]=String(value).split('e');
    return escape(base.replace('-','−'))+(power===undefined?'':`×10<tspan dy="-4" font-size="8">${Number(power)}</tspan>`);
  }
  const seen=new WeakMap(),cache=new Map();let cacheSize=0,cacheRenderer=null;
  function render(element,latex,{displayMode=false,fallback=latex}={}) {
    const renderer=globalThis.katex,previous=seen.get(element);
    if(previous?.latex===latex&&previous.displayMode===displayMode&&previous.renderer===renderer&&previous.fallback===fallback&&previous.html===element.innerHTML&&previous.text===element.textContent)return;
    const options={displayMode,throwOnError:false,trust:false,strict:'ignore'};
    if(renderer?.renderToString) {
      if(cacheRenderer!==renderer){cache.clear();cacheSize=0;cacheRenderer=renderer;}
      const key=`${displayMode?'D':'I'}:${latex}`;
      let markup=cache.get(key);
      if(markup!==undefined){cache.delete(key);cache.set(key,markup);}
      else {
        markup=renderer.renderToString(layout(latex),options);
        const size=key.length+markup.length;
        if(size<=524288) {
          while(cache.size>=256||cacheSize+size>524288){const [oldKey,oldMarkup]=cache.entries().next().value;cache.delete(oldKey);cacheSize-=oldKey.length+oldMarkup.length;}
          cache.set(key,markup);cacheSize+=size;
        }
      }
      element.innerHTML=markup;
    } else if(renderer?.render)renderer.render(layout(latex),element,options);
    else element.textContent=fallback;
    seen.set(element,{latex,displayMode,renderer,fallback,html:element.innerHTML,text:element.textContent});
  }
  return Object.freeze({layout,identifier,termLatex,comparisonLatex,numberLatex,svgNumber,render});
})();
