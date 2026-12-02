const $ = (selector) => document.querySelector(selector);
const form = $('#problem-form');
const i18n = window.SemiZeroI18n;
const storageKey = 'semizero.locale';
let savedLocale;
try { savedLocale = localStorage.getItem(storageKey); } catch { /* Storage may be unavailable for local files. */ }
let locale = i18n.detect(savedLocale, navigator.languages || [navigator.language]);
const t = (key, params) => i18n.t(key, locale, params);
const examples = {
  univariate: {formula:'(x-1)^2 * (x+2)^3 <= 0',parameters:''},
  multivariate: {formula:'(x^2+y^2 >= 1) and (x^2+y^2 <= 4)',parameters:''},
  elimination: {formula:'exists y: (y^2+x^2 <= 1) and (y > x)',parameters:''},
  alternation: {formula:'forall u: exists v: (u^2 <= 1) => (v^2 = x+y*u)',parameters:''},
  degeneration: {formula:'exists z: (x*z+y = 0) and (z > 0)',parameters:''},
  stress: {formula:'exists y_1: exists y_2: exists y_3:\n    (y_1 = 2*x^2-1) and\n    (y_2 = 2*y_1^2-1) and\n    (y_3 = 2*y_2^2-1) and\n    (y_3 = 0)',parameters:''},
};
let lastPreview = null;
let previewTimer, previewRequest, solveRequest, revision = 0, lastResult = null, activeStep = 0;
let previewKey = 'Parsing', previewError = null, solveError = null;
let statusKey = 'Awaiting input', statusState = '', copyKey = 'Copy LaTeX', copyQeKey = 'Copy LaTeX';
let phaseKey = 'Starting calculation', emptyKey = 'Not calculated yet', qeRenderedResult = null;
let stepResult = null, stepLocale = null, stepNodes = [], stepTranslations = [], navigationButtons = [];
const computationTitles = ['Polynomial extraction', 'Cylindrical algebraic decomposition', 'Truth evaluation', 'Quantifier elimination'];
const payload = () => Object.fromEntries(new FormData(form));
const stepVisuals = {geometry:$('#visualization'), cad:$('#cad-map'), result:$('#result-card')};
function parkStepVisuals() {
  // Keep the live controls in the document when their step is not displayed.
  $('#step-visuals').append(...Object.values(stepVisuals));
}

function calculationError(key, params = {}) {
  const error = new Error(key);
  error.key = key;
  error.params = params;
  return error;
}
function errorText(error) {
  return t(error.key || 'The calculation failed. Simplify the expression and try again.', error.params);
}
function math(element, latex) {
  window.SemiZeroMath.render(element, latex, {displayMode:true});
}
const workerClient = new window.SemiZeroWorkerClient({
  source: kind => {
    if (window.SemiZeroBundle) return window.SemiZeroBundle.workerSource(kind);
    const source = $(kind === 'preview' ? '#preview-source' : '#solver-source');
    return source ? $('#parser-source').textContent + '\n;\n' + source.textContent : null;
  },
  error: calculationError,
});
const request = (path, data, signal, progress) => workerClient.request(path.endsWith('preview'), data, signal, progress);
window.addEventListener('pagehide', () => workerClient.dispose());
function resizeInputs(foldParameters = false) {
  const parameterSection = $('#parameter-section');
  if (foldParameters) parameterSection.open = !!form.elements.parameters.value.trim();
  for (const [element, min, max] of [[form.elements.formula,110,360],[form.elements.parameters,70,200]]) {
    element.style.height = 'auto';
    element.style.height = `${Math.max(min,Math.min(max,element.scrollHeight))}px`;
    element.style.overflowY = element.scrollHeight > max ? 'auto' : 'hidden';
  }
}
function busy(value) {
  $('#solve-button').disabled = value;
  $('#solve-button span').textContent = t(value ? 'Computing...' : 'Compute');
  $('#stop-button').hidden = !value;
  $('#calculation-progress').hidden = !value;
}
function phase(key) {
  phaseKey = key; $('#calculation-phase').textContent = t(key);
}
function showEmpty(key = 'Not calculated yet') {
  emptyKey = key; $('#empty-title').textContent = t(key);
  $('#empty-state').hidden = false;
}
function status(key, state = '') {
  statusKey = key; statusState = state;
  $('#result-status').textContent = t(key);
  $('#result-status').dataset.state = state;
}
function previewStatus(key) {
  previewKey = key;
  $('#preview-status').textContent = t(key);
}
function renderApproximations() {
  const container = $('#approximations');container.replaceChildren();
  lastResult.approximations.forEach((root, index) => {
    if (index) {const separator=document.createElement('span');separator.textContent=' / ';container.append(separator);}
    const item=document.createElement('span');item.className='inline-math';
    const name=lastResult.freeVariables[0]||'',decimal=t(root.decimal);
    const fallback=`${name}${lastResult.approximations.length>1?index+1:''} ≈ ${decimal}`;
    try {
      const symbol=name?window.SemiZeroMath.identifier(name):'';
      const variable=symbol&&lastResult.approximations.length>1?`{${symbol}}_{${index+1}}`:symbol;
      window.SemiZeroMath.render(item,`${variable?variable+'\\approx ':''}${window.SemiZeroMath.numberLatex(decimal)}`,{fallback});
    } catch {item.textContent=fallback;}
    container.append(item);
  });
}
function stepText(element, key, params) {
  element.textContent = t(key, params);
  stepTranslations.push({element, key, params});
  return element;
}
function resetSteps() {
  parkStepVisuals();
  stepResult = null; stepLocale = null; stepNodes = []; stepTranslations = [];
  $('#steps').replaceChildren();
}
function appendDetailRows(parent, details = [], equations = false) {
  let equationRows = [];
  const flushEquations = () => {
    if (!equationRows.length) return;
    const row = document.createElement('div');row.className = 'math step-math';
    math(row, `\\begin{equation*}\\begin{aligned}${equationRows.join('\\\\')}\\end{aligned}\\end{equation*}`);
    parent.append(row);equationRows = [];
  };
  for (const detail of details) {
    if (detail.text) {
      flushEquations();
      const description = document.createElement('p'); description.className = 'cell-description';
      stepText(description, detail.text, detail.params); parent.append(description);
    }
    if (detail.latex) {
      if (equations) equationRows.push(detail.latex.includes('=') ? detail.latex.replace('=', '&=') : `&${detail.latex}`);
      else {
        const row = document.createElement('div');row.className = 'math step-math step-detail';
        math(row, detail.latex);parent.append(row);
      }
    }
  }
  flushEquations();
}
function appendStepDetails(parent, details = [], text = '', latex = '') {
  if (!details.length && !text && !latex) return;
  const disclosure = document.createElement('details'); disclosure.className = 'step-details';
  const summary = stepText(document.createElement('summary'), 'Computation details');
  const body = document.createElement('div'); body.className = 'step-details-body';
  let rendered = false;
  const renderDetails = () => {
    if (!disclosure.open || rendered) return;
    rendered = true;
    if (text) { const description = stepText(document.createElement('p'), text); body.append(description); }
    if (latex) { const row = document.createElement('div'); row.className = 'math step-math'; math(row, latex); body.append(row); }
    appendDetailRows(body, details);
  };
  disclosure.addEventListener('toggle', renderDetails);
  disclosure.append(summary, body); parent.append(disclosure);
}
function renderDecompositionTree(nodes) {
  const list = document.createElement('ol'); list.className = 'decomposition-tree';
  for (const node of nodes) {
    const item = document.createElement('li'); item.className = 'decomposition-node';
    const title = document.createElement('h4');
    title.append(stepText(document.createElement('span'), node.title, node.params));
    const state = document.createElement('span'); state.className = 'step-state'; state.dataset.state = node.state;
    stepText(state, {done:'Completed',skipped:'Not required',blocked:'Blocked',pending:'Not reached'}[node.state]);
    title.append(state); item.append(title);
    if (node.latex) { const formula = document.createElement('div'); formula.className = 'math step-math'; math(formula, node.latex); item.append(formula); }
    if (node.notice) {const notice=document.createElement('p');notice.className='cell-count-note';stepText(notice,node.notice.text,node.notice.params);item.append(notice);}
    appendStepDetails(item, node.details, node.text);
    if (node.children?.length) item.append(renderDecompositionTree(node.children));
    list.append(item);
  }
  return list;
}
function selectStep(index, focus = false) {
  const total = lastResult ? lastResult.steps.length : 0;
  activeStep = Math.max(0, Math.min(index, total));
  renderSteps();
  if (focus) navigationButtons[activeStep].focus();
  if (activeStep === 0) resizeInputs();
}
function renderNavigation() {
  const stages = [{title:'User input', state:'done'}, ...(lastResult?.steps || computationTitles.map(title => ({title,state:'pending'})))];
  if (navigationButtons.length !== stages.length) {
    $('#step-navigation').replaceChildren(); navigationButtons = [];
    stages.forEach((stage, index) => {
      const button = document.createElement('button');button.type = 'button';button.id = `workflow-tab-${index}`;
      button.setAttribute('role', 'tab');
      button.addEventListener('click', () => selectStep(index));
      button.addEventListener('keydown', event => {
        const last = lastResult ? lastResult.steps.length : 0;
        const next = {ArrowRight:Math.min(index+1,last),ArrowLeft:Math.max(index-1,0),Home:0,End:last}[event.key];
        if (next === undefined) return;
        event.preventDefault();selectStep(next, true);
      });
      navigationButtons.push(button);$('#step-navigation').append(button);
    });
  }
  stages.forEach((stage, index) => {
    const button = navigationButtons[index], selected = index === activeStep;
    button.replaceChildren();
    const number = document.createElement('span');number.className = 'workflow-number';number.textContent = String(index+1).padStart(2,'0');
    const title = document.createElement('span');title.textContent = t(stage.title);
    button.append(number,title);button.disabled = index > 0 && !lastResult;
    button.className = selected ? 'workflow-tab active' : 'workflow-tab';button.dataset.state = stage.state;
    button.setAttribute('aria-selected', String(selected));button.tabIndex = selected ? 0 : -1;
    button.setAttribute('aria-controls', index === 0 ? 'input-step' : 'computation-step');
    const state = index === 0 ? '' : t({done:'Completed',skipped:'Not required',blocked:'Blocked',pending:'Not reached'}[stage.state]);
    button.setAttribute('aria-label', `${index+1}. ${t(stage.title)}${state ? ` · ${state}` : ''}`);
  });
  $('#input-step').hidden = activeStep !== 0;
  $('#computation-step').hidden = activeStep === 0;
  $('#computation-step').setAttribute('aria-labelledby', `workflow-tab-${activeStep}`);
  $('#previous-step').disabled = activeStep === 0;
  $('#next-step').disabled = !lastResult || activeStep === stages.length-1;
  $('#step-count').textContent = `${activeStep+1} / ${stages.length}`;
}
function renderSteps() {
  const list = $('#steps');
  if (stepResult !== lastResult) {
    resetSteps();stepResult = lastResult;stepLocale = locale;
  } else if (stepLocale !== locale) {
    for (const {element, key, params} of stepTranslations) element.textContent = t(key, params);
    stepLocale = locale;
  }
  parkStepVisuals();list.replaceChildren();renderNavigation();
  if (!lastResult || activeStep === 0) return;
  const index = activeStep-1, step = lastResult.steps[index];
  if (!stepNodes[index]) {
    const article = document.createElement('article');
    const extraction = step.title === 'Polynomial extraction';
    if (extraction) article.className = 'polynomial-extraction';
    const title = document.createElement('h3');title.append(stepText(document.createElement('span'), step.title));
    const text = stepText(document.createElement('p'), step.text);
    const state = document.createElement('span');state.className = 'step-state';state.dataset.state = step.state;
    stepText(state, {done:'Completed',skipped:'Not required',blocked:'Blocked',pending:'Not reached'}[step.state]);
    title.append(state);article.append(title,text);
    if (step.latex && (extraction || step.latex.length < 100)) {
      const formula = document.createElement('div');formula.className = 'math step-math';math(formula,extraction ? `\\begin{equation*}${step.latex}\\end{equation*}` : step.latex);article.append(formula);
    }
    const cellTruth = lastResult.computed && step.state === 'done' && step.title === 'Truth evaluation' && lastResult.cad?.cells?.length;
    if (cellTruth) stepVisuals.cad.open = true;
    else if (extraction) {
      const details = document.createElement('div');details.className = 'extraction-details';
      appendDetailRows(details, step.details, true);article.append(details);
    } else appendStepDetails(article, step.details, '', step.latex?.length >= 100 ? step.latex : '');
    if (step.tree?.length) article.append(renderDecompositionTree(step.tree));
    stepNodes[index] = article;
  }
  list.append(stepNodes[index]);
  if (lastResult.computed) {
    const placements = [
      [stepVisuals.cad,'Truth evaluation'],
      [stepVisuals.result,'Quantifier elimination'],
      [stepVisuals.geometry,'Quantifier elimination'],
    ];
    for (const [element, title] of placements) {
      if (element === stepVisuals.geometry && !lastResult.freeVariables.length) continue;
      if (step.title === title && step.state === 'done') stepNodes[index].append(element);
    }
  }
}
function applyLocale(next, persist = true) {
  // Theme labels use the same live locale as the rest of the page.
  locale = i18n.normalize(next) || 'en-US';
  if (persist) {
    try { localStorage.setItem(storageKey, locale); } catch { /* The current session still works without persistence. */ }
  }
  document.documentElement.lang = locale;
  document.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  for (const attribute of ['aria-label', 'title', 'content', 'placeholder', 'alt']) {
    document.querySelectorAll(`[data-i18n-${attribute}]`).forEach(element => {
      element.setAttribute(attribute, t(element.getAttribute(`data-i18n-${attribute}`)));
    });
  }
  window.SemiZeroVisuals?.render();
  $('#language').value = locale;
  window.SemiZeroTheme?.render();
  status(statusKey, statusState);
  previewStatus(previewKey);
  $('#solve-button span').textContent = t($('#solve-button').disabled ? 'Computing...' : 'Compute');
  $('#copy-result').textContent = t(copyKey);
  $('#copy-qe').textContent = t(copyQeKey);
  $('#empty-title').textContent = t(emptyKey);
  phase(phaseKey);
  if (previewError) $('#formula-preview').textContent = errorText(previewError);
  if (solveError) $('#error-box').textContent = errorText(solveError);
  renderVariableSummary();
  if (lastResult) {
    renderApproximations(); $('#result-explanation').textContent = lastResult.reason ? t(lastResult.reason) : '';
    if (!lastResult.computed) $('#error-box').textContent = t(lastResult.reason);
  }
  renderSteps();
  window.SemiZeroWiki?.render();
}
function renderVariableSummary() {
  $('#variable-summary').textContent = !lastPreview ? '' : lastPreview.freeVariables.length ? t('Free variables: {variables}', {variables:lastPreview.freeVariables.join(', ')}) : t('Closed formula (no free variables)');
}
async function preview() {
  previewRequest?.abort();
  previewRequest = new AbortController();
  const currentRevision = revision;
  if (previewError) $('#formula-preview').textContent = '';
  previewError = null;
  previewStatus('Parsing');
  try {
    const result = await request('/api/preview', payload(), previewRequest.signal);
    if (currentRevision !== revision) return;
    lastPreview = result; renderVariableSummary();
    math($('#formula-preview'), `${result.signature}\\;:\\;${result.formula}`);
    const params = result.parameters.map(p => `${p.latexName} = ${p.latex}`);
    math($('#parameter-preview'), params.join(',\\quad '));
    previewStatus('First-order syntax parsed');
  } catch (error) {
    if (error.name === 'AbortError' || currentRevision !== revision) return;
    lastPreview = null; renderVariableSummary();
    previewError = error;
    $('#formula-preview').textContent = errorText(error);
    $('#formula-preview').style.fontSize = '14px';
    $('#parameter-preview').textContent = '';
    previewStatus('Check the input');
    return;
  }
  $('#formula-preview').style.fontSize = '';
}
function invalidate() {
  revision++;
  solveRequest?.abort(); previewRequest?.abort();
  lastPreview = null; renderVariableSummary();
  window.SemiZeroVisuals?.show(null);
  lastResult = null; solveError = null; copyKey = copyQeKey = 'Copy LaTeX';
  resetSteps();activeStep = 0;renderSteps();
  if (previewError) $('#formula-preview').textContent = '';
  previewError = null;
  previewStatus('Parsing');
  $('#solution').hidden = true;
  showEmpty(); resizeInputs();
  $('#error-box').hidden = true;
  $('#copy-source').hidden = true;
  busy(false);
  status('Awaiting calculation');
  clearTimeout(previewTimer);
  previewTimer = setTimeout(preview, 400);
}
form.addEventListener('input', invalidate);
form.addEventListener('submit', async event => {
  event.preventDefault();
  solveRequest?.abort();
  solveRequest = new AbortController();
  const currentRevision = ++revision;
  clearTimeout(previewTimer);
  if (!lastPreview) preview();
  window.SemiZeroVisuals?.show(null);
  lastResult = null; solveError = null;
  resetSteps();activeStep = 0;renderSteps();
  busy(true); phase('Starting calculation');
  $('#error-box').hidden = true;
  $('#solution').hidden = true;
  $('#empty-state').hidden = true;
  status('Computing');
  try {
    const signal = solveRequest.signal;
    const result = await request('/api/solve', payload(), signal, key => {
      if (currentRevision === revision && !signal.aborted) phase(key);
    });
    if (currentRevision !== revision) return;
    window.SemiZeroVisuals?.show(result);
    lastResult = result; activeStep = 1; copyKey = copyQeKey = 'Copy LaTeX';
    $('#result-card').hidden = !result.computed;
    if (result.computed) math($('#result-math'), `${result.resultLabel} = ${result.result}`);
    else { $('#error-box').hidden = false; $('#error-box').textContent = t(result.reason); }
    $('#qe-result').hidden = !result.computed || !result.quantifierFree;
    $('#qe-result').open = false; qeRenderedResult = null; $('#qe-math').textContent = '';
    renderApproximations();
    $('#copy-result').textContent = t(copyKey);
    $('#copy-qe').textContent = t(copyQeKey);
    $('#copy-source').hidden = true;
    $('#copy-qe-source').hidden = true;
    $('#solution').hidden = false;
    $('#result-explanation').textContent = result.reason ? t(result.reason) : '';
    status(!result.computed ? 'Computation incomplete' : result.truth === true ? 'True' : result.truth === false ? 'False' : result.empty ? 'Empty set' : 'Computed', result.computed ? 'done' : 'blocked');
    renderSteps();
  } catch (error) {
    if (error.name === 'AbortError' || currentRevision !== revision) return;
    solveError = error;
    $('#error-box').hidden = false;
    $('#error-box').textContent = errorText(error);
    status('Unable to solve', 'error');
    $('#empty-state').hidden = true;
  } finally {
    if (currentRevision === revision) {
      busy(false);
    }
  }
});
document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', () => {
  Object.entries(examples[button.dataset.example]).forEach(([name, value]) => { form.elements[name].value = value; });
  resizeInputs(true); form.elements.formula.scrollTop = 0;
  invalidate(); form.elements.formula.focus();
}));
$('#next-step').addEventListener('click', () => { if (lastResult) selectStep(activeStep+1); });
$('#previous-step').addEventListener('click', () => selectStep(activeStep-1));
async function copyLatex(equivalent = false) {
  if (!lastResult) return;
  const captured = lastResult, text = equivalent ? `${captured.signature}\\iff ${captured.quantifierFree}` : `${captured.resultLabel} = ${captured.result}`;
  let key;
  try {
    await navigator.clipboard.writeText(text);
    if (lastResult !== captured) return;
    key = 'Copied';
  } catch {
    if (lastResult !== captured) return;
    const source = $(equivalent ? '#copy-qe-source' : '#copy-source');
    source.hidden = false; source.value = text;
    source.focus(); source.select();
    key = 'Copy the selected source below';
  }
  if (equivalent) copyQeKey = key; else copyKey = key;
  $(equivalent ? '#copy-qe' : '#copy-result').textContent = t(key);
}
$('#copy-result').addEventListener('click', () => copyLatex());
$('#copy-qe').addEventListener('click', () => copyLatex(true));
$('#qe-result').addEventListener('toggle', () => {
  if (!$('#qe-result').open || $('#qe-result').hidden || !lastResult || qeRenderedResult === lastResult) return;
  math($('#qe-math'), `${lastResult.signature}\\iff ${lastResult.quantifierFree}`);
  qeRenderedResult = lastResult;
});
$('#parameter-section').addEventListener('toggle', () => resizeInputs());
window.addEventListener('resize', () => resizeInputs());
$('#stop-button').addEventListener('click', () => {
  if (!$('#solve-button').disabled) return;
  solveRequest?.abort(); busy(false);
  status('Calculation stopped'); showEmpty('Calculation stopped');
  $('#solve-button').focus();
});
$('#language').addEventListener('change', event => applyLocale(event.target.value));
document.querySelectorAll('a[href="#definitions"]').forEach(link => link.addEventListener('click', () => {
  $('#definitions').open = true;
}));
document.querySelectorAll('[data-definition-math]').forEach(element => math(element, element.dataset.definitionMath));
window.SemiZeroVisuals?.mount({t});
window.SemiZeroTheme?.mount($('#theme-toggle'), t);
applyLocale(locale, false);
resizeInputs(true);
preview();
