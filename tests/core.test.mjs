import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { buildPrompt, validateBrief, validateExport, decodePng, slugify, validateGeneration } from '../server/domain.mjs';
import { createZip, crc32 } from '../server/zip.mjs';
import { createServer } from '../server/index.mjs';

const brief={name:'Sıla — Orman Büyücüsü',description:'Mor pelerinli, gümüş saçlı bir orman büyücüsü.',style:'pixel',view:'front',palette:['#9369dc','#50d7c1','#e8bc76','#302a4c']};
function chunk(type,data){const name=Buffer.from(type),head=Buffer.alloc(4),end=Buffer.alloc(4);head.writeUInt32BE(data.length);end.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([head,name,data,end]);}
function png(size=128){const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(size*(size*4+1)))),chunk('IEND',Buffer.alloc(0))]);}
function zipEntries(zip){const entries={};let offset=0;while(zip.readUInt32LE(offset)===0x04034b50){const crc=zip.readUInt32LE(offset+14),size=zip.readUInt32LE(offset+18),nl=zip.readUInt16LE(offset+26),el=zip.readUInt16LE(offset+28),name=zip.subarray(offset+30,offset+30+nl).toString();const start=offset+30+nl+el,data=zip.subarray(start,start+size);assert.equal(crc32(data),crc,'ZIP data CRC must match');entries[name]=data;offset=start+size;}assert.equal(zip.readUInt32LE(offset),0x02014b50);assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);return entries;}
// Dispatch the actual HTTP request listener in-process; no internet or socket access needed.
function dispatch(server,path,{method='GET',headers={},body:content}={}) {
  return new Promise((resolve,reject)=>{
    const req=Readable.from(content?[Buffer.from(content)]:[]);req.url=path;req.method=method;req.headers={host:'127.0.0.1:4317',...Object.fromEntries(Object.entries(headers).map(([k,v])=>[k.toLowerCase(),v]))};
    const res={headersSent:false,writeHead(status,values){this.status=status;this.headers=values;this.headersSent=true;},end(value){const data=Buffer.isBuffer(value)?value:Buffer.from(value||'');resolve({status:this.status,headers:{get:key=>this.headers[Object.keys(this.headers).find(k=>k.toLowerCase()===key.toLowerCase())]},text:async()=>data.toString(),json:async()=>JSON.parse(data.toString()),arrayBuffer:async()=>data});}};
    req.on('error',reject);server.emit('request',req,res);
  });
}
test('brief validation rejects unknown keys, malformed colors and excessively long requests',()=>{
  assert.equal(validateBrief(brief).name,brief.name);
  for(const changes of [{style:'__proto__'},{view:'toString'},{palette:['red']},{description:'short'},{name:''},{revision:'x'.repeat(1201)}]) assert.throws(()=>validateBrief({...brief,...changes}),e=>e.status===400);
});
test('reference prompt preserves identity and carries the requested edit',()=>{
  const prompt=buildPrompt({...brief,revision:'Pelerinini yeşil yap.'},true);
  assert.match(prompt,/Preserve face/);assert.match(prompt,/Pelerinini yeşil yap/);assert.match(prompt,/transparent background/);assert.match(prompt,/pixel art/);
});
test('generation settings preserve seed zero and reject invalid seeds or costly step counts',()=>{
  assert.deepEqual(validateGeneration({seed:0,steps:16,strength:.25}),{seed:0,steps:16,strength:.25});
  assert.equal(validateGeneration().seed,null);
  for(const changes of [{seed:-1},{seed:1.5},{seed:2147483648},{steps:7},{steps:41},{strength:.1},{strength:NaN}])assert.throws(()=>validateGeneration(changes),e=>e.status===400);
});
test('PNG and export validation reject oversized dimensions and mismatched size or settings',()=>{
  const image=`data:image/png;base64,${png().toString('base64')}`;
  assert.equal(decodePng(image).width,128);
  const input={...brief,image,size:128,ppu:64,pivot:'bottom'};assert.equal(validateExport(input).slug,'Sila-Orman-Buyucusu');
  for(const changes of [{size:256},{ppu:0},{ppu:64.5},{pivot:'bad'},{image:'data:image/png;base64,YmFk'}])assert.throws(()=>validateExport({...input,...changes}),e=>e.status===400);
  const grounded=validateExport({...input,pivot:'character',pivotX:.45,pivotY:.08,framing:'tight'});
  assert.equal(grounded.pivotY,.08);assert.equal(grounded.framing,'tight');
  assert.throws(()=>validateExport({...input,pivot:'character',pivotX:NaN,pivotY:2}),e=>e.status===400);
  assert.equal(slugify('../../Şövalye / Sıla'),'Sovalye-Sila');
});
test('ZIP preserves UTF-8 text and binary PNG, and rejects traversal paths',()=>{
  const original=png();const archive=createZip({'Assets/karakter.png':original,'öykü.txt':'Büyülü orman'});const entries=zipEntries(archive);
  assert.deepEqual(entries['Assets/karakter.png'],original);assert.equal(entries['öykü.txt'].toString(),'Büyülü orman');assert.throws(()=>createZip({'../outside':'bad'}));
  assert.equal(crc32(Buffer.from('123456789')),0xcbf43926);
});
test('HTTP handler exports correct Unity metadata and rejects cross-origin writes',async()=>{
  const server=createServer({apiKey:''});const call=(path,options)=>dispatch(server,path,options);
  const home=await call('/');assert.equal(home.status,200);assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(await home.text(),/CharacterForge/);
  const status=await(await call('/api/status')).json();assert.equal('key' in status,false);
  const input={...brief,image:`data:image/png;base64,${png().toString('base64')}`,size:128,ppu:48,pivot:'bottom',source:'demo'};
  const request={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)};
  const denied=await call('/api/export',{...request,headers:{...request.headers,Origin:'https://evil.example'}});assert.equal(denied.status,403);
  const response=await call('/api/export',request);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'application/zip');
  const entries=zipEntries(Buffer.from(await response.arrayBuffer()));const metadata=JSON.parse(entries['Assets/CharacterForge/Characters/Sila-Orman-Buyucusu/characterforge.json']);
  assert.equal(metadata.pixelsPerUnit,48);assert.equal(metadata.pivot,'bottom');assert.equal(metadata.source,'demo');assert.equal(metadata.schemaVersion,1);
  assert.match(entries['Assets/CharacterForge/Editor/CharacterForgeImporter.cs'].toString(),/SpriteAlignment.Custom/);
  const bad=await call('/api/export',{...request,body:'{bad'});assert.equal(bad.status,400);
  const unknown=await call('/api/unknown');assert.equal(unknown.status,404);
  const traversal=await call('/%2e%2e%5c.env');assert.equal(traversal.status,403);
  if(!status.configured){const generated=await call('/api/generate',{...request,body:JSON.stringify({...brief,provider:'openai'})});assert.equal(generated.status,503);assert.match((await generated.json()).error,/OPENAI_API_KEY/);}
});
test('AI generation uses one transparent PNG request and editing sends the reference',async()=>{
  const calls=[];const server=createServer({apiKey:'test-only-not-a-real-key',fetchImpl:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({data:[{b64_json:png().toString('base64')}]})};}});
  const send=input=>dispatch(server,'/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...input,provider:'openai'})});
  const generated=await send(brief);assert.equal(generated.status,200);const image=(await generated.json()).image;assert.equal(calls.length,1);const sent=JSON.parse(calls[0].options.body);assert.equal(sent.n,1);assert.equal(sent.background,'transparent');assert.equal(sent.output_format,'png');assert.match(calls[0].url,/generations$/);
  const edited=await send({...brief,reference:image,revision:'Şapkasını küçült.'});assert.equal(edited.status,200);assert.match(calls[1].url,/edits$/);assert.equal(calls[1].options.body.get('image').type,'image/png');assert.match(calls[1].options.body.get('prompt'),/Şapkasını küçült/);assert.match(calls[1].options.body.get('prompt'),/Preserve face/);
});
test('provider errors do not leak upstream details or secrets and are not retried',async()=>{
  let calls=0;const server=createServer({apiKey:'do-not-leak',fetchImpl:async()=>{calls++;return {ok:false,status:401,text:async()=>'{secret: do-not-leak}'};}});
  const response=await dispatch(server,'/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...brief,provider:'openai'})});assert.equal(response.status,502);assert.equal(calls,1);assert.doesNotMatch(await response.text(),/do-not-leak/);
});
test('free local provider never falls back to paid API, and passes reference to the local runner',async()=>{
  let paidCalls=0,received;
  const server=createServer({apiKey:'must-not-be-used',fetchImpl:async()=>{paidCalls++;throw new Error('Paid call is forbidden');},localRunner:async(b,ref,generation)=>{received={b,ref,generation};return {image:'local-output',provider:'local'};}});
  const reference='data:image/png;base64,'+png().toString('base64');
  const response=await dispatch(server,'/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...brief,provider:'local',reference,revision:'Yeşil pelerin',generation:{seed:123,steps:16,strength:.25}})});
  assert.equal(response.status,200);assert.equal(paidCalls,0);assert.equal(received.b.name,brief.name);assert.equal(received.ref,reference);assert.equal((await response.json()).provider,'local');
  assert.deepEqual(received.generation,{seed:123,steps:16,strength:.25});
  const defaultResponse=await dispatch(server,'/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(brief)});
  assert.equal(defaultResponse.status,200);assert.equal(paidCalls,0,'omitting the provider still uses the free local engine');
});
