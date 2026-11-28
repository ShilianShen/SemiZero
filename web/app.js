const $ = (selector) => document.querySelector(selector);
const form = $('#problem-form');
const i18n = window.SemiZeroI18n;
const storageKey = 'semizero.locale';
let savedLocale;
try { savedLocale = localStorage.getItem(storageKey); } catch { /* Storage may be unavailable for local files. */ }
let locale = i18n.detect(savedLocale, navigator.languages || [navigator.language]);
const t = (key, params) => i18n.t(key, locale, params);
const examples = {
  algebraic: {formula:'x^2 - a = 0 and x >= 0',parameters:'a = sqrt(2)'},
  rational: {formula:'x^2 <= 1 and y >= 0 and z <= 2',parameters:''},
  empty: {formula:'exists t: (t^2 = a)',parameters:'a = sqrt(2)'},
  identity: {formula:'forall t: (t^2 >= 0)',parameters:''},
  alternating: {formula:'exists y: forall z: (y^2<=2 and z^2+y>=x)',parameters:''},
  piecewise: {formula:'exists y: (y^2 = x)',parameters:''},
};
let lastPreview = null;
let previewTimer, previewRequest, solveRequest, revision = 0, lastResult = null, visibleSteps = 0;
let previewKey = 'Parsing', previewError = null, solveError = null;
let statusKey = 'Awaiting input', statusState = '', copyKey = 'Copy LaTeX';
const payload = () => Object.fromEntries(new FormData(form));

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
  if (window.katex) {
    window.katex.render(latex, element, { displayMode: true, throwOnError: false, trust: false, strict: 'ignore' });
  } else element.textContent = latex;
}
function request(path, data, signal) {
  return new Promise((resolve, reject) => {
    const source = $('#solver-source');
    let url, worker, timer;
    const cleanup = () => {
      clearTimeout(timer); worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => { cleanup(); reject(new DOMException('Canceled', 'AbortError')); };
    if (signal?.aborted) { abort(); return; }
    try {
      if (source) url = URL.createObjectURL(new Blob([source.textContent], {type:'text/javascript'}));
      worker = new Worker(url || 'worker.js');
      signal?.addEventListener('abort', abort, {once:true});
      timer = setTimeout(() => {
        cleanup();
        reject(calculationError('The calculation exceeded 30 seconds. Simplify the expression or parameters and try again.'));
      }, 30000);
      worker.onmessage = event => {
        cleanup();
        if (event.data.error) reject(calculationError(event.data.errorKey, event.data.errorParams));
        else resolve(event.data.result);
      };
      worker.onerror = () => {
        cleanup();
        reject(calculationError('The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.'));
      };
      worker.postMessage({data, preview:path.endsWith('preview')});
    } catch (error) { cleanup(); reject(error); }
  });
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
  $('#approximations').textContent = lastResult.approximations.map((r, i) =>
    `${lastResult.freeVariables[0] || ''}${lastResult.approximations.length > 1 ? i + 1 : ''} ≈ ${t(r.decimal)}`
  ).join('    /    ');
}
function appendStepDetails(parent, details = []) {
  for (const detail of details) {
    if (detail.text) {
      const description = document.createElement('p'); description.className = 'cell-description';
      description.textContent = t(detail.text, detail.params); parent.append(description);
    }
    if (detail.latex) {
      const row = document.createElement('div'); row.className = 'math step-math step-detail';
      math(row, detail.latex); parent.append(row);
    }
  }
}
function renderDecompositionTree(nodes) {
  const list = document.createElement('ol'); list.className = 'decomposition-tree';
  for (const node of nodes) {
    const item = document.createElement('li'); item.className = 'decomposition-node';
    const title = document.createElement('h4'); title.textContent = t(node.title, node.params);
    const state = document.createElement('span'); state.className = 'step-state'; state.dataset.state = node.state;
    state.textContent = t({done:'Completed',skipped:'Not required',blocked:'Blocked',pending:'Not reached'}[node.state]);
    title.append(state); item.append(title);
    if (node.text) { const text = document.createElement('p'); text.textContent = t(node.text); item.append(text); }
    if (node.latex) { const formula = document.createElement('div'); formula.className = 'math step-math'; math(formula, node.latex); item.append(formula); }
    appendStepDetails(item, node.details);
    if (node.children?.length) item.append(renderDecompositionTree(node.children));
    list.append(item);
  }
  return list;
}
function renderSteps() {
  const list = $('#steps');
  list.replaceChildren();
  lastResult.steps.slice(0, visibleSteps).forEach((step, index) => {
    const li = document.createElement('li');
    li.className = index === visibleSteps - 1 ? 'active' : '';
    const title = document.createElement('h3'); title.textContent = t(step.title);
    const text = document.createElement('p'); text.textContent = t(step.text);
    const formula = document.createElement('div'); formula.className = 'math step-math';
    math(formula, step.latex);
    const state = document.createElement('span');
    state.className = 'step-state'; state.dataset.state = step.state;
    state.textContent = t({done:'Completed',skipped:'Not required',blocked:'Blocked',pending:'Not reached'}[step.state]);
    title.append(state);
    li.append(title, text, formula);
    appendStepDetails(li, step.details);
    if (step.tree?.length) li.append(renderDecompositionTree(step.tree));
    list.append(li);
  });
  $('#step-count').textContent = `${visibleSteps} / ${lastResult.steps.length}`;
  $('#next-step').hidden = visibleSteps === lastResult.steps.length;
  $('#show-all').textContent = t(visibleSteps === lastResult.steps.length ? 'Collapse steps' : 'Show all steps');
}
function applyLocale(next, persist = true) {
  locale = i18n.normalize(next) || 'en-US';
  if (persist) {
    try { localStorage.setItem(storageKey, locale); } catch { /* The current session still works without persistence. */ }
  }
  document.documentElement.lang = locale;
  document.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  for (const attribute of ['aria-label', 'title', 'content']) {
    document.querySelectorAll(`[data-i18n-${attribute}]`).forEach(element => {
      element.setAttribute(attribute, t(element.getAttribute(`data-i18n-${attribute}`)));
    });
  }
  $('#language').value = locale;
  status(statusKey, statusState);
  previewStatus(previewKey);
  $('#solve-button span').textContent = t($('#solve-button').disabled ? 'Checking and solving...' : 'Check and solve');
  $('#copy-result').textContent = t(copyKey);
  $('#show-all').textContent = t('Show all steps');
  if (previewError) $('#formula-preview').textContent = errorText(previewError);
  if (solveError) $('#error-box').textContent = errorText(solveError);
  renderVariableSummary();
  if (lastResult) { renderSteps(); renderApproximations(); $('#result-explanation').textContent = lastResult.reason ? t(lastResult.reason) : ''; }
}
function renderVariableSummary() {
  $('#variable-summary').textContent = !lastPreview ? '' : lastPreview.freeVariables.length ? t('Free variables: {variables}', {variables:lastPreview.freeVariables.join(', ')}) : t('Closed sentence (no free variables)');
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
  lastResult = null; solveError = null; copyKey = 'Copy LaTeX';
  if (previewError) $('#formula-preview').textContent = '';
  previewError = null;
  previewStatus('Parsing');
  $('#solution').hidden = true;
  $('#empty-state').hidden = false;
  $('#error-box').hidden = true;
  $('#copy-source').hidden = true;
  $('#solve-button').disabled = false;
  $('#solve-button span').textContent = t('Check and solve');
  status('Ready to solve');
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
  preview();
  lastResult = null; solveError = null;
  $('#solve-button').disabled = true;
  $('#solve-button span').textContent = t('Checking and solving...');
  $('#error-box').hidden = true;
  $('#solution').hidden = true;
  $('#empty-state').hidden = true;
  status('Computing');
  try {
    const result = await request('/api/solve', payload(), solveRequest.signal);
    if (currentRevision !== revision) return;
    lastResult = result; visibleSteps = 1; copyKey = 'Copy LaTeX';
    math($('#result-math'), `${result.resultLabel} = ${result.result}`);
    $('#qe-result').hidden = !result.computed || !result.quantifierFree;
    if (!$('#qe-result').hidden) math($('#qe-math'), `${result.signature}\\iff ${result.quantifierFree}`);
    renderApproximations();
    $('#copy-result').textContent = t(copyKey);
    $('#copy-source').hidden = true;
    $('#solution').hidden = false;
    $('#result-explanation').textContent = result.reason ? t(result.reason) : '';
    status(!result.computed ? 'Not computed' : result.truth === true ? 'True' : result.truth === false ? 'False' : result.empty ? 'Empty set' : 'Computed', result.computed ? 'done' : '');
    renderSteps();
  } catch (error) {
    if (error.name === 'AbortError' || currentRevision !== revision) return;
    solveError = error;
    $('#error-box').hidden = false;
    $('#error-box').textContent = errorText(error);
    status('Unable to solve', 'error');
    $('#empty-state').hidden = false;
  } finally {
    if (currentRevision === revision) {
      $('#solve-button').disabled = false;
      $('#solve-button span').textContent = t('Check and solve');
    }
  }
});
document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', () => {
  Object.entries(examples[button.dataset.example]).forEach(([name, value]) => { form.elements[name].value = value; });
  invalidate(); form.elements.formula.focus();
}));
$('#next-step').addEventListener('click', () => { if (lastResult) { visibleSteps++; renderSteps(); } });
$('#show-all').addEventListener('click', () => { if (lastResult) { visibleSteps = visibleSteps === lastResult.steps.length ? 1 : lastResult.steps.length; renderSteps(); } });
$('#copy-result').addEventListener('click', async () => {
  if (!lastResult) return;
  const captured = lastResult, text = `${captured.resultLabel} = ${captured.result}`;
  try {
    await navigator.clipboard.writeText(text);
    if (lastResult !== captured) return;
    copyKey = 'Copied';
  } catch {
    if (lastResult !== captured) return;
    const source = $('#copy-source');
    source.hidden = false; source.value = text;
    source.focus(); source.select();
    copyKey = 'Copy the selected source below';
  }
  $('#copy-result').textContent = t(copyKey);
});
$('#language').addEventListener('change', event => applyLocale(event.target.value));
document.querySelectorAll('a[href="#definitions"]').forEach(link => link.addEventListener('click', () => {
  $('#definitions').open = true;
}));
document.querySelectorAll('[data-definition-math]').forEach(element => math(element, element.dataset.definitionMath));
applyLocale(locale, false);
preview();
