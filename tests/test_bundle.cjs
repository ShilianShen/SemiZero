/* Verify byte preservation, lazy loading, and the asynchronous offline startup. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {gzipSync} = require('node:zlib');
const {Worker} = require('node:worker_threads');
const {html, assets, decode, loaderSource, bundle, scripts} = require('./helpers/standalone.cjs');
const root = path.resolve(__dirname, '..');
const clientFiles = ['vendor/katex.min.js', 'ui/i18n.js', 'workers/worker-client.js', 'ui/math.js', 'ui/cell-table.js', 'ui/visuals.js', 'ui/app.js', 'ui/wiki.js'];
assert.deepEqual(scripts, clientFiles.map(name => fs.readFileSync(path.join(root, 'web', name), 'utf8')), 'Client scripts preserve source bytes and dependency order');
assert.deepEqual(decode('wasm-source'), fs.readFileSync(path.join(root, 'web/vendor/reduce.wasm')));
const graph = html.match(/id="wiki-dependency-graph" data-graph-en-us="data:image\/svg\+xml;base64,([^"]+)"/);
assert.ok(graph, 'The wiki dependency graph is available offline');
assert.deepEqual(Buffer.from(graph[1], 'base64'), fs.readFileSync(path.join(root, 'web/wiki/cad-dependencies.svg')));
for (const locale of ['zh-CN','de-DE','ru-RU','ja-JP']) {
  const asset = html.match(new RegExp(`data-graph-${locale.toLowerCase()}="data:image/svg\\+xml;base64,([^"]+)"`));
  assert.ok(asset, `Wiki graph is embedded for ${locale}`);
  assert.deepEqual(Buffer.from(asset[1], 'base64'), fs.readFileSync(path.join(root, `web/wiki/cad-dependencies.${locale}.svg`)));
}
assert.ok(Buffer.byteLength(html) < 8000000, 'Keep the complete offline bundle below 8 MB');
assert.ok(html.includes('<main inert>'), 'Interaction waits for client initialization');
assert.ok(bundle.workerSource('preview').length < 300000, 'Preview excludes the large CAD payload');
assert.ok(!bundle.workerSource('preview').includes('"wasm":'), 'Preview never unpacks WebAssembly');
assert.ok(bundle.workerSource('solve').includes('"wasm":'), 'Only calculation workers receive the exact engine');

// Independent encoder for boundary fixtures; production only implements decoding.
function pack(raw) {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;:=>?@^_`{|}~';
  const compressed = gzipSync(raw);
  let data = '';
  for (let offset = 0; offset < compressed.length; offset += 4) {
    const count = Math.min(4, compressed.length - offset), word = Buffer.alloc(4);
    compressed.copy(word, 0, offset, offset + count);
    let value = word.readUInt32BE(0), digits = '';
    for (let i = 0; i < 5; i++) { digits = alphabet[value % 85] + digits; value = Math.floor(value / 85); }
    data += digits.slice(0, count + 1);
  }
  return {data, size: raw.length};
}
function fixture(overrides = new Map(), failDecompression = false) {
  const elements = new Map([...assets].map(([id, asset]) => [id, {dataset: {bytes: String(asset.size)}, textContent: asset.data}]));
  for (const [id, value] of overrides) elements.set(id, value && {dataset: {bytes: String(value.size)}, textContent: value.data});
  const main = {inert: true}, listeners = new Set(), appended = [];
  elements.set('problem-form', {addEventListener(type, listener) { assert.equal(type, 'submit'); listeners.add(listener); }, removeEventListener(type, listener) { listeners.delete(listener); }});
  elements.set('error-box', {hidden: true}); elements.set('solve-button', {disabled: false});
  const context = {ReadableStream, DecompressionStream: failDecompression ? undefined : DecompressionStream, Response, TextDecoder, document: {
    getElementById(id) { return elements.get(id); },
    querySelector(selector) { assert.equal(selector, 'main'); return main; },
    createElement(tag) { assert.equal(tag, 'script'); return {}; },
    body: {append(script) { appended.push(script.textContent); vm.runInContext(script.textContent, context); }},
  }};
  vm.createContext(context); vm.runInContext(loaderSource, context);
  return {context, elements, main, listeners, appended, bundle: context.SemiZeroBundle};
}
async function codec() {
  // Exercise empty data, binary zeros, high bytes, Unicode, and every tail length.
  for (let size = 0; size < 260; size++) {
    const raw = Buffer.from(Array.from({length: size}, (_, i) => (i * 193 + size) % 256));
    const {data} = pack(raw);
    assert.ok(!data.includes('<'), 'Data cannot terminate a raw HTML script element');
    assert.deepEqual(Buffer.from(await bundle.unpack(data, raw.length)), raw);
  }
  const unicode = Buffer.from('x_2 = \\sqrt{2}; \u03bb; \u4e2d\u6587');
  const packed = pack(unicode);
  assert.deepEqual(Buffer.from(await bundle.unpack(packed.data, packed.size)), unicode);
  for (const [id, asset] of assets) {
    assert.deepEqual(Buffer.from(await bundle.unpack(asset.data, asset.size)), decode(id));
  }
  for (const bad of ['0', '0000/', '~~~~~', '\u0080\u0080']) await assert.rejects(bundle.unpack(bad, 0), /Invalid embedded asset encoding/);
  await assert.rejects(bundle.unpack(packed.data, packed.size + 1), /size mismatch/);
  await assert.rejects(bundle.unpack('00000', 0), 'Invalid gzip data rejects initialization');
}
async function startup() {
  const raw = Buffer.from(JSON.stringify(['globalThis.loaded=[1];', 'globalThis.loaded.push(2);']));
  const packed = pack(raw), page = fixture(new Map([['client-source', packed]]));
  const pending = page.bundle.start();
  assert.equal(page.main.inert, true);
  const submit = {preventDefault() { this.prevented = true; }};
  for (const listener of page.listeners) listener(submit);
  assert.equal(submit.prevented, true, 'No form navigation during decompression');
  await pending;
  assert.equal(page.main.inert, false);
  assert.equal(page.listeners.size, 0);
  assert.deepEqual(Array.from(page.context.loaded), [1, 2], 'Dependencies execute in order');
  assert.equal(page.elements.get('solve-button').disabled, false);
  for (const overrides of [new Map([['client-source', null]]), new Map([['client-source', {...packed, size: -1}]]), new Map([['client-source', {...packed, data: '0'}]])]) {
    const failed = fixture(overrides);
    await assert.rejects(failed.bundle.start());
    assert.equal(failed.main.inert, false);
    assert.equal(failed.elements.get('solve-button').disabled, true);
    assert.equal(failed.elements.get('error-box').hidden, false);
    assert.match(failed.elements.get('error-box').textContent, /could not start/);
  }
  const unavailable = fixture(new Map([['client-source', packed]]), true);
  await assert.rejects(unavailable.bundle.start());
  assert.equal(unavailable.elements.get('error-box').hidden, false, 'Unavailable decompression has a visible failure state');
}
async function workerFailure() {
  const bad = fixture(new Map([['parser-source', {data: '0', size: 1}]]));
  const worker = new Worker(`
    const {parentPort} = require('node:worker_threads');
    globalThis.self = globalThis;
    self.postMessage = message => parentPort.postMessage(message);
    ${bad.bundle.workerSource('preview')}
    parentPort.on('message', data => self.onmessage({data}));
  `, {eval: true});
  try {
    const reply = () => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Bootstrap failure response timed out')), 5000);
      worker.once('error', reject);
      worker.once('message', message => { clearTimeout(timer); resolve(message); });
      worker.postMessage({preview: true, data: {formula: 'x=0'}});
    });
    assert.match((await reply()).error, /could not start the solver/, 'The initial queued request receives a startup failure');
    assert.match((await reply()).error, /could not start the solver/, 'Later requests also receive the failure');
  } finally { await worker.terminate(); }
}
(async () => {
  await codec(); await startup(); await workerFailure();
  console.log('Compressed assets preserve every byte; codec boundaries, lazy preview, ordered startup, failure recovery, and offline size budget passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
