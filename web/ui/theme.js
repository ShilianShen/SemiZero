/* Read the system palette once before styles load; later changes are manual. */
globalThis.SemiZeroTheme = (() => {
  'use strict';
  const labels = {light:'Theme: Light', dark:'Theme: Dark'};
  let mode = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let button, translate = key => key;

  function render() {
    if (!button) return;
    button.textContent = translate(labels[mode]);
    const action = translate(mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    button.setAttribute('aria-label', action);
    button.title = action;
  }
  function apply() {
    const dark = mode === 'dark';
    document.documentElement.setAttribute('data-theme', mode);
    document.querySelector('meta[name="theme-color"]').content = dark ? '#111212' : '#f2ecdf';
    render();
    globalThis.SemiZeroWiki?.renderGraph();
  }
  function cycle() {
    mode = mode === 'dark' ? 'light' : 'dark';
    apply();
  }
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
