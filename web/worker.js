globalThis.window = globalThis;
importScripts('vendor/algebrite.js', 'solver.js', 'vendor/reduce-runtime.js', 'simplify.js', 'cad.js');
// BEGIN_SOURCE_ASSETS
async function prepareCadResources() {
  if (globalThis.SemiZeroCADWasm) return;
  const [wasm, program] = await Promise.all([
    fetch('vendor/reduce.wasm').then(response => response.arrayBuffer()),
    fetch('cad.red').then(response => response.text()),
  ]);
  globalThis.SemiZeroCADWasm = new Uint8Array(wasm);
  globalThis.SemiZeroCADProgram = program;
}
// END_SOURCE_ASSETS
self.onmessage = async event => {
  const progress = event.data.progress ? key => self.postMessage({progress:key}) : () => {};
  try {
    let result;
    if (event.data.preview) result = SemiZero.preview(event.data.data);
    else {
      progress('Loading exact engine');
      await prepareCadResources();
      result = await SemiZeroCAD.solve(event.data.data, progress);
    }
    self.postMessage({result});
  } catch (error) {
    const key = error.key || 'The calculation failed. Simplify the expression and try again.';
    self.postMessage({error: error.key ? error.message : key, errorKey: key, errorParams: error.params || {}});
  }
};
