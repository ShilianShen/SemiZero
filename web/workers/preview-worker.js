globalThis.window = globalThis;
importScripts('../vendor/algebrite.js', '../engine/solver.js');
self.onmessage = event => {
  try {
    self.postMessage({result: SemiZero.preview(event.data.data)});
  } catch (error) {
    const key = error.key || 'The calculation failed. Simplify the expression and try again.';
    self.postMessage({error: error.key ? error.message : key, errorKey: key, errorParams: error.params || {}});
  }
};
