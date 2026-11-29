/* Inspect the generated bundle without replacing its production loader. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {gunzipSync} = require('node:zlib');
const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
const assets = new Map(Array.from(html.matchAll(/<script id="([^"]+)" type="application\/x-semizero" data-bytes="(\d+)">([\s\S]*?)<\/script>/g), match => [match[1], {size: Number(match[2]), data: match[3]}]));
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;:=>?@^_`{|}~';
function decode(id) {
  const {data, size} = assets.get(id);
  assert.notEqual(data.length % 5, 1);
  const groups = data.match(/.{1,5}/g) || [];
  const bytes = Buffer.concat(groups.map(group => {
    let value = 0;
    for (const char of group.padEnd(5, '~')) {
      const digit = alphabet.indexOf(char);
      assert.ok(digit >= 0);
      value = value * 85 + digit;
    }
    assert.ok(value <= 0xffffffff);
    const word = Buffer.alloc(4);
    word.writeUInt32BE(value);
    return word.subarray(0, group.length - 1);
  }));
  const raw = gunzipSync(bytes);
  assert.equal(raw.length, size);
  return raw;
}
const loaderSource = html.match(/<script id="bundle-loader">([\s\S]*?)<\/script>/)[1];
const document = {getElementById(id) {
  const asset = assets.get(id);
  return asset && {dataset: {bytes: String(asset.size)}, textContent: asset.data};
}};
const context = {document, ReadableStream, DecompressionStream, Response, TextDecoder};
vm.createContext(context);
vm.runInContext(loaderSource, context);
const bundle = context.SemiZeroBundle;
const scripts = JSON.parse(decode('client-source').toString('utf8'));
const parserSource = decode('parser-source').toString('utf8');
const solverBody = decode('solver-source').toString('utf8');
const previewSource = parserSource + '\n;\n' + decode('preview-source').toString('utf8');
// Direct engine tests keep synchronous parser access; integration tests use
// workerSource() and exercise the real asynchronous bootstrap and message queue.
const source = `globalThis.SemiZeroBundle={unpack:${bundle.unpack.toString()}};\nglobalThis.SemiZeroCADWasmAsset=${JSON.stringify(assets.get('wasm-source'))};\n${parserSource}\n;\n${solverBody}`;
module.exports = {html, assets, decode, loaderSource, bundle, scripts, parserSource, solverBody, source, previewSource};
