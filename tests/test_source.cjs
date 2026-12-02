/* Exercise relative source-mode assets, independently of the standalone bundle. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Worker}=require('node:worker_threads');
const root=path.resolve(__dirname,'..'),web=path.join(root,'web');
const html=fs.readFileSync(path.join(web,'index.html'),'utf8');
for(const [,asset] of html.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)="([^"]+)"/g)) {
 assert.ok(!/^[a-z]+:/i.test(asset),'Source assets are local');
 assert.ok(fs.statSync(path.resolve(web,asset)).isFile(),`Missing source asset: ${asset}`);
}
const boot=`
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const {parentPort,workerData}=require('node:worker_threads');
 const {pathToFileURL,fileURLToPath}=require('node:url');
 globalThis.self=globalThis;self.location={href:pathToFileURL(workerData.filename).href};
 function asset(input) {
  const url=new URL(input,self.location.href);
  if(url.protocol!=='file:')throw Error('Unexpected network access');
  const filename=fileURLToPath(url);
  if(!filename.startsWith(workerData.web+path.sep))throw Error('Asset escaped web directory');
  return filename;
 }
 globalThis.importScripts=(...urls)=>urls.forEach(url=>{
  const filename=asset(url);vm.runInThisContext(fs.readFileSync(filename,'utf8'),{filename});
 });
 globalThis.fetch=async url=>new Response(fs.readFileSync(asset(url)));
 self.postMessage=message=>parentPort.postMessage(message);
 vm.runInThisContext(fs.readFileSync(workerData.filename,'utf8'),{filename:workerData.filename});
 parentPort.on('message',data=>self.onmessage({data}));
`;
async function request(filename,data) {
 const worker=new Worker(boot,{eval:true,workerData:{web,filename:path.join(web,'workers',filename)}});
 try {
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error(`Source worker timed out: ${filename}`)),30000);
   worker.once('error',error=>{clearTimeout(timer);reject(error);});
   worker.once('message',message=>{clearTimeout(timer);resolve(message);});
   worker.postMessage(data);
  });
 } finally {await worker.terminate();}
}
(async()=>{
 const preview=await request('preview-worker.js',{data:{formula:'exists witness: witness^2=x'}});
 assert.equal(preview.error,undefined);assert.deepEqual(preview.result.freeVariables,['x']);
 const solution=await request('worker.js',{data:{formula:'forall x: exists y: y^2=x^2+1'}});
 assert.equal(solution.error,undefined);assert.equal(solution.result.computed,true,solution.result.reason);
 assert.equal(solution.result.algorithm,'CAD');assert.equal(solution.result.truth,true);
 console.log('Source page assets, preview imports, CAD worker imports, WebAssembly, and Redlog program paths passed without network access.');
})().catch(error=>{console.error(error);process.exitCode=1;});
