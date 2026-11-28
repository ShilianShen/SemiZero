/* Exact arithmetic grammar, quadratic solver and certified real comparisons.
 * Algebrite supplies symbolic simplification; BigInt interval bounds certify
 * signs. An inconclusive comparison is reported instead of guessed numerically.
 */
globalThis.SemiZero = (() => {
  'use strict';
  const fail = (key, params = {}) => {
    const error = new Error(key.replace(/\{(\w+)\}/g, (match, name) => String(params[name] ?? match)));
    error.key = key;
    error.params = params;
    throw error;
  };
  const min = values => values.reduce((a, b) => a < b ? a : b);
  const max = values => values.reduce((a, b) => a > b ? a : b);
  function floorDiv(a, b) {
    if (b < 0n) { a = -a; b = -b; }
    return a / b - (a < 0n && a % b !== 0n ? 1n : 0n);
  }
  const ceilDiv = (a, b) => -floorDiv(-a, b);
  function isqrt(n) {
    if (n < 2n) return n;
    let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
    for (;;) { const y = (x + n / x) / 2n; if (y >= x) return x; x = y; }
  }
  function interval(tree, bits, memo) {
    if (memo.has(tree)) return memo.get(tree);
    const scale = 1n << BigInt(bits);
    let out;
    if (tree.op === 'q') out = [floorDiv(tree.n * scale, tree.d), ceilDiv(tree.n * scale, tree.d)];
    else {
      const a = interval(tree.a, bits, memo);
      if (tree.op === 'sqrt') {
        if (a[1] < 0n) fail('The argument of a real square root must be nonnegative.');
        const lo = isqrt((a[0] < 0n ? 0n : a[0]) * scale), top = a[1] * scale, hi = isqrt(top);
        out = [lo, hi * hi === top ? hi : hi + 1n];
      } else {
        const b = interval(tree.b, bits, memo);
        if (tree.op === '+') out = [a[0] + b[0], a[1] + b[1]];
        if (tree.op === '-') out = [a[0] - b[1], a[1] - b[0]];
        if (tree.op === '*') {
          const products = [a[0]*b[0], a[0]*b[1], a[1]*b[0], a[1]*b[1]];
          out = [floorDiv(min(products), scale), ceilDiv(max(products), scale)];
        }
        if (tree.op === '/') {
          if (b[0] <= 0n && b[1] >= 0n) throw new RangeError('Need finer bounds');
          const pairs = [[a[0],b[0]],[a[0],b[1]],[a[1],b[0]],[a[1],b[1]]];
          out = [min(pairs.map(([n,d]) => floorDiv(n*scale,d))), max(pairs.map(([n,d]) => ceilDiv(n*scale,d)))];
        }
      }
    }
    memo.set(tree, out);
    return out;
  }
  function constant(source, tree) {
    const s = Algebrite.run(`simplify(${source})`);
    if (/Stop:|Error|undefined|NaN|Infinity|1\/0/.test(s)) fail('Symbolic simplification failed. Simplify the expression.');
    if (s.length > 4000) fail('The expression is too complex. Simplify it and try again.');
    const q = /^(-?\d+)(?:\/(\d+))?$/.exec(s);
    if (q) tree = {op:'q', n:BigInt(q[1]), d:BigInt(q[2] || 1)};
    return {s, tree, tex:Algebrite.run(`printlatex(${s})`)};
  }
  const number = s => constant(s, null);
  const ZERO = number('0'), ONE = number('1');
  function sign(a) {
    if (a.tree.op === 'q') return a.tree.n > 0n ? 1 : a.tree.n < 0n ? -1 : 0;
    for (const bits of [32,64,128,256,512,1024,2048]) {
      try {
        const [lo, hi] = interval(a.tree, bits, new WeakMap());
        if (lo > 0n) return 1;
        if (hi < 0n) return -1;
        if (lo === 0n && hi === 0n) return 0;
      } catch (error) { if (!(error instanceof RangeError)) throw error; }
    }
    fail('The comparison of two algebraic numbers could not be certified. Simplify the parameters and try again.');
  }
  function op(kind, a, b) {
    if (kind === '+' && a.s === '0') return b;
    if ((kind === '+' || kind === '-') && b.s === '0') return a;
    if (kind === '-' && a.s === b.s) return ZERO;
    if (kind === '*' && (a.s === '0' || b.s === '0')) return ZERO;
    if (kind === '*' && a.s === '1') return b;
    if ((kind === '*' || kind === '/') && b.s === '1') return a;
    if (kind === '/' && sign(b) === 0) fail('The expression contains division by zero.');
    return constant(`(${a.s})${kind}(${b.s})`, {op:kind,a:a.tree,b:b.tree});
  }
  const neg = a => op('-',ZERO,a);
  const compare = (a,b) => a.s === b.s ? 0 : sign(op('-',a,b));
  function sqrt(a) {
    if (sign(a) < 0) fail('The argument of a real square root must be nonnegative.');
    if (a.tree.op === 'q') {
      // Take exact integer square roots before the CAS sees rational radicals.
      const {n,d}=a.tree, rn=isqrt(n), rd=isqrt(d);
      const numerator=rn*rn===n?number(String(rn)):constant(`sqrt(${n})`,{op:'sqrt',a:{op:'q',n,d:1n}});
      const denominator=rd*rd===d?number(String(rd)):constant(`sqrt(${d})`,{op:'sqrt',a:{op:'q',n:d,d:1n}});
      return op('/',numerator,denominator);
    }
    return constant(`sqrt(${a.s})`, {op:'sqrt',a:a.tree});
  }

  // Polynomials have coefficients in ascending degree order.
  function trim(p) {
    while (p.length > 1 && sign(p[p.length-1]) === 0) p.pop();
    return p;
  }
  const zero = p => p.length === 1 && sign(p[0]) === 0;
  function add(a,b,subtract=false) {
    return trim(Array.from({length:Math.max(a.length,b.length)}, (_,i) => op(subtract?'-':'+',a[i]||ZERO,b[i]||ZERO)));
  }
  function mul(a,b) {
    if (zero(a) || zero(b)) return [ZERO];
    if (a.length+b.length>18) fail('An intermediate polynomial has excessive degree. Simplify the expression.');
    const out = Array(a.length+b.length-1).fill(ZERO);
    a.forEach((av,i) => b.forEach((bv,j) => { out[i+j]=op('+',out[i+j],op('*',av,bv)); }));
    return trim(out);
  }
  function divide(a,b) {
    const rem = a.slice(), quotient = Array(Math.max(1,a.length-b.length+1)).fill(ZERO);
    if (zero(b)) fail('The expression contains division by zero.');
    while (!zero(rem) && rem.length >= b.length) {
      const degree = rem.length-b.length, c = op('/',rem.at(-1),b.at(-1));
      quotient[degree] = c;
      b.forEach((v,i) => { rem[i+degree]=op('-',rem[i+degree],op('*',c,v)); });
      trim(rem);
    }
    return [trim(quotient),trim(rem)];
  }
  function reduce(r) {
    let a=r.n, b=r.d;
    if (zero(b)) fail('The expression contains division by zero.');
    if (zero(a)) return {n:[ZERO],d:[ONE]};
    while (!zero(b)) [a,b]=[b,divide(a,b)[1]];
    const gcd=a.map(v=>op('/',v,a.at(-1)));
    const n=divide(r.n,gcd)[0], d=divide(r.d,gcd)[0], leading=d.at(-1);
    return {n:n.map(v=>op('/',v,leading)),d:d.map(v=>op('/',v,leading))};
  }
  const scalar = c => ({n:[c],d:[ONE]});
  function ratOp(kind,a,b) {
    if (kind === '+' || kind === '-') return {n:add(mul(a.n,b.d),mul(b.n,a.d),kind==='-'),d:mul(a.d,b.d)};
    return kind==='*' ? {n:mul(a.n,b.n),d:mul(a.d,b.d)} : {n:mul(a.n,b.d),d:mul(a.d,b.n)};
  }
  const scalarValue = r => {
    r=reduce(r);
    if (r.n.length!==1 || r.d.length!==1) fail('Radicals or exponents containing the variable are not supported yet.');
    return op('/',r.n[0],r.d[0]);
  };

  class Parser {
    constructor(source,symbols) {
      if (typeof source!=='string' || source.length>600) fail('The expression must be text with at most 600 characters.');
      source=source.trim(); this.tokens=[];
      while (source) {
        const m=/^\s*(\d+(?:\.\d+)?|[A-Za-z]+|\*\*|[+*/^()\-])/.exec(source);
        if (!m) fail('Unrecognized character. Use explicit * for multiplication and standard parentheses.');
        this.tokens.push(m[1]); source=source.slice(m[0].length);
      }
      if (!this.tokens.length || this.tokens.length>120) fail('The expression is empty or too complex (at most 120 tokens).');
      this.i=0; this.symbols=symbols; this.exclusions=[];
    }
    peek() { return this.tokens[this.i]; }
    pop() { if (this.i>=this.tokens.length) fail('The expression is incomplete. Check parentheses and operators.'); return this.tokens[this.i++]; }
    parse() { const r=this.add(); if (this.peek()) fail('Unexpected token {token}. Write multiplication explicitly, such as 2*x.', {token:this.peek()}); return reduce(r); }
    add() { let r=this.mul(); while (['+','-'].includes(this.peek())) { const kind=this.pop(); r=ratOp(kind,r,this.mul()); } return r; }
    mul() {
      let r=this.unary();
      while (['*','/'].includes(this.peek())) {
        const kind=this.pop(), b=this.unary();
        if (kind==='/') { const n=reduce(b).n; if (zero(n)) fail('The expression contains division by zero.'); this.exclusions.push(n); }
        r=ratOp(kind,r,b);
      }
      return r;
    }
    unary() {
      if (['+','-'].includes(this.peek())) { const kind=this.pop(), r=this.unary(); return kind==='-' ? {n:r.n.map(neg),d:r.d}:r; }
      return this.power();
    }
    power() {
      let r=this.atom();
      if (['^','**'].includes(this.peek())) {
        this.pop(); const c=scalarValue(this.unary());
        if (!/^-?\d+$/.test(c.s) || Math.abs(Number(c.s))>8) fail('This version supports integer powers from -8 to 8. Use sqrt(...) for square roots.');
        let exponent=Number(c.s);
        if (exponent<0) { const n=reduce(r).n; if (zero(n)) fail('Zero cannot be raised to a negative integer power.'); this.exclusions.push(n); r={n:r.d,d:r.n}; exponent=-exponent; }
        let result=scalar(ONE);
        for (let i=0;i<exponent;i++) result=ratOp('*',result,r);
        r=result;
      }
      return r;
    }
    atom() {
      const token=this.pop();
      if (token==='(') { const r=this.add(); if (this.pop()!==')') fail('Parentheses do not match.'); return r; }
      if (token==='sqrt') {
        if (this.pop()!=='(') fail('Write square roots as sqrt(...).');
        const arg=this.add(); if (this.pop()!==')') fail('Parentheses in sqrt do not match.');
        return scalar(sqrt(scalarValue(arg)));
      }
      if (/^\d+(?:\.\d+)?$/.test(token)) {
        if (token.length>12) fail('Each numeric literal may contain at most 12 characters.');
        // Convert decimals explicitly, before they reach the symbolic library.
        const parts=token.split('.');
        return scalar(number(parts.length===1?token:`${parts.join('')}/${10n**BigInt(parts[1].length)}`));
      }
      if (this.symbols.has(token)) return this.symbols.get(token);
      fail('Unknown symbol {token}. Define parameters first; sqrt is the only supported named operation.', {token});
    }
  }
  const parse = (source,symbols) => { const p=new Parser(source,symbols); return {value:p.parse(),exclusions:p.exclusions}; };
  const reserved = new Set(['sqrt','R','inf','and']);
  function inputs(data) {
    const x=(data.variable??'x').trim();
    if (!/^[A-Za-z]{1,12}$/.test(x) || reserved.has(x)) fail('The variable must contain 1 to 12 English letters and cannot be a reserved word.');
    const constants=new Map(), parameters=[];
    const source=data.parameters??'';
    if (source.length>1200) fail('Parameter definitions are too long.');
    const lines=source.split('\n').map(s=>s.trim()).filter(Boolean);
    if (lines.length>6) fail('This version supports at most 6 parameters.');
    for (const line of lines) {
      const m=/^([A-Za-z]{1,12})\s*=\s*(.+)$/.exec(line);
      if (!m) fail('Define one parameter per line, such as a = sqrt(2).');
      const [,name,value]=m;
      if (name===x || constants.has(name) || reserved.has(name)) fail('Parameter name {name} is duplicated or reserved.', {name});
      const c=scalarValue(parse(value,constants).value);
      constants.set(name,scalar(c)); parameters.push({name,latex:c.tex});
    }
    const symbols=new Map(constants); symbols.set(x,{n:[ZERO,ONE],d:[ONE]});
    const {value:f,exclusions}=parse(data.expression??'',symbols);
    const domain={lo:null,hi:null,lc:false,hc:false,empty:false};
    const domainText=(data.domain??'R').trim();
    if (domainText.length>600) fail('The domain condition is too long.');
    if (!['','R','ℝ'].includes(domainText)) {
      for (const clause of domainText.split(/\s*(?:\band\b|&&|∧)\s*/)) {
        const m=new RegExp(`^${x}\\s*(<=|>=|<|>|==|=)\\s*(.+)$`).exec(clause.replaceAll('≥','>=').replaceAll('≤','<='));
        if (!m) fail('Write the domain as {variable} >= 0 and {variable} < 3, or R.', {variable:x});
        const [,kind,rhs]=m, bound=scalarValue(parse(rhs,constants).value);
        const lower=['>','>=','=','=='].includes(kind), upper=['<','<=','=','=='].includes(kind), closed=kind.includes('=');
        if (lower) {
          const cmp=domain.lo===null?1:compare(bound,domain.lo);
          if (cmp>0) { domain.lo=bound; domain.lc=closed; } else if (!cmp) domain.lc=domain.lc&&closed;
        }
        if (upper) {
          const cmp=domain.hi===null?-1:compare(bound,domain.hi);
          if (cmp<0) { domain.hi=bound; domain.hc=closed; } else if (!cmp) domain.hc=domain.hc&&closed;
        }
      }
      if (domain.lo!==null && domain.hi!==null) {
        const cmp=compare(domain.lo,domain.hi); domain.empty=cmp>0 || (!cmp && !(domain.lc&&domain.hc));
      }
    }
    return {x,f,exclusions,domain,parameters};
  }
  function polyTex(p,x) {
    let text='';
    p.forEach((c,i)=>{
      const s=sign(c); if (!s) return;
      const abs=s<0?neg(c):c, coefficient=i&&abs.s==='1'?'':(i?`\\left(${abs.tex}\\right)` : abs.tex);
      text+=(s<0?'-':text?'+':'')+coefficient+(i?x+(i>1?`^{${i}}`:''):'');
    });
    return text||'0';
  }
  const ratTex = (f,x) => f.d.length===1 && f.d[0].s==='1' ? polyTex(f.n,x) : `\\frac{${polyTex(f.n,x)}}{${polyTex(f.d,x)}}`;
  function contains(d,c) {
    if (d.empty) return false;
    const lo=d.lo===null?1:compare(c,d.lo), hi=d.hi===null?-1:compare(c,d.hi);
    return (lo>0 || (!lo&&d.lc)) && (hi<0 || (!hi&&d.hc));
  }
  function domainTex(d) {
    if (d.empty) return '\\varnothing';
    if (d.lo===null && d.hi===null) return '\\mathbb{R}';
    if (d.lo!==null && d.hi!==null && compare(d.lo,d.hi)===0) return setTex([d.lo]);
    return `\\left${d.lc?'[':'('}${d.lo===null?'-\\infty':d.lo.tex},\\;${d.hi===null?'\\infty':d.hi.tex}\\right${d.hc?']':')'}`;
  }
  const setTex = roots => roots.length ? `\\left\\{${roots.map(r=>r.tex).join(',\\;')}\\right\\}` : '\\varnothing';
  function unique(roots) { return roots.sort(compare).filter((r,i,a)=>!i || compare(r,a[i-1])!==0); }
  function roots(p) {
    if (p.length>3) fail('The numerator, denominator, and original denominator restrictions must have degree at most two.');
    if (zero(p)) return null; // All real numbers.
    if (p.length===1) return [];
    if (p.length===2) return [op('/',neg(p[0]),p[1])];
    const [c,b,a]=p, delta=op('-',op('*',b,b),op('*',number('4'),op('*',a,c)));
    if (sign(delta)<0) return [];
    const divisor=op('*',number('2'),a), radical=sqrt(delta);
    return unique([op('/',op('-',neg(b),radical),divisor),op('/',op('+',neg(b),radical),divisor)]);
  }
  function solve(data,preview=false) {
    const {x,f,exclusions,domain,parameters}=inputs(data);
    const base={formula:ratTex(f,x),domain:domainTex(domain),parameters};
    if (preview) return base;
    // Validate both final polynomials, including constant or zero numerators.
    const candidates=roots(f.n); roots(f.d);
    const holes=unique([...exclusions,f.d].flatMap(p=>roots(p)??[])).filter(r=>contains(domain,r));
    const singleton=domain.lo!==null&&domain.hi!==null&&compare(domain.lo,domain.hi)===0;
    const effectiveEmpty=domain.empty || (singleton&&holes.length>0);
    const effective=effectiveEmpty?'\\varnothing':domainTex(domain)+(holes.length?`\\setminus ${setTex(holes)}`:'');
    const result=candidates===null?null:candidates.filter(r=>contains(domain,r)&&!holes.some(h=>compare(r,h)===0));
    const empty=effectiveEmpty || (result!==null && !result.length);
    const resultTex=empty?'\\varnothing':result===null?effective:setTex(result);
    const steps=[
      {title:'Parse the expression and parameters',text:'Parse explicit arithmetic syntax. Treat decimals as exact rational numbers and retain radicals in parameters.',latex:`F(${x})=${base.formula}`},
      {title:'Check algorithm applicability',text:'Coefficients are real algebraic numbers. The reduced numerator, denominator, and original divisor numerators have degree at most two.',latex:`N(${x})=${polyTex(f.n,x)},\\quad D(${x})=${polyTex(f.d,x)}`},
      {title:'Determine the effective domain',text:'Intersect with the specified interval and exclude every original denominator zero. Cancellation does not restore undefined points.',latex:`\\Omega=${effective}`},
      {title:'Reduce to numerator roots',text:'The denominator is nonzero on the effective domain, so solve for the zeros of the numerator.',latex:`${polyTex(f.n,x)}=0`},
    ];
    if (f.n.length===3) {
      const [c,b,a]=f.n, delta=op('-',op('*',b,b),op('*',number('4'),op('*',a,c)));
      steps.push({title:'Compute the discriminant and real roots',text:'Apply the quadratic formula. A negative discriminant gives no real roots; retain a repeated root only once.',latex:`\\Delta=${delta.tex},\\qquad C=${setTex(candidates)}`});
    } else steps.push({title:'Find real candidate solutions',text:'Solve linear equations directly. An identically zero mapping admits all real candidates; a nonzero constant has no zeros.',latex:`C=${candidates===null?'\\mathbb{R}':setTex(candidates)}`});
    steps.push({title:'Filter candidates and return the solution set',text:'Compare candidates using exact symbolic simplification and rational interval bounds. Retain roots in the effective domain.',latex:`Z=C\\cap\\Omega=${resultTex}`});
    return {...base,steps,result:resultTex,empty,effective_domain:effective,approximations:(result??[]).map(r=>({exact:r.tex,decimal:approximate(r)}))};
  }
  function approximate(r) {
    try {
      const [lo,hi]=interval(r.tree,256,new WeakMap());
      const value=Number(lo+hi)/2/2**256;
      if (!Number.isFinite(value)) return 'See the exact value';
      if (value===0 && sign(r)!==0) return 'Near zero (see the exact value)';
      return Number(value.toPrecision(10)).toString();
    } catch { return 'See the exact value'; }
  }
  return {solve};
})();
