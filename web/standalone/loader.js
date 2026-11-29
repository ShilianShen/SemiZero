/* Unpack trusted build assets locally; source-mode scripts do not use this loader. */
globalThis.SemiZeroBundle = (() => {
  'use strict';
  async function unpack(data,size) {
    // RFC 1924 Base85, with '<' replaced by ':' so HTML cannot close a data block.
    const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;:=>?@^_`{|}~';
    if(data.length%5===1)throw Error('Invalid embedded asset encoding.');
    const digits=new Int16Array(128).fill(-1);
    for(let i=0;i<alphabet.length;i++)digits[alphabet.charCodeAt(i)]=i;
    const bytes=new Uint8Array(Math.floor(data.length*4/5));let offset=0;
    for(let i=0;i<data.length;i+=5) {
      const count=Math.min(5,data.length-i);let word=0;
      for(let j=0;j<5;j++) {
        const digit=j<count?digits[data.charCodeAt(i+j)]:84;
        if(digit===undefined||digit<0)throw Error('Invalid embedded asset encoding.');
        word=word*85+digit;
      }
      if(word>4294967295)throw Error('Invalid embedded asset encoding.');
      for(let j=0;j<count-1;j++)bytes[offset++]=word>>>(24-j*8);
    }
    // Safari local-file workers may reject Blob reads; use an in-memory stream.
    const input=new ReadableStream({start(controller){controller.enqueue(bytes);controller.close();}});
    const output=await new Response(input.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if(output.byteLength!==size)throw Error('Embedded asset size mismatch.');
    return new Uint8Array(output);
  }
  function workerBootstrap(unpack,assets) {
    const pending=[];
    self.onmessage=event=>pending.push(event.data);
    self.SemiZeroBundle={unpack};
    if(assets.wasm)self.SemiZeroCADWasmAsset=assets.wasm;
    const failure=()=>({error:'The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.',errorKey:'The browser could not start the solver. Use a current version of Chrome, Edge, Firefox, or Safari.',errorParams:{}});
    (async()=>{
      const parts=await Promise.all([assets.parser,assets.body].map(async asset=>new TextDecoder().decode(await unpack(asset.data,asset.size))));
      // Only pinned application assets are evaluated. Formula text remains parser data.
      (0,eval)(parts.join('\n;\n'));
      const receive=self.onmessage;
      for(const data of pending)await receive({data});
      pending.length=0;
    })().catch(()=>{
      self.onmessage=()=>self.postMessage(failure());
      for(const data of pending)self.postMessage(failure());
      pending.length=0;
    });
  }
  function asset(id) {
    const element=document.getElementById(id);
    if(!element)throw Error('Missing embedded application asset.');
    const size=Number(element.dataset.bytes);
    if(!Number.isSafeInteger(size)||size<0)throw Error('Invalid embedded asset size.');
    return {data:element.textContent,size};
  }
  function workerSource(kind) {
    const assets={parser:asset('parser-source'),body:asset(kind==='preview'?'preview-source':'solver-source')};
    if(kind!=='preview')assets.wasm=asset('wasm-source');
    return `(${workerBootstrap.toString()})(${unpack.toString()},${JSON.stringify(assets)});`;
  }
  async function start() {
    const main=document.querySelector('main'),form=document.getElementById('problem-form');
    const prevent=event=>event.preventDefault();
    form.addEventListener('submit',prevent);main.inert=true;
    try {
      const packed=asset('client-source');
      const scripts=JSON.parse(new TextDecoder().decode(await unpack(packed.data,packed.size)));
      for(const source of scripts) {
        const script=document.createElement('script');script.textContent=source;document.body.append(script);
      }
      form.removeEventListener('submit',prevent);main.inert=false;
    } catch(error) {
      main.inert=false;document.getElementById('solve-button').disabled=true;
      const box=document.getElementById('error-box');box.hidden=false;
      box.textContent='The application could not start. Reopen this file in a current browser.';
      throw error;
    }
  }
  return {unpack,workerSource,start};
})();
