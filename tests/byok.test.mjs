import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {deflateSync} from 'node:zlib';
import {crc32} from '../server/zip.mjs';
import {createServer} from '../server/index.mjs';
function png(w=64,h=128){const chunk=(type,b)=>{const len=Buffer.alloc(4),crc=Buffer.alloc(4),data=Buffer.concat([Buffer.from(type),b]);len.writeUInt32BE(b.length);crc.writeUInt32BE(crc32(data));return Buffer.concat([len,data,crc]);};const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.alloc(h*(w*4+1)))),chunk('IEND',Buffer.alloc(0))]).toString('base64');}
const brief={name:'Hero',description:'A fully armored adult game character',style:'painted',view:'front',palette:['#123456','#654321','#ffffff','#000000'],provider:'gemini',production:false,billingConsent:true,approvedImageRequests:1};
function dispatch(server,body,key,path='/api/generate',method='POST'){return new Promise(resolve=>{const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);req.method=method;req.url=path;req.headers={host:'127.0.0.1:4317','content-type':'application/json',...(key?{'x-gemini-api-key':key}:{})};const res={headersSent:false,writeHead(status){this.status=status;this.headersSent=true;},end(raw){resolve({status:this.status,data:JSON.parse(raw)});}};server.emit('request',req,res);});}
function response(image=png()){return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{inlineData:{mimeType:'image/png',data:image.split(',')[1]}}]}}]})};}
test('Gemini BYOK never uses an owner key and requires request-specific consent before an API call',async()=>{
  let calls=0;const server=createServer({apiKey:'owner-openai-secret',cloudReady:async()=>true,fetchImpl:async()=>{calls++;return response();}});
  assert.equal((await dispatch(server,brief)).status,401);
  assert.equal((await dispatch(server,{...brief,billingConsent:false},'customer-key-123456')).status,400);
  assert.equal((await dispatch(server,{...brief,production:true},'customer-key-123456')).status,400);
  assert.equal(calls,0);
});
test('two users keep separate billing headers; credentials never enter processing, results or status',async()=>{
  const keys=[],processed=[];const server=createServer({apiKey:'owner-secret',cloudReady:async()=>true,cloudProcessor:async payload=>{processed.push(payload);return {image:png(),assetKit:null};},fetchImpl:async(url,request)=>{keys.push(request.headers['x-goog-api-key']);return response();}});
  for(const key of ['customer-A-123456789','customer-B-123456789']){const r=await dispatch(server,brief,key);assert.equal(r.status,200);assert.equal(r.data.billing.account,'user-owned-key');assert.ok(!JSON.stringify(r.data).includes(key));}
  assert.deepEqual(keys,['customer-A-123456789','customer-B-123456789']);assert.ok(!JSON.stringify(processed).includes('customer-'));
  const status=await dispatch(server,null,null,'/api/status','GET');assert.equal(status.data.providers.gemini.requiresUserKey,true);assert.ok(!JSON.stringify(status.data).includes('owner-secret'));
});
test('three-view generation makes exactly three calls and conditions other directions on the generated first image',async()=>{
  const bodies=[];const server=createServer({cloudReady:async()=>true,cloudProcessor:async payload=>{assert.deepEqual(payload.views.map(v=>v.id),['front','side','back']);return {image:png(),assetKit:null};},fetchImpl:async(url,init)=>{bodies.push(JSON.parse(init.body));return response();}});
  const r=await dispatch(server,{...brief,production:true,approvedImageRequests:3},'customer-key-123456');assert.equal(r.status,200);assert.equal(bodies.length,3);assert.equal(bodies[0].contents[0].parts.length,1);assert.equal(bodies[1].contents[0].parts[1].inlineData.data,png().split(',')[1]);assert.equal(r.data.billing.imageRequests,3);
});
test('postprocessing is checked before billing and a partial failure stops further paid requests',async()=>{
  let calls=0;const unavailable=createServer({cloudReady:async()=>false,fetchImpl:async()=>{calls++;return response();}});assert.equal((await dispatch(unavailable,brief,'customer-key-123456')).status,503);assert.equal(calls,0);
  const server=createServer({cloudReady:async()=>true,fetchImpl:async()=>{calls++;return calls===1?response():{ok:false,status:429};}});
  const r=await dispatch(server,{...brief,production:true,approvedImageRequests:3},'customer-key-123456');assert.equal(calls,2);assert.equal(r.status,429);assert.match(r.data.error,/1 görsel yanıtı/);assert.ok(!r.data.error.includes('customer-key'));
});
test('a whole planned project reaches native AI frames and a Unity ZIP with only the user key',async()=>{
  const plan={title:'Test Game',synopsis:'A clockwork game character adventure.',characters:[{id:'hero',name:'Hero',role:'Player',description:'An adult armored clockwork character.',animations:[{id:'walk',name:'Walk',prompt:'Eight full body walking poses.',loop:true}],abilities:[]}]};
  const calls=[];const server=createServer({cloudReady:async()=>true,cloudProcessor:async p=>p.mode==='sheet'?{sheet:png(256,256),frames:Array(8).fill(png(64,128)),warnings:[]}:{image:png(),assetKit:null},fetchImpl:async(url,init)=>{const body=JSON.parse(init.body);calls.push({url,key:init.headers['x-goog-api-key'],body});if(body.generationConfig.responseJsonSchema)return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(plan)}]}}]})};return response(body.generationConfig.imageConfig.aspectRatio==='1:1'?png(256,256):png());}});
  const key='customer-project-123456';const planned=await dispatch(server,{story:'A clockwork adventure in a valley.',characterCount:1,style:'painted',view:'side',animations:'Walk',powers:'',textConsent:true},key,'/api/project-plan');assert.equal(planned.status,200);
  const base=await dispatch(server,{...brief,view:'side'},key);assert.equal(base.status,200);
  const clip=await dispatch(server,{plan,characterId:'hero',animationId:'walk',style:'painted',view:'side',resolution:'2K',reference:base.data.image,billingConsent:true,approvedImageRequests:1},key,'/api/project-sheet');assert.equal(clip.status,200);assert.equal(clip.data.frames.length,8);
  assert.equal(calls.length,3);assert.ok(calls.every(c=>c.key===key));assert.match(calls[2].body.contents[0].parts[0].text,/Exactly 8 sequential frames/);assert.equal(calls[2].body.contents[0].parts[1].inlineData.data,base.data.image.split(',')[1]);
  const archive=await new Promise(resolve=>{const req=Readable.from([Buffer.from(JSON.stringify({plan,style:'painted',results:[{id:'hero',image:base.data.image,clips:[clip.data]}]}))]);req.method='POST';req.url='/api/export-project';req.headers={host:'127.0.0.1:4317','content-type':'application/json'};const res={headersSent:false,writeHead(status){this.status=status;this.headersSent=true;},end(raw){resolve({status:this.status,raw});}};server.emit('request',req,res);});
  assert.equal(archive.status,200);assert.ok(Buffer.isBuffer(archive.raw));assert.ok(archive.raw.includes(Buffer.from('Animations/walk/Frame_007.png')));assert.ok(archive.raw.includes(Buffer.from('CharacterForgeProject.cs')));assert.ok(!archive.raw.includes(Buffer.from(key)));
});
