/* Browser-local exact CAD through REDUCE/Redlog, with structured trace export. */
globalThis.SemiZeroCAD = (() => {
  'use strict';
  let ready, runtime, active;
  const error = (message, diagnostic='') => Object.assign(new Error(message), {key:message,diagnostic});
  function parsePrefix(source) {
    const tokens=source.match(/\(|\)|[^\s()]+/g)||[];let index=0;
    function read() {
      const token=tokens[index++];
      if(token==='(') {
        const list=[];
        while(index<tokens.length && tokens[index]!==')') list.push(read());
        if(tokens[index++]!==')') throw error('CAD returned an invalid exact result.');
        return list;
      }
      if(!token || token===')') throw error('CAD returned an invalid exact result.');
      return token;
    }
    const result=read();
    if(index!==tokens.length) throw error('CAD returned an invalid exact result.');
    return result;
  }
  const list = value => Array.isArray(value)?value:[];
  function mathTerm(term,mapping) {
    if(!Array.isArray(term)) return mapping[term]?.latex || (/^-?\d+$/.test(term)?term:`\\mathrm{${String(term).replace(/[^A-Za-z0-9]/g,'')}}`);
    const [op,...args]=term,children=args.map(a=>mathTerm(a,mapping));
    if(op==='plus') return `\\left(${children.join('+').replaceAll('+-','-')}\\right)`;
    if(op==='difference') return `\\left(${children[0]}-${children[1]}\\right)`;
    if(op==='minus') return `-${children[0]}`;
    if(op==='times') return children.join('\\,');
    if(op==='quotient') return `\\frac{${children[0]}}{${children[1]}}`;
    if(op==='expt') return `\\left(${children[0]}\\right)^{${children[1]}}`;
    if(op==='sqrt') return `\\sqrt{${children[0]}}`;
    throw error('CAD returned an unsupported exact term.');
  }
  function mathFormula(formula,mapping) {
    if(formula==='true'||formula==='false') return formula==='true'?'\\top':'\\bot';
    if(!Array.isArray(formula)) throw error('CAD returned an invalid exact result.');
    const [op,...args]=formula,relation={equal:'=',neq:'\\ne',lessp:'<',leq:'\\le',greaterp:'>',geq:'\\ge'}[op];
    if(relation) return `${mathTerm(args[0],mapping)} ${relation} ${mathTerm(args[1],mapping)}`;
    if(op==='not') return `\\neg\\left(${mathFormula(args[0],mapping)}\\right)`;
    if(op==='ex'||op==='all') return `\\${op==='ex'?'exists':'forall'} ${mathTerm(args[0],mapping)}:\\;\\left(${mathFormula(args[1],mapping)}\\right)`;
    const connective={and:'\\land',or:'\\lor',impl:'\\implies',equiv:'\\iff'}[op];
    if(!connective) throw error('CAD returned an invalid exact result.');
    return args.map(a=>`\\left(${mathFormula(a,mapping)}\\right)`).join(connective);
  }
  function asciiTerm(term,mapping) {
    if(!Array.isArray(term)) return mapping[term]?.name || String(term);
    const [op,...args]=term,a=args.map(x=>asciiTerm(x,mapping));
    if(op==='minus') return `(-${a[0]})`;
    if(op==='sqrt') return `sqrt(${a[0]})`;
    const operator={plus:'+',difference:'-',times:'*',quotient:'/',expt:'^'}[op];
    if(!operator) throw error('CAD returned an unsupported exact term.');
    return `(${a.join(operator)})`;
  }
  function asciiFormula(formula,mapping) {
    if(formula==='true'||formula==='false') return formula;
    const [op,...args]=formula,relation={equal:'=',neq:'!=',lessp:'<',leq:'<=',greaterp:'>',geq:'>='}[op];
    if(relation) return `${asciiTerm(args[0],mapping)}${relation}${asciiTerm(args[1],mapping)}`;
    if(op==='not') return `not(${asciiFormula(args[0],mapping)})`;
    const connective={and:' and ',or:' or ',impl:' -> ',equiv:' <-> '}[op];
    if(!connective) throw error('CAD did not eliminate every quantifier.',JSON.stringify(formula));
    return args.map(a=>`(${asciiFormula(a,mapping)})`).join(connective);
  }
  function cartesianResult(formula,coordinates,mapping) {
    const positions=new Map(coordinates.map((name,index)=>[name,index])),clauses=[];
    function split(node) {
      if(node==='true') return;
      if(Array.isArray(node)&&node[0]==='and') {node.slice(1).forEach(split);return;}
      const support=new Set();
      function visit(term) {
        if(Array.isArray(term)) term.slice(1).forEach(visit);
        else if(positions.has(term)) support.add(positions.get(term));
      }
      visit(node);clauses.push({node,support:[...support].sort((a,b)=>a-b)});
    }
    split(formula);
    // A product cut is valid only if no conjunct depends on both sides.
    // Keep intervening coordinates in a coupled block rather than permuting tuples.
    const blocked=new Set();
    for(const {support} of clauses) {
      if(!support.length) continue;
      for(let index=support[0];index<support.at(-1);index++) blocked.add(index);
    }
    const groups=[];
    for(let start=0,end=0;end<coordinates.length;end++) {
      if(end===coordinates.length-1||!blocked.has(end)) {groups.push({start,end,clauses:[]});start=end+1;}
    }
    if(groups.length<2) return null;
    for(const clause of clauses) {
      const group=clause.support.length?groups.find(group=>group.start<=clause.support[0]&&group.end>=clause.support[0]):groups[0];
      group.clauses.push(clause.node);
    }
    const factors=[];
    for(const group of groups) {
      const names=coordinates.slice(group.start,group.end+1),dimension=names.length;
      const space=dimension===1?'\\mathbb R':`\\mathbb R^{${dimension}}`;
      let factor={latex:space,dimension,fullSpace:true,finite:false,nonempty:true};
      if(group.clauses.length) {
        const condition=group.clauses.length===1?group.clauses[0]:['and',...group.clauses];
        const tuple=dimension===1?mapping[names[0]].latex:`(${names.map(name=>mapping[name].latex).join(',')})`;
        factor={latex:`\\left\\{${tuple}\\in${space}: ${mathFormula(condition,mapping)}\\right\\}`,dimension,fullSpace:false,finite:null,nonempty:null};
        if(dimension===1) {
          try {
            const name=mapping[names[0]].name;
            const formatted=SemiZero.formatSeparable({formula:`(${asciiFormula(condition,mapping)}) and ${name}=${name}`});
            if(formatted.computed) {
              if(formatted.empty) return {result:'\\varnothing',finite:true};
              factor.latex=formatted.result;factor.finite=formatted.finite;factor.nonempty=true;
              factor.fullSpace=/^\\mathbb(?:\{R\}| R)$/.test(formatted.result);
            }
          } catch { /* Retain an exact set description when interval formatting is unavailable. */ }
        }
      }
      if(factor.fullSpace&&factors.at(-1)?.fullSpace) {
        const previous=factors.at(-1);previous.dimension+=dimension;previous.latex=`\\mathbb R^{${previous.dimension}}`;
      } else factors.push(factor);
    }
    const result=factors.map(factor=>/\\cup\b/.test(factor.latex)?`\\left(${factor.latex}\\right)`:factor.latex).join('\\times');
    const finite=factors.every(factor=>factor.finite===true)?true:factors.every(factor=>factor.nonempty===true)&&factors.some(factor=>factor.finite===false)?false:null;
    return {result,finite};
  }
  function initialize() {
    if(ready) return ready;
    ready=new Promise((resolve,reject)=>{
      let phase='boot',startupErrors='';
      const schedule=source=>setTimeout(()=>runtime.input(source),0);
      function print(line) {
        if(phase!=='ready' && (/^\*{5}/.test(line)||/^\+\+\+ Error:/.test(line))) startupErrors=(startupErrors+'\n'+line).slice(-1600);
        if(phase==='boot' && line==='SZ_BOOT') {
          phase='context';
          schedule('off nat; off echo; on errcont; off int; rlset ofsf; lisp << !*redefmsg := nil; !*rlqegen := nil; !*rlqegen1 := nil; !*rlcadtrimtree := nil; !*rlcadmc3 := nil; !*rlcaddecdeg := nil >>$ lisp prin2t "SZ_CONTEXT"$');
        } else if(phase==='context' && line==='SZ_CONTEXT') {
          phase='setup';schedule(globalThis.SemiZeroCADProgram);
        } else if(phase==='setup' && line==='SZ_SETUP_READY') {
          // The marker follows all helper definitions, including the cell guard.
          if(startupErrors) {phase='failed';reject(error('The browser could not initialize the exact CAD engine.',startupErrors));}
          else {phase='ready';resolve();}
        }
        if(!active) return;
        const progress={'SZ_PROGRESS_PROJECTION':'Projecting polynomials','SZ_PROGRESS_LIFTING':'Isolating roots and lifting','SZ_PROGRESS_FORMULA':'Constructing the result'}[line];
        if(progress) {active.progress(progress);return;}
        if(line==='SZ_PAYLOAD_BEGIN') {active.collecting=true;active.payload='';return;}
        if(line==='SZ_PAYLOAD_END') {
          const request=active;active=null;
          try {request.resolve(parsePrefix(request.payload));} catch(e) {request.reject(e);}
          return;
        }
        if(line==='SZ_CAD_FAILURE') {
          const request=active;active=null;
          const limited=/SZ_(?:CELL|PROJECTION|VARIABLE)_LIMIT/.test(request.diagnostic);
          request.reject(error(limited?'CAD exceeded its exact computation limits. Reduce the formula.':'CAD could not certify a quantifier-free result.',request.diagnostic));return;
        }
        if(active.collecting) active.payload+=line+'\n';
        else if(/\*\*\*|Error:/.test(line) && !line.includes('End-of-file read')) active.diagnostic=(active.diagnostic+'\n'+line).slice(-1600);
      }
      try {
        runtime=globalThis.createReduceRuntime({
          wasmBinary:globalThis.SemiZeroCADWasm,
          print,printErr:line=>{if(active) active.diagnostic=(active.diagnostic+'\n'+line).slice(-1600);},
          onRuntimeInitialized:()=>schedule('lisp << load_package \'redlog; prin2t "SZ_BOOT" >>$'),
          onAbort:()=>{
            const failure=error('The browser could not initialize the exact CAD engine.');
            if(active) {const request=active;active=null;request.reject(failure);} else reject(failure);
          },
        });
      } catch(e) {reject(error('The browser could not initialize the exact CAD engine.',String(e)));}
    });
    return ready;
  }
  function execute(code,progress=()=>{}) {
    if(active) throw error('The CAD engine is already computing.');
    return new Promise((resolve,reject)=>{
      active={resolve,reject,collecting:false,payload:'',diagnostic:'',progress};
      runtime.input(code);
    });
  }
  async function calculate(prepared,progress) {
    progress('Initializing exact engine');
    await initialize();
    const free=Object.keys(prepared.mapping).filter(name=>prepared.mapping[name].kind==='free');
    const order=free.length?`(${free.join(' ')})`:'nil';
    return execute(`lisp << sz_cell_count := 0; sz_saved_order := kord!*; sz_status := errorset(list('sz_run,mkquote '${prepared.input},mkquote '${order}),t,t); setkorder sz_saved_order; if atom sz_status then prin2t "SZ_CAD_FAILURE" >>$`,progress);
  }
  async function makeResult(prepared,packet,progress) {
    if(!Array.isArray(packet)||packet[0]!=='semizero') throw error('CAD returned an invalid exact result.');
    const [,rawVars,rawFactors,rawCells,qe,theory,quantifiers,rawBoundaryRoots]=packet;
    if(theory!=='nil' && (!Array.isArray(theory)||theory.length)) throw error('CAD returned a conditional result instead of unconditional quantifier elimination.');
    const vars=list(rawVars),factors=list(rawFactors),mapping=prepared.mapping;
    const source=asciiFormula(qe,mapping);
    const qeSymbols=new Set();
    function symbols(expr) {if(Array.isArray(expr)) expr.slice(1).forEach(symbols);else if(typeof expr==='string'&&!/^-?\d+$|^(?:true|false)$/.test(expr)) qeSymbols.add(expr);}
    symbols(qe);
    if(Array.from(qeSymbols).some(name=>mapping[name]?.kind!=='free')) throw error('CAD did not eliminate every quantifier.',JSON.stringify(qe));
    let displayFormula=qe,simplificationChecks=0;
    if(prepared.boundVariables.length && prepared.freeVariables.length>1 && prepared.freeVariables.length<=3) {
      progress('Simplifying the result');
      const prefix=value=>Array.isArray(value)?`(${value.map(prefix).join(' ')})`:value;
      const simplified=await SemiZeroSimplify.simplify(qe,{
        verify:async proposition=>(await execute(`lisp sz_check('${prefix(proposition)})$`))==='true',
        verifyMany:async propositions=>list(await execute(`lisp sz_check_many('(${propositions.map(prefix).join(' ')}))$`)).map(value=>value==='true'),
      });
      displayFormula=simplified.formula;simplificationChecks=simplified.checks;
    }
    const cadFormula=mathFormula(displayFormula,mapping);
    // A quantifier-free input is already an exact description of its set.
    // Retain its shorter form only after CAD has completed and been validated.
    const quantifierFree=prepared.quantifierFreeInput && prepared.quantifierFreeInput.length<cadFormula.length?prepared.quantifierFreeInput:cadFormula;
    const levels=vars.map(()=>[]),allCells=[];
    function visit(raw,path=[]) {
      if(!Array.isArray(raw)) return;
      const [index,truth,samples,children,bound]=raw;
      const cell={id:path.join(','),index:Number(index),truth:truth==='nil'?null:truth==='true',samples:list(samples),depth:path.length,bounds:Array.isArray(bound)?bound:null};
      if(path.length) {levels[path.length-1]?.push(cell);allCells.push(cell);}
      for(const child of list(children)) visit(child,[...path,child[0]]);
    }
    visit(rawCells);
    const parentId=id=>id.includes(',')?id.slice(0,id.lastIndexOf(',')):'';
    const parentsWithChildren=new Set(allCells.map(cell=>parentId(cell.id)));
    for(const cell of allCells) cell.earlyTermination=cell.depth<vars.length && !parentsWithChildren.has(cell.id) && cell.truth!==null;
    const levelStats=levels.map((cells,index)=>{
      const base=index?levels[index-1]:null;
      const expanded=new Set(cells.map(cell=>parentId(cell.id))).size;
      const early=base?base.filter(cell=>cell.earlyTermination).length:0;
      return {level:index+1,recorded:cells.length,base:base?base.length:1,expanded,early,unexpanded:(base?base.length:1)-expanded-early};
    });
    const polynomialSet=level=>`P_{${level}}=\\left\\{${list(factors[level-1]).map(p=>mathTerm(p,mapping)).join(',\\;')}\\right\\}`;
    function sampleDetails(cell) {
      const sample=cell.samples.at(-1);if(!sample) return [];
      const [variable,polynomial,lower,upper]=sample;
      const sampleMapping={...mapping},path=cell.id.split(',');
      cell.samples.forEach((assignment,index)=>{sampleMapping[assignment[0]]={latex:`\\sigma_{${path.slice(0,index+1).join(',')}}`};});
      const name=mathTerm(variable,sampleMapping);
      return [{text:cell.index%2?'Section cell {cell}':'Sector cell {cell}',params:{cell:cell.id},latex:`${mathTerm(polynomial,sampleMapping)}=0,\\quad ${name}\\in\\left[${mathTerm(lower,mapping)},\\;${mathTerm(upper,mapping)}\\right]`}];
    }
    function tree(level) {
      if(!level) return [];
      const variable=mapping[vars[level-1]]?.name||vars[level-1],coordinates=vars.slice(0,level).map(v=>mapping[v]?.name||v).join(', ');
      const cells=levels[level-1];
      const notice=level===1
        ? {text:'Recorded cells in this partial CAD; this is not the count of a fully lifted decomposition.'}
        : {text:'Recorded cells: {count}. Of {base} recorded base cells, {expanded} have children at this level, {early} end early with known truth, and {unexpanded} have no recorded children with undetermined truth.',params:{count:cells.length,...levelStats[level-1]}};
      const isolate={
        kind:'isolation',title:'Root isolation and cell construction: ({coordinates})',params:{coordinates},state:'done',
        text:'Each row records the defining polynomial and isolating interval of a sample coordinate. These data specify a sample point within the cell.',
        latex:`N_{${level}}^{\\mathrm{recorded}}=${cells.length}`,notice,details:cells.slice(0,64).flatMap(sampleDetails),
      };
      if(cells.length>64) isolate.details.push({text:'Showing {shown} of {total} visited cells.',params:{shown:64,total:cells.length},latex:''});
      if(level===1) return [isolate];
      return [
        {kind:'projection',title:'Projection with respect to {variable}',params:{variable},state:'done',details:[{latex:polynomialSet(level)},{latex:polynomialSet(level-1)}],children:tree(level-1)},
        {kind:'lifting',title:'Lifting in {variable}',params:{variable},state:'done',text:'Specialize projection polynomials at sample points of the lower-dimensional cells, then isolate their real roots to construct cells above each base cell.',details:[]},
        isolate,
      ];
    }
    const known=allCells.filter(c=>c.truth!==null);
    const steps=[
      {title:'Polynomial extraction',text:'Express fixed algebraic parameters exactly and normalize each atomic relation as a polynomial comparison with zero. Preserve logical connectives and quantifier scope.',state:'done',latex:`${prepared.signature}:\\;${prepared.formula}`,details:prepared.polynomials.map((p,i)=>({latex:`p_{${i+1}}=${p}`}))},
      {title:'Cylindrical algebraic decomposition',text:'Hong projection reduces the polynomial families by variable. Real-root isolation and lifting construct cells over algebraic sample points. The tree records visited cells of a partial CAD; branches may terminate once the quantified truth value is determined.',state:vars.length?'done':'skipped',latex:vars.slice().reverse().map(v=>mathTerm(v,mapping)).join('\\;\\to\\;')||'\\mathbb R^0',details:prepared.auxiliary?[{text:'Real algebraic constants use uniquely constrained auxiliary variables.',latex:''}]:[],tree:tree(vars.length)},
      {title:'Truth evaluation',text:'Evaluate polynomial signs and propagate quantified truth values on the visited cells. The listed values are those determined by the partial CAD.',state:'done',latex:`N^{\\mathrm{recorded}}=${allCells.length}`,details:known.slice(0,64).map(c=>({latex:`T(C_{${c.id}})=${c.truth?'\\top':'\\bot'}`}))},
      {title:'Quantifier elimination',text:prepared.boundVariables.length?'Construct an equivalent quantifier-free formula from the CAD truth values. Completion requires elimination of all quantifiers without additional assumptions.':'The input is quantifier-free. Evaluate its Boolean structure and combine the satisfying cells into a formula defining the solution set.',state:'done',latex:`${prepared.signature}\\iff ${quantifierFree}`,details:[]},
    ];
    const free=prepared.freeVariables,closed=!free.length;
    if(closed && qe!=='true' && qe!=='false') throw error('CAD did not eliminate every quantifier.');
    const coordinates=free.map(name=>Object.keys(mapping).find(key=>mapping[key].name===name&&mapping[key].kind==='free'));
    const displayFree=coordinates.map(name=>mapping[name].latex);
    const tuple=free.length===1?displayFree[0]:`(${displayFree.join(',')})`,space=free.length===1?'\\mathbb R':`\\mathbb R^{${free.length}}`;
    let result=closed?quantifierFree:qe==='false'?'\\varnothing':qe==='true'?space:`\\left\\{${tuple}\\in${space}: ${quantifierFree}\\right\\}`;
    let finite=qe==='false'?true:qe==='true'&&free.length?false:null,approximations=[];
    if(free.length===1) {
      progress('Formatting the result');
      try {
        const formatted=SemiZero.formatSeparable({formula:`(${source}) and ${free[0]}=${free[0]}`});
        if(formatted.computed) {result=formatted.result;finite=formatted.finite;approximations=formatted.approximations;}
      } catch { /* The CAD formula remains an exact result when interval formatting is unavailable. */ }
    } else if(free.length>1&&qe!=='true'&&qe!=='false') {
      progress('Formatting the result');
      const candidates=[displayFormula];
      // A completed CAD also certifies the original quantifier-free input.
      // Its conjunctions can expose independent blocks obscured by a CAD disjunction.
      if(prepared.cartesianInput) candidates.push(parsePrefix(prepared.cartesianInput));
      const products=candidates.map(formula=>cartesianResult(formula,coordinates,mapping)).filter(Boolean);
      const product=products.sort((a,b)=>a.result.length-b.result.length)[0];
      if(product) {result=product.result;finite=product.finite;}
    }
    return {...prepared,algorithm:'CAD',computed:true,result,resultLabel:closed?prepared.signature:'S',quantifierFree,quantifierFreeSource:source,normalized:prepared.formula,truth:closed?qe==='true':null,empty:closed?null:qe==='false',finite,approximations,steps,
      geometry:{formula:displayFormula,coordinates},
      cad:{variables:vars,factors,boundaryRoots:list(rawBoundaryRoots),quantifiers:list(quantifiers),cells:allCells,visitedCounts:levels.map(c=>c.length),levelStats,projection:'Hong',partial:true,simplificationChecks},
      simplifiedSource:asciiFormula(displayFormula,mapping)};
  }
  async function solve(data,progress=()=>{}) {
    progress('Polynomial extraction');
    const prepared=SemiZero.cadInput(data);
    try {return await makeResult(prepared,await calculate(prepared,progress),progress);}
    catch(e) {
      const reason=e.key||'CAD could not certify a quantifier-free result.';
      const tuple=prepared.freeVariables.join(','),n=prepared.freeVariables.length;
      const pending=title=>({title,text:'This stage has not been reached.',state:'pending',latex:'\\cdots',details:[]});
      return {...prepared,algorithm:'CAD',computed:false,reason,diagnostic:e.diagnostic||String(e.message||e),resultLabel:n?'S':prepared.signature,
        result:n?`\\left\\{(${tuple})\\in\\mathbb R^{${n}}:${prepared.formula}\\right\\}`:'\\mathord{?}',normalized:prepared.formula,quantifierFree:null,truth:null,empty:null,finite:null,approximations:[],
        steps:[{title:'Polynomial extraction',text:'Express fixed algebraic parameters exactly and normalize each atomic relation as a polynomial comparison with zero. Preserve logical connectives and quantifier scope.',state:'done',latex:prepared.formula,details:[]},{title:'Cylindrical algebraic decomposition',text:reason,state:'blocked',latex:'\\cdots',details:[]},pending('Truth evaluation'),pending('Quantifier elimination')]};
    }
  }
  return {solve,parsePrefix,mathFormula};
})();
