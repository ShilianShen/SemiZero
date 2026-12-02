/* Restore the palette before styles load, including when storage is unavailable. */
globalThis.SemiZeroTheme = (() => {
  'use strict';
  const modes = ['system', 'light', 'dark'];
  const labels = {system:'Theme: System', light:'Theme: Light', dark:'Theme: Dark'};
  const storageKey = 'semizero.theme';
  const system = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  let mode = 'system', button, translate = key => key;
  try {
    const saved = localStorage.getItem(storageKey);
    if (modes.includes(saved)) mode = saved;
  } catch { /* Local files and private browsing may block storage. */ }

  function render() {
    if (!button) return;
    button.textContent = translate(labels[mode]);
    const next = modes[(modes.indexOf(mode) + 1) % modes.length];
    button.setAttribute('aria-label', `${translate(labels[mode])}. ${translate(labels[next])}`);
    button.title = translate('Switch theme: System, Light, Dark');
  }
  function apply() {
    const dark = mode === 'dark' || (mode === 'system' && system?.matches);
    if (mode === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', mode);
    document.querySelector('meta[name="theme-color"]').content = dark ? '#111212' : '#f2ecdf';
    render();
  }
  function cycle() {
    mode = modes[(modes.indexOf(mode) + 1) % modes.length];
    try { localStorage.setItem(storageKey, mode); } catch { /* Apply without persistence. */ }
    apply();
  }
  system?.addEventListener('change', () => { if (mode === 'system') apply(); });
  apply();
  return Object.freeze({
    mount(element, t) {
      button = element;
      translate = t;
      button.disabled = false;
      button.addEventListener('click', cycle);
      render();
    },
    render,
  });
})();
