import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {deflateSync} from 'node:zlib';
import {crc32} from '../server/zip.mjs';
import {createServer} from '../server/index.mjs';
import {runCharacterProduction} from '../public/production.js';
function png(w=64,h=128,value=0){const chunk=(name,data)=>{const b=Buffer.concat([Buffer.from(name),data]),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(b));return Buffer.concat([size,b,crc]);};const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.alloc(h*(w*4+1),value))),chunk('IEND',Buffer.alloc(0))]).toString('base64');}
function dispatch(server,path,input,key){return new Promise(resolve=>{const req=Readable.from([Buffer.from(JSON.stringify(input))]);Object.assign(req,{url:path,method:'POST',headers:{host:'127.0.0.1:4317','content-type':'application/json','x-gemini-api-key':key}});server.emit('request',req,{headersSent:false,writeHead(status){this.status=status;this.headersSent=true;},end(bytes){resolve({status:this.status,data:JSON.parse(bytes)});}});});}
const fixture=()=>({id:'test-only',request:{reference:png(),style:'painted',view:'side',resolution:'2K'},plan:{title:'TEST ONLY',synopsis:'Synthetic transport test, not AI artwork.',characters:[{id:'luna',name:'Luna',role:'Alchemist',description:'Adult alchemist in purple clothing',palette:['#123456','#654321','#ffffff','#000000'],abilities:[{name:'Power',description:'A moon flash',animationId:'power'}],animations:[{id:'walk',name:'Walk',prompt:'Eight sequential human walking poses',loop:true},{id:'power',name:'Power',prompt:'Anticipate, cast moon magic and recover',loop:false}]}]},results:[{id:'luna',image:null,clips:[]}],attempts:[]});
test('the application controller reaches Gemini-backed HTTP routes for both walk and power, stores eight frames each',async()=>{
 let stored=fixture(),calls=[];const server=createServer({cloudReady:async()=>true,fetchImpl:async(url,init)=>{calls.push({url,headers:init.headers,body:JSON.parse(init.body)});return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{inlineData:{mimeType:'image/png',data:png(256,256).split(',')[1]}}]}}]})};},cloudProcessor:async()=>({sheet:png(256,256),frames:Array.from({length:8},(_,i)=>png(64,128,i)),warnings:[],columns:4,rows:2,frameWidth:64,frameHeight:128})});
 const key='customer-test-only-123456';
 const result=await runCharacterProduction({projectId:stored.id,characterId:'luna',approvedImageRequests:2,read:async()=>structuredClone(stored),write:async p=>{stored=structuredClone(p);},lock:async(id,run)=>run(),api:async(path,body)=>{const response=await dispatch(server,path,body,key);assert.equal(response.status,200);return response.data;}});
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.headers['x-goog-api-key']===key&&!c.url.includes(key)));assert.ok(calls.every(c=>c.body.generationConfig.imageConfig.imageSize==='2K'));assert.equal(result.results[0].clips[0].frames.length,8);assert.equal(result.results[0].clips[1].frames.length,8);assert.ok(!JSON.stringify(stored).includes(key));assert.match(calls[0].body.contents[0].parts[0].text,/heel rising/);assert.match(calls[1].body.contents[0].parts[0].text,/dissipating recovery/);
});
test('HTTP quota-zero details survive the image-processing route and the job stops without a provider fallback',async()=>{
 let calls=0;const server=createServer({cloudReady:async()=>true,fetchImpl:async()=>{calls++;return {ok:false,status:429,json:async()=>({error:{message:'private-key customer-project-id',details:[{violations:[{quotaValue:'0',quotaId:'FreeTier-customer-project-id'}]}]}})};}});
 const r=await dispatch(server,'/api/project-sheet',{plan:fixture().plan,characterId:'luna',animationId:'walk',style:'painted',view:'side',resolution:'2K',reference:png(),billingConsent:true,approvedImageRequests:1},'customer-test-only-123456');
 assert.equal(r.status,429);assert.equal(r.data.diagnostics.code,'quota-zero');assert.equal(calls,1);assert.ok(!JSON.stringify(r.data).includes('customer-project-id'));assert.ok(!JSON.stringify(r.data).includes('private-key'));
});
test('key inspection endpoint checks credentials without generating an image and rejects absent keys before transport',async()=>{
 let calls=0;const server=createServer({fetchImpl:async(url,init)=>{calls++;assert.ok(url.endsWith('/models/gemini-nano-banana-2.1'));assert.equal(init.body,undefined);return {ok:true,json:async()=>({supportedGenerationMethods:['generateContent']})};}});
 const missing=await dispatch(server,'/api/gemini/check',{},'');assert.equal(missing.status,401);assert.equal(calls,0);
 const valid=await dispatch(server,'/api/gemini/check',{},'customer-test-only-123456');assert.equal(valid.status,200);assert.equal(valid.data.imageQuotaVerified,false);assert.equal(calls,1);
});
