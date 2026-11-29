/* Keep successful workers warm; terminate active work on cancellation or failure. */
globalThis.SemiZeroWorkerClient = class {
  constructor({source, error, timeout = 30000, maxCacheEntries = 4, maxCacheBytes = 2097152}) {
    this.source = source;
    this.error = error;
    this.timeout = timeout;
    this.channels = {preview: {}, solve: {}};
    this.cache = new Map();
    this.cacheBytes = 0;
    this.maxCacheEntries = maxCacheEntries;
    this.maxCacheBytes = maxCacheBytes;
  }
  remember(key, result) {
    if (!key || this.maxCacheEntries <= 0 || result?.computed !== true) return;
    try {
      const bytes = new TextEncoder().encode(key + JSON.stringify(result)).byteLength;
      if (bytes > this.maxCacheBytes) return;
      // Isolate cached results from mutations made by a consumer.
      const value = structuredClone(result);
      if (this.cache.has(key)) {
        this.cacheBytes -= this.cache.get(key).bytes;
        this.cache.delete(key);
      }
      while (this.cache.size >= this.maxCacheEntries || this.cacheBytes + bytes > this.maxCacheBytes) {
        const oldest = this.cache.keys().next().value;
        this.cacheBytes -= this.cache.get(oldest).bytes;
        this.cache.delete(oldest);
      }
      this.cache.set(key, {value, bytes});
      this.cacheBytes += bytes;
    } catch { /* Caching must not turn a successful calculation into an error. */ }
  }
  stop(channel) {
    if (!channel.worker) return;
    channel.worker.onmessage = channel.worker.onerror = channel.worker.onmessageerror = null;
    channel.worker.terminate();
    channel.worker = null;
  }
  request(preview, data, signal, progress) {
    const canceled = () => new DOMException('Canceled', 'AbortError');
    if (signal?.aborted) return Promise.reject(canceled());
    const kind = preview ? 'preview' : 'solve', channel = this.channels[kind];
    channel.pending?.cancel();
    let cacheKey;
    if (!preview && this.maxCacheEntries > 0) {
      try { cacheKey = JSON.stringify(data); } catch { /* Unserializable input is not cached. */ }
      const cached = this.cache.get(cacheKey);
      if (cached) {
        this.cache.delete(cacheKey); this.cache.set(cacheKey, cached);
        return Promise.resolve(structuredClone(cached.value));
      }
    }
    return new Promise((resolve, reject) => {
      let timer, settled = false;
      const finish = (error, result, discard = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        channel.pending = null;
        if (discard) this.stop(channel);
        if (error) reject(error);
        else {
          if (!preview) this.remember(cacheKey, result);
          resolve(result);
        }
      };
      const abort = () => finish(canceled(), undefined, true);
      channel.pending = {finish, cancel: abort, progress};
      signal?.addEventListener('abort', abort, {once: true});
      timer = setTimeout(() => finish(this.error('The calculation exceeded 30 seconds. Simplify the expression or parameters and try again.'), undefined, true), this.timeout);
      try {
        if (!channel.worker) {
          if (!channel.url) {
            const source = this.source(kind);
            if (source) channel.url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
          }
          const worker = new Worker(channel.url || (preview ? 'workers/preview-worker.js' : 'workers/worker.js'));
          channel.worker = worker;
          worker.onmessage = event => {
            if (channel.worker !== worker) return;
            const message = event.data;
            if (typeof message.progress === 'string') {
              channel.pending?.progress?.(message.progress);
              return;
            }
            const failed = !!message.error || (!preview && message.result?.computed !== true);
            channel.pending?.finish(message.error ? this.error(message.errorKey, message.errorParams) : null, message.result, failed);
          };
          worker.onerror = worker.onmessageerror = () => {
            if (channel.worker !== worker) return;
            if (channel.pending) channel.pending.finish(this.error('The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.'), undefined, true);
            else this.stop(channel);
          };
        }
        channel.worker.postMessage({data, preview, progress: !preview && typeof progress === 'function'});
      } catch (error) { finish(error, undefined, true); }
    });
  }
  dispose() {
    for (const channel of Object.values(this.channels)) {
      channel.pending?.cancel();
      this.stop(channel);
      if (channel.url) URL.revokeObjectURL(channel.url);
      channel.url = null;
    }
    this.cache.clear(); this.cacheBytes = 0;
  }
};
