/* Verify cancellation, reuse, failure recovery, and offline worker routing. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {Worker: NodeWorker} = require('node:worker_threads');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
const clientSource = scripts.find(source => source.includes('globalThis.SemiZeroWorkerClient = class'));
assert.ok(clientSource, 'The worker client is embedded');
const error = (key, params = {}) => Object.assign(new Error(key), {key, params});
const aborted = {name: 'AbortError'};
function fixture(options = {maxCacheEntries: 0}) {
  const workers = [], urls = new Map(), timers = new Map(), reads = [];
  let nextTimer = 0, nextUrl = 0;
  class FakeWorker {
    constructor(url) { this.url = url; this.messages = []; workers.push(this); }
    postMessage(message) { this.messages.push(message); }
    terminate() { this.terminated = true; }
    reply(message) { this.onmessage({data: message}); }
  }
  const context = {
    Worker: FakeWorker, DOMException, TextEncoder, structuredClone,
    Blob: class { constructor(parts) { this.source = parts.join(''); } },
    URL: {
      createObjectURL(blob) { const url = `blob:${++nextUrl}`; urls.set(url, blob.source); return url; },
      revokeObjectURL(url) { assert.ok(urls.delete(url)); },
    },
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  vm.createContext(context); vm.runInContext(clientSource, context);
  const client = new context.SemiZeroWorkerClient({source: kind => { reads.push(kind); return kind; }, error, ...options});
  return {client, workers, urls, timers, reads};
}
async function lifecycle() {
  const {client, workers, urls, timers, reads} = fixture();
  const controller = new AbortController();
  const progress=[];
  let result = client.request(false, {formula: 'x=0'}, controller.signal, key=>progress.push(key));
  assert.equal(workers[0].messages[0].progress,true);
  workers[0].reply({progress:'Projecting polynomials'});
  assert.deepEqual(progress,['Projecting polynomials']);
  assert.equal(timers.size,1,'Progress does not settle the request or reset its timeout');
  workers[0].reply({result: {computed: true, value: 1}});
  assert.equal((await result).value, 1);
  controller.abort();
  assert.ok(!workers[0].terminated, 'Aborting a completed request preserves the idle engine');
  assert.equal(timers.size, 0);
  result = client.request(false, {formula: 'x=1'});
  assert.equal(workers.length, 1, 'The next solve reuses the worker');
  workers[0].reply({result: {computed: true, value: 2}});
  assert.equal((await result).value, 2);

  const solving = client.request(false, {formula: 'x=2'});
  const previewing = client.request(true, {formula: 'y=0'});
  assert.equal(workers.length, 2, 'Preview uses a separate worker');
  assert.equal(workers[1].messages[0].preview, true);
  workers[1].reply({result: {freeVariables: ['y']}});
  assert.deepEqual((await previewing).freeVariables, ['y']);
  workers[0].reply({result: {computed: true}});
  await solving;

  const active = new AbortController();
  const canceled = client.request(false, {}, active.signal);
  const staleReply = workers[0].onmessage;
  active.abort();
  await assert.rejects(canceled, aborted);
  assert.ok(workers[0].terminated, 'Cancellation stops running computation');
  result = client.request(false, {});
  staleReply({data: {result: {computed: true, stale: true}}});
  workers[2].reply({result: {computed: true, fresh: true}});
  assert.equal((await result).fresh, true, 'An old worker cannot settle a replacement request');
  assert.equal(urls.size, 2, 'Replacement workers reuse their existing source URLs');
  assert.deepEqual(reads, ['solve', 'preview']);

  const timedOut = client.request(false, {});
  assert.equal(timers.size, 1);
  [...timers.values()][0]();
  await assert.rejects(timedOut, /exceeded 30 seconds/);
  assert.ok(workers[2].terminated);
  result = client.request(false, {});
  workers[3].reply({result: {computed: false, reason: 'limit'}});
  assert.equal((await result).computed, false);
  assert.ok(workers[3].terminated, 'An inconclusive engine is discarded');

  result = client.request(false, {});
  workers[4].reply({error: 'bad input', errorKey: 'bad input', errorParams: {name: 'x'}});
  await assert.rejects(result, caught => caught.key === 'bad input' && caught.params.name === 'x');
  assert.ok(workers[4].terminated);
  result = client.request(false, {});
  workers[5].onerror({});
  await assert.rejects(result, /could not start/);
  assert.ok(workers[5].terminated);

  const old = client.request(true, {});
  result = client.request(true, {});
  await assert.rejects(old, aborted);
  assert.ok(workers[1].terminated, 'A new preview terminates the pending preview');
  workers[6].reply({result: {freeVariables: []}});
  await result;
  workers[6].onmessageerror({});
  assert.ok(workers[6].terminated, 'An idle worker with a transport error is discarded');

  const alreadyAborted = new AbortController(); alreadyAborted.abort();
  await assert.rejects(client.request(false, {}, alreadyAborted.signal), aborted);
  assert.equal(workers.length, 7);
  const disposed = client.request(false, {});
  client.dispose();
  await assert.rejects(disposed, aborted);
  assert.equal(urls.size, 0); assert.equal(timers.size, 0);
  assert.ok(workers.every(worker => worker.terminated));
  result = client.request(true, {});
  workers.at(-1).reply({result: {freeVariables: []}});
  await result;
  client.dispose();
  assert.equal(urls.size, 0, 'A restored page can create new workers after disposal');

  const fallback = fixture();
  fallback.client.source = () => null;
  result = fallback.client.request(true, {});
  assert.equal(fallback.workers[0].url, 'workers/preview-worker.js');
  fallback.workers[0].reply({result: {}}); await result;
  result = fallback.client.request(false, {});
  assert.equal(fallback.workers[1].url, 'workers/worker.js');
  fallback.workers[1].reply({result: {computed: true}}); await result;
  fallback.client.dispose();
}

async function caching() {
  const {client,workers,timers} = fixture({maxCacheEntries: 2});
  const a={formula:'x=0',parameters:''},b={formula:'x=0',parameters:'a=1'},c={formula:'x=1',parameters:''};
  async function fill(data,value) {
    const pending=client.request(false,data);
    workers.at(-1).reply({result:{computed:true,nested:{value}}});
    return pending;
  }
  const first=await fill(a,1);
  first.nested.value=99;
  let cached=await client.request(false,a);
  assert.equal(cached.nested.value,1,'Consumer mutations do not alter the cache');
  cached.nested.value=88;
  assert.equal((await client.request(false,a)).nested.value,1);
  assert.equal(workers[0].messages.length,1,'Cache hits do not send work to the engine');
  assert.equal(timers.size,0,'Cache hits leave no timeout behind');
  await fill(b,2);
  await client.request(false,a);
  await fill(c,3);
  const before=workers[0].messages.length;
  await fill(b,4);
  assert.equal(workers[0].messages.length,before+1,'Least recently used results are evicted');
  assert.equal((await client.request(false,c)).nested.value,3,'Different formulas have distinct cache keys');
  const active=client.request(false,{formula:'x=2'});
  const staleReply=workers[0].onmessage;
  const restored=client.request(false,c);
  await assert.rejects(active,aborted);
  assert.equal((await restored).nested.value,3);
  assert.ok(workers[0].terminated,'A cache hit still cancels previous active computation');
  staleReply({data:{result:{computed:true,nested:{value:999}}}});
  const recomputed=client.request(false,{formula:'x=2'});
  assert.equal(workers.length,2,'Canceled stale replies are never cached');
  workers[1].reply({result:{computed:true,nested:{value:5}}});
  assert.equal((await recomputed).nested.value,5);
  const controller=new AbortController();controller.abort();
  await assert.rejects(client.request(false,c,controller.signal),aborted);
  client.dispose();
  assert.equal(client.cacheBytes,0);assert.equal(client.cache.size,0);

  const bounded=fixture({maxCacheEntries:10,maxCacheBytes:180});
  for(let i=0;i<5;i++) {
    const pending=bounded.client.request(false,{formula:`x=${i}`});
    bounded.workers.at(-1).reply({result:{computed:true,value:i}});await pending;
    assert.ok(bounded.client.cacheBytes<=180);
  }
  assert.ok(bounded.client.cache.size<5,'The serialized byte budget also evicts results');
  const oversized={formula:'x=100'};
  let pending=bounded.client.request(false,oversized);
  bounded.workers.at(-1).reply({result:{computed:true,value:'x'.repeat(200)}});await pending;
  const sent=bounded.workers.at(-1).messages.length;
  pending=bounded.client.request(false,oversized);
  assert.equal(bounded.workers.at(-1).messages.length,sent+1,'Oversized results are not cached');
  bounded.workers.at(-1).reply({result:{computed:false}});await pending;
  const failed=bounded.client.request(false,oversized);
  assert.equal(bounded.workers.length,2,'Inconclusive results are recomputed in a fresh worker');
  bounded.workers.at(-1).reply({result:{computed:true}});await failed;
  bounded.client.dispose();
}

async function offline() {
  const sources = Object.fromEntries(['parser', 'preview', 'solver'].map(kind => [kind, html.match(new RegExp(`<script id="${kind}-source" type="text/plain">([\\s\\S]*?)</script>`))[1]]));
  const urls = new Map(), workers = [];
  class Worker {
    constructor(url) {
      this.native = new NodeWorker(`
        const {parentPort} = require('node:worker_threads');
        globalThis.self = globalThis;
        self.location = {href: 'file:///offline-worker.js'};
        globalThis.fetch = () => {throw new Error('Unexpected network request');};
        // Local-file Safari workers can reject Blob reads. Decompression must
        // consume the embedded bytes directly through an in-memory stream.
        globalThis.Blob = class {
          stream() { throw new DOMException('The I/O read operation failed.', 'NotReadableError'); }
          arrayBuffer() { throw new DOMException('The I/O read operation failed.', 'NotReadableError'); }
        };
        self.postMessage = message => parentPort.postMessage(message);
        ${urls.get(url)}
        parentPort.on('message', data => self.onmessage({data}));
      `, {eval: true});
      this.native.on('message', data => this.onmessage?.({data}));
      this.native.on('error', err => { console.error(err); this.onerror?.(err); });
      workers.push(this);
    }
    postMessage(message) { this.sent=(this.sent||0)+1; this.native.postMessage(message); }
    terminate() { this.native.terminate(); }
  }
  const context = {
    Worker, DOMException, setTimeout, clearTimeout, TextEncoder, structuredClone,
    Blob: class { constructor(parts) { this.source = parts.join(''); } },
    URL: {
      createObjectURL(blob) { const url = `blob:${urls.size}`; urls.set(url, blob.source); return url; },
      revokeObjectURL(url) { urls.delete(url); },
    },
  };
  vm.createContext(context); vm.runInContext(clientSource, context);
  vm.runInContext(scripts[1],context);
  const client = new context.SemiZeroWorkerClient({source: kind => sources.parser + '\n;\n' + sources[kind === 'solve' ? 'solver' : kind], error});
  try {
    const phases=[];
    const solve = client.request(false, {formula: 'exists y: (y^2=x)'},undefined,key=>phases.push(key));
    const preview = await client.request(true, {formula: 'forall t: (t^2>=0)'});
    assert.deepEqual(preview.freeVariables, []);
    assert.equal((await solve).computed, true);
    for(const key of ['Loading exact engine','Initializing exact engine','Projecting polynomials','Isolating roots and lifting','Constructing the result','Formatting the result']) assert.ok(phases.includes(key),`Missing real engine phase: ${key}`);
    for(const key of phases) assert.ok(context.SemiZeroI18n.keys.includes(key),`Missing phase translation: ${key}`);
    const alternating = await client.request(false, {formula: 'exists y: (forall z: (y^2 <= 2 and z^2 + y >= x))', parameters: 'a=sqrt(2)'});
    assert.equal(alternating.computed, true);
    assert.equal(alternating.result, '\\left(-\\infty,\\;\\sqrt{2}\\right]');
    assert.equal(workers.length, 2, 'Real requests retain one preview and one solve worker');
    await assert.rejects(client.request(true, {formula: 'exists :'}));
    assert.deepEqual((await client.request(true, {formula: 'x=0'})).freeVariables, ['x']);
    assert.equal(workers.length, 3, 'A parser failure recreates only the preview worker');
    assert.equal((await client.request(false, {formula: 'forall x: (x^2>=0)'})).truth, true);
    assert.equal(workers.length, 3, 'Preview failure leaves the CAD worker usable');
    const sent=workers[0].sent;
    assert.equal((await client.request(false, {formula: 'forall x: (x^2>=0)'})).truth,true);
    assert.equal(workers[0].sent,sent,'Repeated real calculations use the cached successful result');
  } finally { client.dispose(); }
  assert.equal(urls.size, 0);
}

(async () => {
  await lifecycle();
  await caching();
  await offline();
  console.log('Worker reuse, preview isolation, cancellation, timeout, failure recovery, disposal, and offline integration passed.');
})().catch(caught => { console.error(caught); process.exitCode = 1; });
