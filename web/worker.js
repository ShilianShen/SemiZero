globalThis.window = globalThis;
importScripts('vendor/algebrite.js', 'solver.js');
self.onmessage = event => {
  try { self.postMessage({result: SemiZero.solve(event.data.data, event.data.preview)}); }
  catch (error) { self.postMessage({error: error.message || 'The calculation failed. Simplify the expression and try again.'}); }
};
