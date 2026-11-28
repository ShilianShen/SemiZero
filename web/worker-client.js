/* Keep successful workers warm; terminate active work on cancellation or failure. */
globalThis.SemiZeroWorkerClient = class {
  constructor({source, error, timeout = 30000}) {
    this.source = source;
    this.error = error;
    this.timeout = timeout;
    this.channels = {preview: {}, solve: {}};
  }
  stop(channel) {
    if (!channel.worker) return;
    channel.worker.onmessage = channel.worker.onerror = channel.worker.onmessageerror = null;
    channel.worker.terminate();
    channel.worker = null;
  }
  request(preview, data, signal) {
    const canceled = () => new DOMException('Canceled', 'AbortError');
    if (signal?.aborted) return Promise.reject(canceled());
    const kind = preview ? 'preview' : 'solve', channel = this.channels[kind];
    channel.pending?.cancel();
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
        else resolve(result);
      };
      const abort = () => finish(canceled(), undefined, true);
      channel.pending = {finish, cancel: abort};
      signal?.addEventListener('abort', abort, {once: true});
      timer = setTimeout(() => finish(this.error('The calculation exceeded 30 seconds. Simplify the expression or parameters and try again.'), undefined, true), this.timeout);
      try {
        if (!channel.worker) {
          if (!channel.url) {
            const source = this.source(kind);
            if (source) channel.url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
          }
          const worker = new Worker(channel.url || (preview ? 'preview-worker.js' : 'worker.js'));
          channel.worker = worker;
          worker.onmessage = event => {
            if (channel.worker !== worker) return;
            const message = event.data;
            const failed = !!message.error || (!preview && message.result?.computed !== true);
            channel.pending?.finish(message.error ? this.error(message.errorKey, message.errorParams) : null, message.result, failed);
          };
          worker.onerror = worker.onmessageerror = () => {
            if (channel.worker !== worker) return;
            if (channel.pending) channel.pending.finish(this.error('The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.'), undefined, true);
            else this.stop(channel);
          };
        }
        channel.worker.postMessage({data, preview});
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
  }
};
