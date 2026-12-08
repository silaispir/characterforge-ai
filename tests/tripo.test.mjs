import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {deflateSync} from 'node:zlib';
import {crc32} from '../server/zip.mjs';
import {createServer} from '../server/index.mjs';
import {validateAnimations,TRIPO_BASE} from '../server/tripo.mjs';

const KEY='tsk_test-key-1234567890';
function png(w=8,h=16){const chunk=(type,b)=>{const len=Buffer.alloc(4),crc=Buffer.alloc(4),data=Buffer.concat([Buffer.from(type),b]);len.writeUInt32BE(b.length);crc.writeUInt32BE(crc32(data));return Buffer.concat([len,data,crc]);};const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.alloc((w*4+1)*h))),chunk('IEND',Buffer.alloc(0))]).toString('base64');}
function dispatch(server,body,key,path){return new Promise(resolve=>{const req=Readable.from([Buffer.from(JSON.stringify(body))]);req.method='POST';req.url=path;req.headers={host:'127.0.0.1:4317','content-type':'application/json',...(key?{'x-tripo-api-key':key}:{})};const chunks=[];const res={headersSent:false,writeHead(status,h){this.status=status;this.h=h;this.headersSent=true;},setHeader(){},write(c){chunks.push(Buffer.from(c));},end(c=''){chunks.push(Buffer.from(c));const raw=Buffer.concat(chunks);let data;try{data=JSON.parse(raw.toString());}catch{data=raw;}resolve({status:this.status,headers:this.h,data});},once(){},on(){}};server.emit('request',req,res);});}
const ok=data=>({ok:true,status:200,json:async()=>({code:0,data})});
function tripo(routes){const calls=[];return {calls,fetchImpl:async(url,init={})=>{calls.push({url,init});for(const [match,reply] of routes)if(url.includes(match))return typeof reply==='function'?reply(url,init):reply;throw new Error('unexpected '+url);}};}

test('3D: key and consent gates stop paid Tripo calls before any request',async()=>{
  const t=tripo([]),server=createServer({fetchImpl:t.fetchImpl});
  assert.equal((await dispatch(server,{image:png(),billingConsent:true},null,'/api/3d/model')).status,401);
  assert.equal((await dispatch(server,{image:png(),billingConsent:true},'short','/api/3d/model')).status,400);
  assert.equal((await dispatch(server,{image:png()},KEY,'/api/3d/model')).status,400);
  assert.equal((await dispatch(server,{modelTask:'task_abc123'},KEY,'/api/3d/rig')).status,400);
  assert.equal((await dispatch(server,{rigTask:'task_abc123',animations:['idle','walk'],billingConsent:true,approvedAnimations:1},KEY,'/api/3d/animate')).status,400);
  assert.equal((await dispatch(server,{},KEY,'/api/3d/unknown')).status,404);
  assert.equal(t.calls.length,0);
});

test('3D: image upload is multipart, then one image-to-model task with the documented payload',async()=>{
  const t=tripo([['/files',ok({file_token:'ft_123'})],['/generation/image-to-model',ok({task_id:'task_model1'})]]);
  const r=await dispatch(createServer({fetchImpl:t.fetchImpl}),{image:png(),billingConsent:true,quality:'detailed'},KEY,'/api/3d/model');
  assert.equal(r.status,200);assert.equal(r.data.taskId,'task_model1');assert.equal(r.data.estimatedCost,.4);
  assert.equal(t.calls.length,2);assert.equal(t.calls[0].url,TRIPO_BASE+'/files');assert.ok(t.calls[0].init.body instanceof FormData);assert.ok(t.calls[0].init.body.get('file') instanceof Blob);
  assert.equal(t.calls[0].init.headers.Authorization,'Bearer '+KEY);
  const payload=JSON.parse(t.calls[1].init.body);assert.equal(payload.input,'ft_123');assert.equal(payload.texture_quality,'detailed');assert.equal(payload.texture,true);
  assert.ok(!JSON.stringify(r.data).includes(KEY));
});

test('3D: rig and retarget payloads, animation whitelist and max five',async()=>{
  const t=tripo([['/animations/rig',ok({task_id:'task_rig1'})],['/animations/retarget',ok({task_id:'task_anim1'})]]),server=createServer({fetchImpl:t.fetchImpl});
  const rig=await dispatch(server,{modelTask:'task_model1',billingConsent:true},KEY,'/api/3d/rig');
  assert.equal(rig.status,200);assert.deepEqual(JSON.parse(t.calls[0].init.body),{input:'task_model1',model:'v3.0-20260909',rig_type:'biped',spec:'mixamo',out_format:'glb'});
  const anim=await dispatch(server,{rigTask:'task_rig1',animations:['idle','run'],billingConsent:true,approvedAnimations:2},KEY,'/api/3d/animate');
  assert.equal(anim.status,200);assert.equal(anim.data.estimatedCost,.2);assert.deepEqual(JSON.parse(t.calls[1].init.body).animations,['preset:idle','preset:run']);
  assert.throws(()=>validateAnimations(['idle','walk','run','jump','slash','shoot']));assert.throws(()=>validateAnimations(['dance']));assert.throws(()=>validateAnimations(['idle','idle']));
  assert.equal((await dispatch(server,{rigTask:'../x',animations:['idle'],billingConsent:true,approvedAnimations:1},KEY,'/api/3d/animate')).status,400);
});

test('3D: status mapping, insufficient balance and invalid key are clear errors',async()=>{
  const t=tripo([['/tasks/task_ok',ok({type:'image_to_model',status:'success',progress:100,output:{model_url:'https://cdn.tripo/x.glb',rendered_image_url:'https://cdn.tripo/x.webp'},cost_amount:'0.40'})],['/tasks/task_gone',ok({status:'success',files_expired:true})],['/tasks/task_bad',ok({status:'cancelled'})],['/generation',{ok:true,status:200,json:async()=>({code:2010,message:'balance'})}],['/files',ok({file_token:'ft'})],['/account/balance',{ok:false,status:401,json:async()=>({code:1002})}]]);
  const server=createServer({fetchImpl:t.fetchImpl});
  const s=await dispatch(server,{taskId:'task_ok'},KEY,'/api/3d/task');assert.equal(s.data.status,'success');assert.equal(s.data.hasModel,true);assert.equal(s.data.cost,'0.40');
  assert.equal((await dispatch(server,{taskId:'task_gone'},KEY,'/api/3d/task')).data.status,'expired');
  assert.equal((await dispatch(server,{taskId:'task_bad'},KEY,'/api/3d/task')).data.status,'failed');
  assert.equal((await dispatch(server,{image:png(),billingConsent:true},KEY,'/api/3d/model')).status,402);
  const b=await dispatch(server,{},KEY,'/api/3d/balance');assert.equal(b.status,401);assert.ok(!JSON.stringify(b.data).includes(KEY));
});

test('3D: GLB download is https-only, verified as glTF and served as a file',async()=>{
  const glb=Buffer.concat([Buffer.from('glTF'),Buffer.alloc(16)]);
  const t=tripo([['/tasks/task_ok',ok({status:'success',output:{model_url:'https://cdn.tripo/m.glb'}})],['/tasks/task_http',ok({status:'success',output:{model_url:'http://cdn.tripo/m.glb'}})],['/tasks/task_html',ok({status:'success',output:{model_url:'https://cdn.tripo/bad'}})],['https://cdn.tripo/m.glb',{ok:true,arrayBuffer:async()=>glb}],['https://cdn.tripo/bad',{ok:true,arrayBuffer:async()=>Buffer.from('<html>')}]]);
  const server=createServer({fetchImpl:t.fetchImpl});
  const r=await dispatch(server,{taskId:'task_ok'},KEY,'/api/3d/download');
  assert.equal(r.status,200);assert.equal(r.headers['Content-Type'],'model/gltf-binary');assert.equal(Buffer.from(r.data).subarray(0,4).toString(),'glTF');
  assert.equal((await dispatch(server,{taskId:'task_http'},KEY,'/api/3d/download')).status,502);
  assert.equal((await dispatch(server,{taskId:'task_html'},KEY,'/api/3d/download')).status,502);
  assert.ok(!t.calls.some(c=>c.url.startsWith('http://')));
});
