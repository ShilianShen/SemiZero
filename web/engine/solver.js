/* First-order input parser and compact exact interval formatter.
 * The WebAssembly CAD worker is authoritative for quantifier elimination.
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
  const symbolicCache=new Map();
  let symbolicCacheBytes=0;
  function symbolic(expression) {
    if(symbolicCache.has(expression)) {
      const cached=symbolicCache.get(expression);
      symbolicCache.delete(expression);symbolicCache.set(expression,cached);
      return cached.value;
    }
    const value=Algebrite.run(expression),bytes=2*(expression.length+value.length);
    if(bytes<=524288 && !/Stop:|Error|undefined|NaN|Infinity|1\/0/.test(value)) {
      while(symbolicCache.size>=256 || symbolicCacheBytes+bytes>524288) {
        const oldest=symbolicCache.keys().next().value;
        symbolicCacheBytes-=symbolicCache.get(oldest).bytes;symbolicCache.delete(oldest);
      }
      symbolicCache.set(expression,{value,bytes});symbolicCacheBytes+=bytes;
    }
    return value;
  }
  function constant(source, tree) {
    // These expressions contain exact numeric constants only. Cache strings,
    // keeping each caller's algebraic dependency tree and its certificates.
    const s = symbolic(`simplify(${source})`);
    if (/Stop:|Error|undefined|NaN|Infinity|1\/0/.test(s)) fail('Symbolic simplification failed. Simplify the expression.');
    if (s.length > 4000) fail('The expression is too complex. Simplify it and try again.');
    const q = /^(-?\d+)(?:\/(\d+))?$/.exec(s);
    if (q) tree = {op:'q', n:BigInt(q[1]), d:BigInt(q[2] || 1)};
    return {s, tree, tex:symbolic(`printlatex(${s})`)};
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

  // Canonicalize complete numeric subscripts before either expression tokenizer.
  // A suffix after a closing brace is invalid rather than another part of the index.
  const normalizeSubscripts = source => source.replace(/\b([A-Za-z][A-Za-z_]*?)_\{(\d+)\}(?![A-Za-z0-9_{}])/g,'$1_$2');
  class Parser {
    constructor(source,symbols) {
      if (typeof source!=='string' || source.length>600) fail('The expression must be text with at most 600 characters.');
      source=normalizeSubscripts(source.trim()); this.tokens=[];
      while (source) {
        const m=/^\s*(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9_]*|\*\*|[+*/^()\-])/.exec(source);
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
        const arg=this.add();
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
  const parse = (source,symbols) => { const p=new Parser(source,symbols); return {value:p.parse(),exclusions:p.exclusions}; };
  function domainTex(d) {
    if (d.empty) return '\\varnothing';
    if (d.lo===null && d.hi===null) return '\\mathbb{R}';
    if (d.lo!==null && d.hi!==null && compare(d.lo,d.hi)===0) return setTex([d.lo]);
    return `\\left${d.lc?'[':'('}${d.lo===null?'-\\infty':d.lo.tex},\\;${d.hi===null?'\\infty':d.hi.tex}\\right${d.hc?']':')'}`;
  }
  const setTex = roots => roots.length ? `\\left\\{${roots.map(r=>r.tex).join(',\\;')}\\right\\}` : '\\varnothing';
  function unique(roots) { return roots.sort(compare).filter((r,i,a)=>!i || compare(r,a[i-1])!==0); }
  function roots(p) {
    if (p.length>3) fail('Each comparison polynomial must have degree at most two.');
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
  function parametersInput(data) {
    const symbols=new Map(),parameters=[];
    const source=data.parameters??'';
    if (typeof source!=='string' || source.length>1200) fail('Parameter definitions are too long.');
    const lines=source.split('\n').map(s=>s.trim()).filter(Boolean);
    if (lines.length>6) fail('This version supports at most 6 parameters.');
    for (const line of lines) {
      const match=/^([A-Za-z][A-Za-z0-9_]{0,23})\s*=\s*(.+)$/.exec(normalizeSubscripts(line));
      if (!match) fail('Define one parameter per line, such as a = sqrt(2).');
      const [,name,value]=match;
      if (symbols.has(name) || ['sqrt','and','or','not','true','false','exists','forall'].includes(name)) fail('Parameter name {name} is duplicated or reserved.',{name});
      const c=scalarValue(parse(value,symbols).value);
      symbols.set(name,scalar(c));parameters.push({name,latexName:nameTex(name),latex:c.tex});
    }
    return {symbols,parameters};
  }
  // Sparse multivariate polynomials use sorted variable identities as monomials.
  // Bound identities are fresh even when quantifiers reuse the same name.
  const pc = c => new Map(c.s==='0'?[]:[['',c]]);
  function padd(a,b,subtract=false) {
    const out=new Map(a);
    for (const [key,c] of b) {
      const value=op(subtract?'-':'+',out.get(key)||ZERO,c);
      if (sign(value)) out.set(key,value); else out.delete(key);
    }
    return out;
  }
  function pmul(a,b) {
    const out=new Map();
    for (const [ka,ca] of a) for (const [kb,cb] of b) {
      const ids=[...ka.split(' ').filter(Boolean),...kb.split(' ').filter(Boolean)].sort();
      if (ids.length>32) fail('An intermediate polynomial has excessive degree. Simplify the expression.');
      const key=ids.join(' '),value=op('+',out.get(key)||ZERO,op('*',ca,cb));
      if (sign(value)) out.set(key,value); else out.delete(key);
      if (out.size>512) fail('The expanded polynomial has too many terms (at most 512).');
    }
    return out;
  }
  const pconstant = p => p.size===0 || (p.size===1 && p.has(''));
  const pvalue = p => p.get('')||ZERO;
  const reserved = new Set(['sqrt','and','or','not','true','false','exists','forall']);
  const nameTex = name => {
    const literal = value => value.length===1 ? value : `\\mathrm{${value.replaceAll('_','\\_')}}`;
    const indexed=/^(.+)_(\d+)$/.exec(name);
    return indexed ? `${literal(indexed[1])}_{${indexed[2]}}` : literal(name);
  };
  class FirstOrderParser {
    constructor(source,symbols) {
      if (typeof source!=='string' || !source.trim() || source.length>2400) fail('Enter a first-order formula with at most 2400 characters.');
      source=normalizeSubscripts(source).replaceAll('≥','>=').replaceAll('≤','<=').replaceAll('≠','!=').replaceAll('∧',' and ').replaceAll('∨',' or ').replaceAll('¬',' not ').replaceAll('∀',' forall ').replaceAll('∃',' exists ').replaceAll('→',' -> ').replaceAll('↔',' <-> ').trim();
      this.tokens=[];
      while (source) {
        const match=/^\s*(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9_]*|<->|->|=>|<=|>=|!=|==|&&|\|\||\*\*|[,:=<>!+*/^()\-])/.exec(source);
        if (!match) fail('Invalid first-order syntax. Use polynomial comparisons, logical connectives, and real quantifiers.');
        this.tokens.push(match[1]==='=>'?'->':match[1]);source=source.slice(match[0].length);
      }
      if (this.tokens.length>400) fail('The formula is too complex (at most 400 tokens).');
      this.i=0;this.symbols=symbols;this.atoms=[];this.variables=[];this.free=new Map();this.scope=new Map();
    }
    peek() {return this.tokens[this.i];}
    take(token) {if (this.peek()===token) {this.i++;return true;} return false;}
    expect(token) {if (!this.take(token)) fail('Expected {token} in the formula.',{token});}
    variable(name,bound=false) {
      if (!/^[A-Za-z]+(?:_[A-Za-z0-9_]+)?$/.test(name)) fail('Variable name {name} is invalid. Write numeric subscripts with an underscore, such as y_2.',{name});
      if (this.variables.length>=8) fail('This version supports at most 8 variable bindings.');
      const variable={id:`v${this.variables.length}`,name,bound};this.variables.push(variable);return variable;
    }
    parse() {
      const node=this.iff();
      if (this.i!==this.tokens.length) fail('Invalid first-order syntax. Use polynomial comparisons, logical connectives, and real quantifiers.');
      return node;
    }
    iff() {let node=this.implies();while(this.take('<->')) node={kind:'iff',a:node,b:this.implies()};return node;}
    implies() {const node=this.or();return this.take('->')?{kind:'implies',a:node,b:this.implies()}:node;}
    or() {let node=this.and();while(['or','||'].includes(this.peek())) {this.i++;node={kind:'or',a:node,b:this.and()};}return node;}
    and() {let node=this.not();while(['and','&&'].includes(this.peek())) {this.i++;node={kind:'and',a:node,b:this.not()};}return node;}
    not() {
      if (['not','!'].includes(this.peek())) {this.i++;return {kind:'not',a:this.not()};}
      if (['exists','forall'].includes(this.peek())) return this.quantifier();
      return this.primary();
    }
    quantifier() {
      const kind=this.tokens[this.i++],bindings=[],saved=new Map(this.scope),names=new Set();
      do {
        const name=this.tokens[this.i++];
        if (!name || !/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(name) || reserved.has(name) || this.symbols.has(name) || names.has(name)) fail('A quantified variable must be a distinct identifier, not a parameter or reserved word.');
        names.add(name);const variable=this.variable(name,true);bindings.push(variable);this.scope.set(name,variable);
      } while (this.take(','));
      if (!this.take(':') && this.peek()!=='(') fail('Write quantifiers as exists x: (...) or forall x: (...).');
      // The body extends to the end of the current parenthesized formula.
      let node=this.iff();this.scope=saved;
      for (const variable of bindings.reverse()) node={kind,variable,a:node};
      return node;
    }
    primary() {
      if (['true','false'].includes(this.peek())) return {kind:this.tokens[this.i++]};
      if (this.peek()==='(') {
        const saved={i:this.i,count:this.atoms.length,variables:this.variables.slice(),free:new Map(this.free),scope:new Map(this.scope)};
        try {this.i++;const node=this.iff();this.expect(')');return node;}
        catch {this.i=saved.i;this.atoms.length=saved.count;this.variables=saved.variables;this.free=saved.free;this.scope=saved.scope;}
      }
      let left=this.sum(),node=null;
      if (!['=','==','!=','<','<=','>','>='].includes(this.peek())) fail('Each condition must compare two expressions, for example x^2 - a = 0.');
      while (['=','==','!=','<','<=','>','>='].includes(this.peek())) {
        const comparison=this.tokens[this.i++],right=this.sum();
        if (this.atoms.length>=32) fail('The formula contains too many comparisons (at most 32).');
        const atom={kind:'atom',comparison,p:padd(left,right,true)};this.atoms.push(atom);
        node=node?{kind:'and',a:node,b:atom}:atom;left=right;
      }
      return node;
    }
    sum() {let p=this.product();while(['+','-'].includes(this.peek())) {const token=this.tokens[this.i++];p=padd(p,this.product(),token==='-');}return p;}
    product() {
      let p=this.unary();
      while(['*','/'].includes(this.peek())) {
        const token=this.tokens[this.i++],q=this.unary();
        if (token==='/') {
          if (!pconstant(q)) fail('Divisors must be nonzero constants. Rewrite variable divisions using polynomial relations.');
          p=pmul(p,pc(op('/',ONE,pvalue(q))));
        } else p=pmul(p,q);
      }
      return p;
    }
    unary() {
      if (this.take('+')) return this.unary();
      if (this.take('-')) return pmul(pc(neg(ONE)),this.unary());
      let p=this.term();
      if (['^','**'].includes(this.peek())) {
        this.i++;const exponent=this.unary();
        if (!pconstant(exponent) || !/^-?\d+$/.test(pvalue(exponent).s) || Math.abs(Number(pvalue(exponent).s))>32) fail('Formula terms support integer powers from -32 to 32. Negative powers require constant bases.');
        const n=Number(pvalue(exponent).s);
        if (n<0) {
          if (!pconstant(p)) fail('Formula comparisons require nonnegative integer powers of variables.');
          p=pc(op('/',ONE,pvalue(p)));
        }
        let out=pc(ONE);for(let i=0;i<Math.abs(n);i++) out=pmul(out,p);p=out;
      }
      return p;
    }
    term() {
      const token=this.tokens[this.i++];
      if (token==='(') {const p=this.sum();this.expect(')');return p;}
      if (token==='sqrt') {
        this.expect('(');const p=this.sum();this.expect(')');
        if (!pconstant(p)) fail('Square roots in terms must be constants. Express variable roots with quantified polynomial relations.');
        return pc(sqrt(pvalue(p)));
      }
      if (token && /^\d+(?:\.\d+)?$/.test(token)) return pc(scalarValue(parse(token,this.symbols).value));
      if (!token || !/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(token) || reserved.has(token)) fail('Expected a polynomial term. Use explicit * for multiplication.');
      if (this.peek()==='(') fail('Named functions other than constant sqrt are outside the real closed field input language.');
      if (this.symbols.has(token)) return pc(scalarValue(this.symbols.get(token)));
      let variable=this.scope.get(token)||this.free.get(token);
      if (!variable) {variable=this.variable(token);this.free.set(token,variable);}
      return new Map([[variable.id,ONE]]);
    }
  }
  function multivariateTex(p,variables) {
    let text='';
    for(const [key,c] of p) {
      const s=sign(c),ids=key.split(' ').filter(Boolean),counts=new Map();
      ids.forEach(id=>counts.set(id,(counts.get(id)||0)+1));
      const monomial=Array.from(counts,([id,n])=>nameTex(variables.find(v=>v.id===id).name)+(n>1?`^{${n}}`:'')).join('\\,');
      const absolute=s<0?neg(c):c;
      text+=(s<0?'-':text?'+':'')+(monomial?(absolute.s==='1'?'':`\\left(${absolute.tex}\\right)`)+monomial:absolute.tex);
    }
    return text||'0';
  }
  function formulaTex(node,variables) {
    if (node.kind==='true' || node.kind==='false') return node.kind==='true'?'\\top':'\\bot';
    if (node.kind==='atom') return `${multivariateTex(node.p,variables)} ${{'=':'=','==':'=','!=':'\\ne','<':'<','<=':'\\le','>':'>','>=':'\\ge'}[node.comparison]} 0`;
    if (node.kind==='not') return `\\neg\\left(${formulaTex(node.a,variables)}\\right)`;
    if (node.kind==='exists' || node.kind==='forall') return `\\${node.kind} ${nameTex(node.variable.name)}\\in\\mathbb R:\\;\\left(${formulaTex(node.a,variables)}\\right)`;
    const connective={and:'\\land',or:'\\lor',implies:'\\implies',iff:'\\iff'}[node.kind];
    return `\\left(${formulaTex(node.a,variables)}\\right)${connective}\\left(${formulaTex(node.b,variables)}\\right)`;
  }
  function compactFormulaTex(node,variables) {
    const relations={'=':'=','==':'=','!=':'\\ne','<':'<','<=':'\\le','>':'>','>=':'\\ge'};
    function comparison(atom) {
      if(atom.kind!=='atom' || pconstant(atom.p)) return null;
      let polynomial=new Map(atom.p),bound=neg(pvalue(atom.p)),relation=atom.comparison;
      polynomial.delete('');
      const ordered=Array.from(polynomial).sort(([a],[b])=>a.localeCompare(b));
      // Normalize the sign so reversed comparisons can share a polynomial.
      if(sign(ordered[0][1])<0) {
        polynomial=new Map(Array.from(polynomial,([key,c])=>[key,neg(c)]));
        bound=neg(bound);
        relation={'<':'>','<=':'>=','>':'<','>=':'<='}[relation]||relation;
      }
      const key=JSON.stringify(Array.from(polynomial,([key,c])=>[key,c.s]).sort(([a],[b])=>a.localeCompare(b)));
      return {key,polynomial,bound,relation};
    }
    const atomTex=atom=>`${multivariateTex(atom.polynomial,variables)} ${relations[atom.relation]} ${atom.bound.tex}`;
    if(node.kind==='atom') {
      const atom=comparison(node);
      return atom?atomTex(atom):formulaTex(node,variables);
    }
    if(node.kind==='and') {
      const nodes=[],used=new Set(),parts=[];
      const flatten=current=>{if(current.kind==='and') {flatten(current.a);flatten(current.b);}else nodes.push(current);};
      flatten(node);
      const atoms=nodes.map(comparison);
      for(let i=0;i<nodes.length;i++) {
        if(used.has(i)) continue;
        const atom=atoms[i],lower=atom&&['>','>='].includes(atom.relation),upper=atom&&['<','<='].includes(atom.relation);
        const match=lower||upper?atoms.findIndex((other,j)=>j>i&&!used.has(j)&&other?.key===atom.key&&(lower?['<','<=']:['>','>=']).includes(other.relation)):-1;
        if(match<0) {parts.push(compactFormulaTex(nodes[i],variables));continue;}
        used.add(match);
        const lo=lower?atom:atoms[match],hi=upper?atom:atoms[match];
        parts.push(`${lo.bound.tex} ${lo.relation==='>'?'<':'\\le'} ${multivariateTex(atom.polynomial,variables)} ${relations[hi.relation]} ${hi.bound.tex}`);
      }
      return parts.length===1?parts[0]:parts.map(part=>`\\left(${part}\\right)`).join('\\land');
    }
    if(node.kind==='not') return `\\neg\\left(${compactFormulaTex(node.a,variables)}\\right)`;
    if(node.kind==='true'||node.kind==='false') return formulaTex(node,variables);
    const connective={or:'\\lor',implies:'\\implies',iff:'\\iff'}[node.kind];
    return `\\left(${compactFormulaTex(node.a,variables)}\\right)${connective}\\left(${compactFormulaTex(node.b,variables)}\\right)`;
  }
  function cellPartition(points) {
    const cells=[];
    for(let i=0;i<=points.length;i++) {
      const lo=points[i-1]??null,hi=points[i]??null;
      cells.push({lo,hi,lc:false,hc:false});
      if (hi!==null) cells.push({lo:hi,hi,lc:true,hc:true});
    }
    return cells;
  }
  function cellSample(cell) {
    const {lo,hi}=cell;
    if (lo!==null && hi!==null && compare(lo,hi)===0) return lo;
    return lo===null?(hi===null?ZERO:op('-',hi,ONE)):(hi===null?op('+',lo,ONE):op('/',op('+',lo,hi),number('2')));
  }
  function mergeBoxes(boxes,dimensions) {
    let previous;
    do {
      previous=boxes.length;
      for(let axis=0;axis<dimensions;axis++) {
        const groups=new Map();
        for(const box of boxes) {
          const key=JSON.stringify(box.filter((_,i)=>i!==axis).map(c=>[c.lo?.s??null,c.hi?.s??null,c.lc,c.hc]));
          if(!groups.has(key)) groups.set(key,{box,intervals:[]});
          groups.get(key).intervals.push(box[axis]);
        }
        boxes=Array.from(groups.values()).flatMap(({box,intervals})=>union(intervals).map(interval=>box.map((c,i)=>i===axis?interval:c)));
      }
    } while(boxes.length<previous);
    return boxes;
  }
  // Quadratic radicals enumerate every root. Strict rational brackets separate
  // those roots; certified interval bounds, rather than decimals, decide gaps.
  function isolateRoots(points) {
    for(const bits of [4,8,16,32,64,128,256,512,1024,2048]) {
      const scale=1n<<BigInt(bits);
      let bounds;
      try {
        bounds=points.map(root=>{
          const [lo,hi]=interval(root.tree,bits,new WeakMap());
          return {root,lo:lo-1n,hi:hi+1n};
        });
      } catch(error) {if(error instanceof RangeError) continue;throw error;}
      if (bounds.some((bound,i)=>i && bounds[i-1].hi>=bound.lo)) continue;
      return bounds.map(({root,lo,hi})=>({root,lower:number(`${lo}/${scale}`),upper:number(`${hi}/${scale}`)}));
    }
    fail('The real roots could not be separated by certified rational intervals. Simplify the formula.');
  }
  function coordinateCondition(cell,variable) {
    const x=nameTex(variable.name),{lo,hi,lc,hc}=cell;
    if(lo!==null && hi!==null && compare(lo,hi)===0) return `${x}=${lo.tex}`;
    if(lo!==null && hi!==null) return `${lo.tex} ${lc?'\\le':'<'} ${x} ${hc?'\\le':'<'} ${hi.tex}`;
    const conditions=[];
    if(lo!==null) conditions.push(`${x}${lc?'\\ge': '>'}${lo.tex}`);
    if(hi!==null) conditions.push(`${x}${hc?'\\le': '<'}${hi.tex}`);
    return conditions[0]||'\\top';
  }
  function quantifierFreeFormula(boxes,free,truth) {
    if(!free.length) return truth?'\\top':'\\bot';
    if(!boxes.length) return '\\bot';
    const terms=boxes.map(box=>{
      const conditions=box.map((cell,i)=>coordinateCondition(cell,free[i])).filter(c=>c!=='\\top');
      return conditions.length>1?conditions.map(c=>`\\left(${c}\\right)`).join('\\land'):conditions[0]||'\\top';
    });
    if(terms.includes('\\top')) return '\\top';
    return terms.length===1?terms[0]:terms.map(c=>`\\left(${c}\\right)`).join('\\lor');
  }
  // The descent lives inside the projection node. Lifting and the new stack's
  // isolation follow that node as siblings when the recursion returns.
  function recursiveWorkflowSteps(phases,variables) {
    const [extract,projection,isolation,lifting,truth,elimination]=phases;
    const pending='This stage has not been reached.';
    const dimension=variables.length;
    const projectionAt=level=>projection.details.find(detail=>detail.dimension===level);
    function build(level) {
      if(!level) return [];
      const variable=variables[level-1].name;
      const coordinates=variables.slice(0,level).map(v=>v.name).join(', ');
      const isolate={kind:'isolation',dimension:level,title:'Root isolation and cell construction: ({coordinates})',params:{coordinates},state:'pending',details:[],text:'',latex:''};
      const rootDetails=isolation.details.filter(detail=>detail.dimension===level);
      const cellDetails=lifting.details.filter(detail=>detail.dimension===level);
      isolate.details=[...rootDetails,...cellDetails];
      if(level===1) return [isolate];
      return [
        {kind:'projection',dimension:level,title:'Projection with respect to {variable}',params:{variable},state:'pending',text:'',latex:'',details:[projectionAt(level),projectionAt(level-1)].filter(Boolean),children:build(level-1)},
        {kind:'lifting',dimension:level,title:'Lifting in {variable}',params:{variable},state:'pending',text:'',latex:`\\mathcal D_{${level}}=\\mathcal D_{${level-1}}\\times\\mathcal C_{${level}}`,details:[]},
        isolate,
      ];
    }
    const tree=build(dimension),ordered=[];
    function visit(nodes) {for(const node of nodes) {ordered.push(node);visit(node.children||[]);}}
    visit(tree);
    // Keep unsupported operations and their descendants visibly unevaluated.
    let blocked=false;
    for(const node of ordered) {
      const phase=node.kind==='projection'?projection:node.kind==='lifting'?lifting:isolation;
      if(blocked || phase.state==='pending') {
        node.state='pending';node.text=pending;node.details=[];node.latex='';continue;
      }
      if(phase.state==='blocked') {
        node.state='blocked';node.text=phase.text;node.details=[];node.latex='';blocked=true;continue;
      }
      node.state='done';
    }
    const state=!dimension?'skipped':ordered.some(n=>n.state==='blocked')?'blocked':ordered.every(n=>n.state==='done')?'done':'pending';
    return [extract,{
      title:'Cylindrical algebraic decomposition',
      text:dimension?'Projection opens a nested recursive call. After the lowest coordinate is isolated, restore one variable at a time and isolate the resulting cells. This implementation supports separable quadratic comparisons only.':'The formula has no variables. No coordinate decomposition is needed.',
      state,latex:variables.slice().reverse().map(v=>nameTex(v.name)).join('\\;\\to\\;')||'\\mathbb R^0',details:[],tree,
    },truth,elimination];
  }
  function formatSeparable(data,preview=false) {
    const {symbols,parameters}=parametersInput(data),parser=new FirstOrderParser(data.formula,symbols),node=parser.parse();
    const free=Array.from(parser.free.values()),variables=[...free,...parser.variables.filter(v=>v.bound)],formula=formulaTex(node,variables);
    const signature=free.length?`\\Phi(${free.map(v=>nameTex(v.name)).join(',')})`:'\\Phi';
    const space=free.length===1?'\\mathbb R':`\\mathbb R^{${free.length}}`;
    const tuple=free.length===1?nameTex(free[0].name):`(${free.map(v=>nameTex(v.name)).join(',')})`;
    const definition=free.length?`\\left\\{${tuple}\\in ${space}: ${formula}\\right\\}`:signature;
    const base={formula,normalized:formula,parameters,signature,freeVariables:free.map(v=>v.name),boundVariables:variables.filter(v=>v.bound).map(v=>v.name),resultLabel:free.length?'S':signature};
    if (preview) return base;
    const titles=['Polynomial extraction','Successive projection','Real-root isolation','Successive lifting','Truth evaluation','Quantifier elimination'];
    const steps=titles.map(title=>({title,text:'This stage has not been reached.',state:'pending',latex:'\\cdots',details:[]}));
    const complete=(index,text,latex,details=[],state='done')=>{steps[index]={title:titles[index],text,latex,details,state};};
    complete(0,'Express fixed algebraic parameters exactly and normalize each atomic relation as a polynomial comparison with zero. Preserve logical connectives and quantifier scope.',`${signature}\\;:\\;${formula}`,parser.atoms.map((atom,i)=>({latex:`p_{${i+1}}=${multivariateTex(atom.p,variables)}`})));
    const deferred=(index,reason)=>{
      complete(index,reason,free.length?definition:`${signature}\\;:\\;${formula}`,[],'blocked');
      return {...base,computed:false,reason,steps:recursiveWorkflowSteps(steps,variables),result:free.length?definition:'\\mathord{?}',empty:null,finite:null,truth:null,quantifierFree:null,approximations:[]};
    };
    const boundaries=new Map(variables.map(v=>[v.id,[]]));
    for(const atom of parser.atoms) {
      const ids=new Set(Array.from(atom.p.keys()).flatMap(key=>key.split(' ').filter(Boolean)));
      if (ids.size>1) return deferred(1,'The formula is valid. Coupled polynomial comparisons require a general quantifier elimination algorithm, which is not implemented.');
      atom.variable=Array.from(ids)[0];
      atom.degree=Math.max(0,...Array.from(atom.p.keys(),key=>key?key.split(' ').length:0));
    }
    const indices=atoms=>atoms.length?`\\left\\{${atoms.map(atom=>`p_{${parser.atoms.indexOf(atom)+1}}`).join(',')}\\right\\}`:'\\varnothing';
    const nonconstant=parser.atoms.filter(atom=>atom.variable);
    const projection=[];
    for(let level=variables.length;level>=1;level--) {
      const retained=new Set(variables.slice(0,level).map(v=>v.id));
      projection.push({dimension:level,latex:`P_{${level}}=${indices(nonconstant.filter(atom=>retained.has(atom.variable)))}`});
    }
    const order=variables.map((v,i)=>`u_{${i+1}}:${nameTex(v.name)}`).join(',\\quad ')||'P_0=\\varnothing';
    complete(1,'In the separable case, removing a coordinate leaves the polynomials in the remaining coordinates. No mixed-variable projection factors are needed. General CAD projection is not implemented.',order,projection,variables.length>1?'done':'skipped');
    if(parser.atoms.some(atom=>atom.degree>2)) return deferred(2,'The formula is valid. Computing comparison polynomials of degree above two is not implemented.');
    for(const atom of parser.atoms) {
      atom.coefficients=Array(atom.degree+1).fill(ZERO);
      for(const [key,c] of atom.p) atom.coefficients[key?key.split(' ').length:0]=c;
      if(atom.variable) boundaries.get(atom.variable).push(...(roots(atom.coefficients)||[]));
    }
    const points=new Map(Array.from(boundaries,([id,roots])=>[id,unique(roots)]));
    const isolated=new Map(Array.from(points,([id,roots])=>[id,isolateRoots(roots)]));
    base.rootIsolations=variables.map(v=>({variable:v.name,id:v.id,roots:isolated.get(v.id).map(({root,lower,upper})=>({exact:root.tex,lower:lower.s,upper:upper.s}))}));
    complete(2,'For the supported linear and quadratic polynomials, enumerate exact real roots. Certified rational bounds give disjoint intervals, each containing exactly one distinct root.',`B=\\bigcup_i B_i`,variables.flatMap((v,i)=>[
      {dimension:i+1,latex:`B_{${i+1}}=${setTex(points.get(v.id))}`},
      ...isolated.get(v.id).map(({root,lower,upper},j)=>({dimension:i+1,latex:`r_{${i+1},${j+1}}=${root.tex}\\in\\left(${lower.tex},\\;${upper.tex}\\right)`})),
    ]));
    const cells=new Map(Array.from(points,([id,roots])=>[id,cellPartition(roots)]));
    if (Array.from(cells.values()).reduce((n,c)=>n*c.length,1)>4096) return deferred(3,'The formula is valid. Its cell decomposition exceeds the current limit of 4096 cells.');
    let count=1;
    complete(3,'Starting from the lowest coordinate, form stacks of point and interval cells and choose exact sample points. Separable polynomials have the same roots over every lower cell, so lifting uses Cartesian products.',order,variables.map((v,i)=>{
      const coordinate=cells.get(v.id);count*=coordinate.length;
      return {dimension:i+1,latex:`\\begin{aligned}${coordinate.map((cell,j)=>`C_{${i+1},${j+1}}&=${domainTex(cell)},\\quad s_{${i+1},${j+1}}=${cellSample(cell).tex}`).join('\\\\')}\\\\N_{${i+1}}&=${count}\\end{aligned}`};
    }));
    for(const atom of parser.atoms) {
      atom.values=atom.variable?cells.get(atom.variable).map(c=>accepts(atom.comparison,sign(evaluatePolynomial(atom.coefficients,cellSample(c))))):[accepts(atom.comparison,sign(atom.coefficients[0]))];
    }
    base.truthTables=parser.atoms.map((atom,i)=>({polynomial:i+1,coordinate:atom.variable?variables.findIndex(v=>v.id===atom.variable)+1:null,values:atom.values}));
    complete(4,'Determine each comparison on its coordinate cells using exact polynomial signs. Truth vectors follow the cell order from lifting; constant comparisons have one truth value.',`T_i(j)=[p_i(s_j)\\mathrel{\\square_i}0]`,parser.atoms.map((atom,i)=>({latex:`T_{${i+1}}${atom.variable?`(C_{${variables.findIndex(v=>v.id===atom.variable)+1},j})`:''}=\\left(${atom.values.map(value=>value?'\\top':'\\bot').join(',')}\\right)`})));
    const environment=new Map();
    function evaluate(node) {
      if(node.kind==='true' || node.kind==='false') return node.kind==='true';
      if(node.kind==='atom') return node.values[node.variable?environment.get(node.variable):0];
      if(node.kind==='not') return !evaluate(node.a);
      if(node.kind==='and') return evaluate(node.a)&&evaluate(node.b);
      if(node.kind==='or') return evaluate(node.a)||evaluate(node.b);
      if(node.kind==='implies') return !evaluate(node.a)||evaluate(node.b);
      if(node.kind==='iff') return evaluate(node.a)===evaluate(node.b);
      const existential=node.kind==='exists';
      for(let i=0;i<cells.get(node.variable.id).length;i++) {environment.set(node.variable.id,i);if(evaluate(node.a)===existential) return existential;}
      return !existential;
    }
    const accepted=[];
    function enumerate(i,box) {
      if(i===free.length) {if(evaluate(node)) accepted.push(box.slice());return;}
      const variable=free[i];cells.get(variable.id).forEach((cell,index)=>{environment.set(variable.id,index);box.push(cell);enumerate(i+1,box);box.pop();});
    }
    enumerate(0,[]);
    const truth=free.length?null:accepted.length>0;
    const set=free.length===1?union(...accepted.map(box=>[box[0]])):null;
    const boxes=free.length===1?set.map(cell=>[cell]):free.length>1?mergeBoxes(accepted,free.length):accepted;
    if (boxes.length>128) return deferred(5,'The formula is valid. The explicit result exceeds the current display limit of 128 cells.');
    const result=!free.length?(truth?'\\top':'\\bot'):set?regionTex(set):!accepted.length?'\\varnothing':accepted.length===free.reduce((n,v)=>n*cells.get(v.id).length,1)?space:boxes.map(box=>box.map(c=>domainTex(c)).join('\\times')).join('\\,\\cup\\,');
    const quantifierFree=quantifierFreeFormula(boxes,free,truth);
    complete(5,base.boundVariables.length?'Evaluate Boolean structure and propagate quantified truth from inner scopes outward. EXISTS uses disjunction and FORALL uses conjunction across each stack. Describe the remaining true cells by an equivalent quantifier-free formula.':'The input is quantifier-free. Evaluate its Boolean structure and combine the satisfying cells into a formula defining the solution set.',`${signature}\\;\\iff\\;${quantifierFree}`,[{latex:`${base.resultLabel}=${result}`}]);
    const singleton=d=>d.lo!==null&&d.hi!==null&&compare(d.lo,d.hi)===0;
    const finite=free.length===1?set.every(singleton):free.length>1&&accepted.every(box=>box.every(singleton));
    return {...base,computed:true,steps:recursiveWorkflowSteps(steps,variables),result,quantifierFree,truth,empty:free.length?!accepted.length:null,finite,approximations:finite&&set?set.map(d=>({exact:d.lo.tex,decimal:approximate(d.lo)})):[]};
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
  function cadInput(data) {
    const {symbols,parameters}=parametersInput(data),parser=new FirstOrderParser(data.formula,symbols),node=parser.parse();
    const variables=[...parser.free.values(),...parser.variables.filter(v=>v.bound)],free=Array.from(parser.free.values());
    const mapping=Object.fromEntries(variables.map(v=>[`sz${v.id}`,{name:v.name,latex:nameTex(v.name),kind:v.bound?'bound':'free'}]));
    const term=(operator,...args)=>`(${operator} ${args.join(' ')})`;
    const times=(a,b)=>a==='0'||b==='0'?'0':a==='1'?b:b==='1'?a:term('times',a,b);
    const plus=(a,b)=>a==='0'?b:b==='0'?a:term('plus',a,b);
    const defs=[],auxiliary=[],memo=new WeakMap();
    function fraction(tree) {
      if(memo.has(tree)) return memo.get(tree);
      let result;
      if(tree.op==='q') result={n:String(tree.n),d:String(tree.d)};
      else {
        const a=fraction(tree.a);
        if(tree.op==='sqrt') {
          const name=`szc${auxiliary.length}`;
          auxiliary.push(name);mapping[name]={name:`c${auxiliary.length}`,latex:`c_{${auxiliary.length}}`,kind:'parameter'};
          defs.push(term('equal',term('difference',times(term('expt',name,'2'),a.d),a.n),'0'),term('geq',name,'0'));
          if(a.d!=='1') defs.push(term('neq',a.d,'0'));
          result={n:name,d:'1'};
        } else {
          const b=fraction(tree.b);
          if(tree.op==='+') result={n:plus(times(a.n,b.d),times(b.n,a.d)),d:times(a.d,b.d)};
          if(tree.op==='-') result={n:term('difference',times(a.n,b.d),times(b.n,a.d)),d:times(a.d,b.d)};
          if(tree.op==='*') result={n:times(a.n,b.n),d:times(a.d,b.d)};
          if(tree.op==='/') {
            defs.push(term('neq',b.n,'0'));
            result={n:times(a.n,b.d),d:times(a.d,b.n)};
          }
        }
      }
      memo.set(tree,result);return result;
    }
    const formattingConstants=new WeakMap();
    function formattingConstant(tree) {
      if(formattingConstants.has(tree)) return formattingConstants.get(tree);
      const value=tree.op==='q'?(tree.d===1n?String(tree.n):term('quotient',String(tree.n),String(tree.d))):
        tree.op==='sqrt'?term('sqrt',formattingConstant(tree.a)):
        term({'+':'plus','-':'difference','*':'times','/':'quotient'}[tree.op],formattingConstant(tree.a),formattingConstant(tree.b));
      if(value.length>8192) throw new RangeError('The optional formatting expression is too large.');
      formattingConstants.set(tree,value);return value;
    }
    function polynomial(p,formatting=false) {
      if(formatting) {
        let result='0';
        for(const [key,c] of p) {
          const monomial=key.split(' ').filter(Boolean).reduce((a,id)=>times(a,`sz${id}`),'1');
          result=plus(result,times(formattingConstant(c.tree),monomial));
          if(result.length>32768) throw new RangeError('The optional formatting expression is too large.');
        }
        return result;
      }
      let result={n:'0',d:'1'};
      for(const [key,c] of p) {
        const coefficient=fraction(c.tree);
        const monomial=key.split(' ').filter(Boolean).reduce((a,id)=>times(a,`sz${id}`),'1');
        result={n:plus(times(result.n,coefficient.d),times(times(coefficient.n,monomial),result.d)),d:times(result.d,coefficient.d)};
      }
      // p=N/D has the sign of N*D, since D^2 is positive on the constant guards.
      if(result.d!=='1') defs.push(term('neq',result.d,'0'));
      return times(result.n,result.d);
    }
    function formula(current,formatting=false) {
      if(current.kind==='true'||current.kind==='false') return current.kind;
      if(current.kind==='atom') return term({'=':'equal','==':'equal','!=':'neq','>':'greaterp','>=':'geq','<':'lessp','<=':'leq'}[current.comparison],polynomial(current.p,formatting),'0');
      if(current.kind==='not') return term('not',formula(current.a,formatting));
      if(current.kind==='exists'||current.kind==='forall') return term(current.kind==='exists'?'ex':'all',`sz${current.variable.id}`,formula(current.a,formatting));
      return term({and:'and',or:'or',implies:'impl',iff:'equiv'}[current.kind],formula(current.a,formatting),formula(current.b,formatting));
    }
    let input=formula(node);
    if(defs.length) input=term('and',...defs,input);
    for(const name of auxiliary.slice().reverse()) input=term('ex',name,input);
    const signature=free.length?`\\Phi(${free.map(v=>nameTex(v.name)).join(',')})`:'\\Phi';
    let quantifierFreeInput=null,cartesianInput=null;
    if(!variables.some(v=>v.bound)) {
      try {const candidate=formula(node,true);if(candidate.length<=32768) cartesianInput=candidate;}
      catch { /* Exact CAD and the general solution formula do not depend on optional product formatting. */ }
      try {quantifierFreeInput=compactFormulaTex(node,variables);}
      catch { /* Optional display formatting must not prevent exact computation. */ }
    }
    return {input,mapping,signature,formula:formulaTex(node,variables),parameters,
      quantifierFreeInput,cartesianInput,
      freeVariables:free.map(v=>v.name),boundVariables:variables.filter(v=>v.bound).map(v=>v.name),
      polynomials:parser.atoms.map(atom=>multivariateTex(atom.p,variables)),auxiliary:auxiliary.length};
  }
  return {formatSeparable, preview:data=>formatSeparable(data,true), cadInput};
})();
