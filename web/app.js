const $ = (selector) => document.querySelector(selector);
const form = $('#problem-form');
const examples = {
  algebraic: { expression: 'x^2 - a', variable: 'x', parameters: 'a = sqrt(2)', domain: 'x >= 0' },
  rational: { expression: '(x^2 - 1)/(x - 1)', variable: 'x', parameters: '', domain: 'R' },
  empty: { expression: 'x^2 + 1', variable: 'x', parameters: '', domain: 'R' },
  identity: { expression: '(x - 1)/(x - 1) - 1', variable: 'x', parameters: '', domain: 'R' },
};
let previewTimer, previewRequest, solveRequest, revision = 0, lastResult = null, visibleSteps = 0;
const payload = () => Object.fromEntries(new FormData(form));

function math(element, latex) {
  if (window.katex) {
    window.katex.render(latex, element, { displayMode: true, throwOnError: false, trust: false, strict: 'ignore' });
  } else {
    element.textContent = latex;
  }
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
      timer = setTimeout(() => { cleanup(); reject(new Error('The calculation exceeded 8 seconds. Simplify the expression or parameters and try again.')); }, 8000);
      worker.onmessage = event => {
        cleanup();
        if (event.data.error) reject(new Error(event.data.error)); else resolve(event.data.result);
      };
      worker.onerror = () => { cleanup(); reject(new Error('The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.')); };
      worker.postMessage({data, preview:path.endsWith('preview')});
    } catch (error) { cleanup(); reject(error); }
  });
}

function status(text, state = '') {
  $('#result-status').textContent = text;
  $('#result-status').dataset.state = state;
}

async function preview() {
  previewRequest?.abort();
  previewRequest = new AbortController();
  const currentRevision = revision;
  $('#preview-status').textContent = 'Parsing';
  try {
    const result = await request('/api/preview', payload(), previewRequest.signal);
    if (currentRevision !== revision) return;
    math($('#formula-preview'), `f(${form.elements.variable.value}) = ${result.formula}`);
    const params = result.parameters.map(p => `${p.name} = ${p.latex}`);
    math($('#parameter-preview'), [...params, `\\Omega_0 = ${result.domain}`].join(',\\quad '));
    $('#preview-status').textContent = 'Syntax parsed';
  } catch (error) {
    if (error.name === 'AbortError' || currentRevision !== revision) return;
    $('#formula-preview').textContent = error.message;
    $('#formula-preview').style.fontSize = '14px';
    $('#parameter-preview').textContent = '';
    $('#preview-status').textContent = 'Check the input';
    return;
  }
  $('#formula-preview').style.fontSize = '';
}

function invalidate() {
  revision++;
  solveRequest?.abort();
  previewRequest?.abort();
  lastResult = null;
  $('#solution').hidden = true;
  $('#empty-state').hidden = false;
  $('#error-box').hidden = true;
  $('#copy-source').hidden = true;
  $('#solve-button').disabled = false;
  $('#solve-button span').textContent = 'Check and solve';
  status('Ready to solve');
  clearTimeout(previewTimer);
  previewTimer = setTimeout(preview, 400);
}

function renderSteps() {
  const list = $('#steps');
  list.replaceChildren();
  lastResult.steps.slice(0, visibleSteps).forEach((step, index) => {
    const li = document.createElement('li');
    li.className = index === visibleSteps - 1 ? 'active' : '';
    const title = document.createElement('h3'); title.textContent = step.title;
    const text = document.createElement('p'); text.textContent = step.text;
    const formula = document.createElement('div'); formula.className = 'math step-math';
    math(formula, step.latex);
    li.append(title, text, formula); list.append(li);
  });
  $('#step-count').textContent = `${visibleSteps} / ${lastResult.steps.length}`;
  $('#next-step').hidden = visibleSteps === lastResult.steps.length;
  $('#show-all').textContent = visibleSteps === lastResult.steps.length ? 'Collapse steps' : 'Show all steps';
}

form.addEventListener('input', invalidate);
form.addEventListener('submit', async event => {
  event.preventDefault();
  solveRequest?.abort();
  solveRequest = new AbortController();
  const currentRevision = ++revision;
  clearTimeout(previewTimer);
  preview();
  $('#solve-button').disabled = true;
  $('#solve-button span').textContent = 'Checking and solving...';
  $('#error-box').hidden = true;
  $('#solution').hidden = true;
  $('#empty-state').hidden = true;
  status('Computing');
  try {
    const result = await request('/api/solve', payload(), solveRequest.signal);
    if (currentRevision !== revision) return;
    lastResult = result;
    visibleSteps = 1;
    math($('#result-math'), `Z = ${result.result}`);
    $('#approximations').textContent = result.approximations.map((r, i) => `x${result.approximations.length > 1 ? i + 1 : ''} ≈ ${r.decimal}`).join('    /    ');
    $('#copy-result').textContent = 'Copy LaTeX';
    $('#copy-source').hidden = true;
    $('#solution').hidden = false;
    status(result.empty ? 'No real roots' : 'Solved', 'done');
    renderSteps();
  } catch (error) {
    if (error.name === 'AbortError' || currentRevision !== revision) return;
    $('#error-box').hidden = false;
    $('#error-box').textContent = error.message;
    status('Unable to solve', 'error');
    $('#empty-state').hidden = false;
  } finally {
    if (currentRevision === revision) {
      $('#solve-button').disabled = false;
      $('#solve-button span').textContent = 'Check and solve';
    }
  }
});

document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', () => {
  Object.entries(examples[button.dataset.example]).forEach(([name, value]) => { form.elements[name].value = value; });
  invalidate();
  form.elements.expression.focus();
}));
$('#next-step').addEventListener('click', () => { if (lastResult) { visibleSteps++; renderSteps(); } });
$('#show-all').addEventListener('click', () => { if (lastResult) { visibleSteps = visibleSteps === lastResult.steps.length ? 1 : lastResult.steps.length; renderSteps(); } });
$('#copy-result').addEventListener('click', async () => {
  if (!lastResult) return;
  try {
    await navigator.clipboard.writeText(`Z = ${lastResult.result}`);
    $('#copy-result').textContent = 'Copied';
  } catch {
    const source = $('#copy-source');
    source.hidden = false;
    source.value = `Z = ${lastResult.result}`;
    source.focus(); source.select();
    $('#copy-result').textContent = 'Copy the selected source below';
  }
});
preview();
