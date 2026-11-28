globalThis.window = globalThis;
importScripts('vendor/algebrite.js', 'solver.js');
self.onmessage = event => {
  try { self.postMessage({result: SemiZero.solve(event.data.data, event.data.preview)}); }
  catch (error) {
    const key = error.key || 'The calculation failed. Simplify the expression and try again.';
    self.postMessage({error: error.key ? error.message : key, errorKey: key, errorParams: error.params || {}});
  }
};
