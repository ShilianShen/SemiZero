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
    constructor(source,symbols,polynomialOnly=false) {
      if (typeof source!=='string' || source.length>600) fail('The expression must be text with at most 600 characters.');
      source=source.trim(); this.tokens=[];
      while (source) {
        const m=/^\s*(\d+(?:\.\d+)?|[A-Za-z]+|\*\*|[+*/^()\-])/.exec(source);
        if (!m) fail('Unrecognized character. Use explicit * for multiplication and standard parentheses.');
        this.tokens.push(m[1]); source=source.slice(m[0].length);
      }
      if (!this.tokens.length || this.tokens.length>120) fail('The expression is empty or too complex (at most 120 tokens).');
      this.i=0; this.symbols=symbols; this.exclusions=[]; this.polynomialOnly=polynomialOnly;
    }
    peek() { return this.tokens[this.i]; }
    pop() { if (this.i>=this.tokens.length) fail('The expression is incomplete. Check parentheses and operators.'); return this.tokens[this.i++]; }
    parse() { const r=this.add(); if (this.peek()) fail('Unexpected token {token}. Write multiplication explicitly, such as 2*x.', {token:this.peek()}); return reduce(r); }
    add() { let r=this.mul(); while (['+','-'].includes(this.peek())) { const kind=this.pop(); r=ratOp(kind,r,this.mul()); } return r; }
    mul() {
      let r=this.unary();
      while (['*','/'].includes(this.peek())) {
        const kind=this.pop(), start=this.i, b=this.unary();
        if (this.polynomialOnly && kind==='/' && this.tokens.slice(start,this.i).some(t=>['x','y'].includes(t))) fail('Formula comparisons allow division only by constants. Rewrite variable denominators as polynomial relations with nonzero conditions.');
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
      const start=this.i;
      let r=this.atom();
      if (['^','**'].includes(this.peek())) {
        const variableBase=this.tokens.slice(start,this.i).some(t=>['x','y'].includes(t));
        this.pop(); const c=scalarValue(this.unary());
        if (!/^-?\d+$/.test(c.s) || Math.abs(Number(c.s))>8) fail('This version supports integer powers from -8 to 8. Use sqrt(...) for square roots.');
        let exponent=Number(c.s);
        if (this.polynomialOnly && variableBase && exponent<0) fail('Formula comparisons require nonnegative integer powers of variables.');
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
        const start=this.i;
        const arg=this.add();
        if (this.polynomialOnly && this.tokens.slice(start,this.i).some(t=>['x','y'].includes(t))) fail('Use polynomial relations for variable radicals, for example y^2 = x and y >= 0.');
        if (this.pop()!==')') fail('Parentheses in sqrt do not match.');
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
  const parse = (source,symbols,polynomialOnly=false) => { const p=new Parser(source,symbols,polynomialOnly); return {value:p.parse(),exclusions:p.exclusions}; };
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
  const ALL = [{lo:null,hi:null,lc:false,hc:false}];
  function validInterval(d) {
    if (d.lo===null || d.hi===null) return true;
    const cmp=compare(d.lo,d.hi);
    return cmp<0 || (cmp===0 && d.lc && d.hc);
  }
  function union(...sets) {
    const intervals=sets.flat().filter(validInterval).map(d=>({...d})).sort((a,b)=>{
      if (a.lo===null) return b.lo===null?0:-1;
      if (b.lo===null) return 1;
      return compare(a.lo,b.lo) || Number(b.lc)-Number(a.lc);
    });
    const out=[];
    for (const next of intervals) {
      const last=out.at(-1);
      if (!last) {out.push(next);continue;}
      const cmp=last.hi===null || next.lo===null ? 1 : compare(last.hi,next.lo);
      if (cmp<0 || (cmp===0 && !(last.hc||next.lc))) {out.push(next);continue;}
      if (last.hi===null) continue;
      const end=next.hi===null?1:compare(next.hi,last.hi);
      if (end>0) {last.hi=next.hi;last.hc=next.hc;}
      else if (end===0) last.hc=last.hc||next.hc;
    }
    return out;
  }
  function intersect(a,b) {
    const out=[];
    for (const left of a) for (const right of b) {
      const d={...left};
      if (d.lo===null) {d.lo=right.lo;d.lc=right.lc;}
      else if (right.lo!==null) {
        const cmp=compare(right.lo,d.lo);
        if (cmp>0) {d.lo=right.lo;d.lc=right.lc;} else if (!cmp) d.lc=d.lc&&right.lc;
      }
      if (d.hi===null) {d.hi=right.hi;d.hc=right.hc;}
      else if (right.hi!==null) {
        const cmp=compare(right.hi,d.hi);
        if (cmp<0) {d.hi=right.hi;d.hc=right.hc;} else if (!cmp) d.hc=d.hc&&right.hc;
      }
      if (validInterval(d)) out.push(d);
    }
    return union(out);
  }
  function complement(set) {
    const out=[];
    let lo=null,lc=false;
    for (const interval of set) {
      if (interval.lo!==null) out.push({lo,lc,hi:interval.lo,hc:!interval.lc});
      if (interval.hi===null) return union(out);
      lo=interval.hi;lc=!interval.hc;
    }
    out.push({lo,lc,hi:null,hc:false});
    return union(out);
  }
  function regionTex(set) {
    if (!set.length) return '\\varnothing';
    if (set.every(d=>d.lo!==null && d.hi!==null && compare(d.lo,d.hi)===0)) return setTex(set.map(d=>d.lo));
    return set.map(domainTex).join('\\,\\cup\\,');
  }
  function evaluatePolynomial(p,x) {
    let value=ZERO;
    for (let i=p.length-1;i>=0;i--) value=op('+',op('*',value,x),p[i]);
    return value;
  }
  const accepts=(comparison,value)=>({
    '=':value===0,'==':value===0,'!=':value!==0,'<':value<0,'<=':value<=0,'>':value>0,'>=':value>=0,
  })[comparison];
  function relationSet(p,comparison) {
    const points=roots(p);
    if (points===null) return accepts(comparison,0)?ALL:[];
    const cells=[];
    for (let i=0;i<=points.length;i++) {
      const lo=points[i-1]??null,hi=points[i]??null;
      const sample=lo===null?(hi===null?ZERO:op('-',hi,ONE)):(hi===null?op('+',lo,ONE):op('/',op('+',lo,hi),number('2')));
      if (accepts(comparison,sign(evaluatePolynomial(p,sample)))) cells.push({lo,hi,lc:false,hc:false});
      if (i<points.length && accepts(comparison,0)) cells.push({lo:hi,hi,lc:true,hc:true});
    }
    return union(cells);
  }
  function parametersInput(data) {
    const symbols=new Map(),parameters=[];
    const source=data.parameters??'';
    if (typeof source!=='string' || source.length>1200) fail('Parameter definitions are too long.');
    const lines=source.split('\n').map(s=>s.trim()).filter(Boolean);
    if (lines.length>6) fail('This version supports at most 6 parameters.');
    for (const line of lines) {
      const match=/^([A-Za-z]{1,12})\s*=\s*(.+)$/.exec(line);
      if (!match) fail('Define one parameter per line, such as a = sqrt(2).');
      const [,name,value]=match;
      if (symbols.has(name) || ['x','y','sqrt','and','or','not','true','false'].includes(name)) fail('Parameter name {name} is duplicated or reserved.',{name});
      const c=scalarValue(parse(value,symbols).value);
      symbols.set(name,scalar(c));parameters.push({name,latex:c.tex});
    }
    symbols.set('x',{n:[ZERO,ONE],d:[ONE]});
    symbols.set('y',scalar(ZERO));
    return {symbols,parameters};
  }
  class LogicParser {
    constructor(source,symbols,polynomialOnly=false) {
      if (typeof source!=='string' || !source.trim() || source.length>2400) fail('Enter a graph formula with at most 2400 characters.');
      source=source.replaceAll('≥','>=').replaceAll('≤','<=').replaceAll('≠','!=').replaceAll('∧',' and ').replaceAll('∨',' or ').replaceAll('¬',' not ').trim();
      this.tokens=[];
      while (source) {
        const match=/^\s*(\d+(?:\.\d+)?|[A-Za-z]+|<=|>=|!=|==|&&|\|\||\*\*|[=<>!+*/^()\-])/.exec(source);
        if (!match) fail('Invalid formula syntax. Use polynomial comparisons with and, or, and not.');
        this.tokens.push(match[1]);source=source.slice(match[0].length);
      }
      if (this.tokens.length>400) fail('The formula is too complex (at most 400 tokens).');
      this.i=0;this.symbols=symbols;this.atoms=[];
    }
    peek() {return this.tokens[this.i];}
    parse() {
      const node=this.or();
      if (this.i!==this.tokens.length) fail('Invalid formula syntax. Use polynomial comparisons with and, or, and not.');
      return node;
    }
    or() {
      let node=this.and();
      while (['or','||'].includes(this.peek())) {this.i++;node={kind:'or',a:node,b:this.and()};}
      return node;
    }
    and() {
      let node=this.not();
      while (['and','&&'].includes(this.peek())) {this.i++;node={kind:'and',a:node,b:this.not()};}
      return node;
    }
    not() {
      if (['not','!'].includes(this.peek())) {this.i++;return {kind:'not',a:this.not()};}
      return this.primary();
    }
    primary() {
      if (['true','false'].includes(this.peek())) return {kind:this.tokens[this.i++]};
      if (this.peek()==='(') {
        const saved=this.i,count=this.atoms.length;
        try {
          this.i++;const node=this.or();
          if (this.peek()!==')') throw new Error('Not a Boolean group');
          this.i++;return node;
        } catch {this.i=saved;this.atoms.length=count;}
      }
      let left=this.arithmetic(),node=null;
      if (!['=','==','!=','<','<=','>','>='].includes(this.peek())) fail('Each condition must compare two expressions, for example y = x^2 - a.');
      while (['=','==','!=','<','<=','>','>='].includes(this.peek())) {
        const comparison=this.tokens[this.i++],right=this.arithmetic();
        const atom=this.atom(left,comparison,right);
        node=node?{kind:'and',a:node,b:atom}:atom;
        left=right;
      }
      return node;
    }
    arithmetic() {
      const start=this.i;let depth=0;
      while (this.i<this.tokens.length) {
        const token=this.peek();
        if (token==='(') depth++;
        if (token===')') {if (!depth) break;depth--;}
        if (!depth && ['=','==','!=','<','<=','>','>=','and','or','&&','||'].includes(token)) break;
        this.i++;
      }
      if (start===this.i || depth) fail('Invalid formula syntax. Use polynomial comparisons with and, or, and not.');
      return this.tokens.slice(start,this.i);
    }
    atom(left,comparison,right) {
      if (this.atoms.length>=32) fail('The formula contains too many comparisons (at most 32).');
      const lhs=parse(left.join(' '),this.symbols,true).value,rhs=parse(right.join(' '),this.symbols,true).value;
      const p=reduce(ratOp('-',lhs,rhs)).n;
      const node={kind:'atom',comparison,left,right,lhs,rhs,p,symbols:this.symbols};
      this.atoms.push(node);return node;
    }
  }
  function arithmeticTex(tokens,symbols) {
    const pieces=[];
    for (let i=0;i<tokens.length;i++) {
      const token=tokens[i];
      if (token==='sqrt') {
        let end=i+2,depth=1;
        while (end<tokens.length && depth) {if (tokens[end]==='(') depth++;if (tokens[end]===')') depth--;end++;}
        const c=scalarValue(parse(tokens.slice(i,end).join(' '),symbols,true).value);
        pieces.push(`(${c.s})`);i=end-1;
      } else if (/^\d+(?:\.\d+)?$/.test(token)) {
        const parts=token.split('.');pieces.push(parts.length===1?token:`(${parts.join('')}/${10n**BigInt(parts[1].length)})`);
      } else if (symbols.has(token) && !['x','y'].includes(token)) pieces.push(`(${scalarValue(symbols.get(token)).s})`);
      else pieces.push(token==='**'?'^':token);
    }
    return Algebrite.run(`printlatex(${pieces.join(' ')})`);
  }
  function logicTex(node,projected=false) {
    if (node.kind==='true') return '\\top';
    if (node.kind==='false') return '\\bot';
    if (node.kind==='not') return `\\neg\\left(${logicTex(node.a,projected)}\\right)`;
    if (node.kind==='and' || node.kind==='or') return `\\left(${logicTex(node.a,projected)}\\right)${node.kind==='and'?'\\land':'\\lor'}\\left(${logicTex(node.b,projected)}\\right)`;
    const comparison={'=':'=','==':'=','!=':'\\ne','<':'<','<=':'\\le','>':'>','>=':'\\ge'}[node.comparison];
    const left=projected?ratTex(node.lhs,'x'):arithmeticTex(node.left,node.symbols);
    const right=projected?ratTex(node.rhs,'x'):arithmeticTex(node.right,node.symbols);
    return `${left} ${comparison} ${right}`;
  }
  function solveLogic(node) {
    if (node.kind==='true') return ALL;
    if (node.kind==='false') return [];
    if (node.kind==='not') return complement(solveLogic(node.a));
    if (node.kind==='and') return intersect(solveLogic(node.a),solveLogic(node.b));
    if (node.kind==='or') return union(solveLogic(node.a),solveLogic(node.b));
    return node.set??(node.set=relationSet(node.p,node.comparison));
  }
  function solve(data,preview=false) {
    const {symbols,parameters}=parametersInput(data);
    const parser=new LogicParser(data.formula,symbols),node=parser.parse();
    const formula=logicTex(node),projected=logicTex(node,true);
    const base={formula,projected,parameters};
    if (preview) return base;
    for (const atom of parser.atoms) atom.set=relationSet(atom.p,atom.comparison);
    const critical=unique(parser.atoms.flatMap(atom=>roots(atom.p)??[]));
    const set=solveLogic(node),result=regionTex(set);
    const steps=[
      {title:'Parse the graph formula',text:'The input is a relation in x and y with fixed real algebraic parameters. Logical connectives retain their stated precedence.',latex:`\\Phi(x,y)\\;:\\;${formula}`},
      {title:'Check the supported formula class',text:'Comparisons use polynomials with constant divisors. After y = 0, each comparison has degree at most two in x. Single-valuedness of the graph is not certified.',latex:'x\\in\\mathbb{R},\\qquad y\\in\\mathbb{R}'},
      {title:'Set the output to zero',text:'Substitute y = 0 throughout the formula. Input restrictions remain part of the logical formula.',latex:`\\Phi(x,0)\\;\\equiv\\;${projected}`},
      {title:'Compute critical points',text:'Compute the exact real zeros of the comparison polynomials. These points partition the real line into points and open intervals.',latex:`B=${setTex(critical)}`},
      {title:'Combine comparison solution sets',text:'Polynomial signs determine each comparison set. AND is intersection, OR is union, and NOT is complement in the real line.',latex:parser.atoms.length?`\\begin{aligned}${parser.atoms.map((atom,i)=>`S_{${i+1}}&=${regionTex(atom.set)}`).join('\\\\')}\\end{aligned}`:logicTex(node,true)},
      {title:'Return the zero fiber',text:'The result contains exactly the real x satisfying the graph formula at y = 0. If the relation defines a mapping, this is its zero set.',latex:`Z=\\{x\\in\\mathbb{R}:\\Phi(x,0)\\}=${result}`},
    ];
    const finite=set.every(d=>d.lo!==null && d.hi!==null && compare(d.lo,d.hi)===0);
    return {...base,steps,result,empty:!set.length,finite,graph_certified:false,approximations:finite?set.map(d=>({exact:d.lo.tex,decimal:approximate(d.lo)})):[]};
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
