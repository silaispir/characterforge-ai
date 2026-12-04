import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {createServer} from '../server/index.mjs';
import {removeEdgeWhite,processVercelImages} from '../server/sharp-processing.mjs';
import {userGeminiKey} from '../server/gemini.mjs';
import {browserProjectFiles,portableZip} from '../public/project-export.js';
import {projectFiles} from '../server/project.mjs';
import {crc32} from '../server/zip.mjs';
import {deflateSync} from 'node:zlib';
const png=(w=64,h=128)=>{const chunk=(name,data)=>{const b=Buffer.concat([Buffer.from(name),data]),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(b));return Buffer.concat([size,b,crc]);};const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.alloc(h*(w*4+1)))),chunk('IEND',Buffer.alloc(0))]).toString('base64');};
const brief={name:'Luna',description:'An adult alchemist with a green leather coat',style:'painted',view:'side',palette:['#123456','#654321','#ffffff','#000000'],provider:'gemini',production:false,billingConsent:true,approvedImageRequests:1};
function request(server,{path='/api/status',method='GET',host='forge.vercel.app',origin,body,key}={}){return new Promise(resolve=>{const req=Readable.from(body?[Buffer.from(typeof body==='string'?body:JSON.stringify(body))]:[]);Object.assign(req,{url:path,method,headers:{host,'content-type':'application/json',...(origin?{origin}:{}),...(key?{'x-gemini-api-key':key}:{})}});const res=new EventEmitter(),chunks=[];Object.assign(res,{headersSent:false,writeHead(status,headers){this.headersSent=true;this.status=status;this.headers=headers;},flushHeaders(){this.flushed=true;},write(chunk){chunks.push(Buffer.from(chunk));return true;},end(chunk){if(chunk)chunks.push(Buffer.from(chunk));const bytes=Buffer.concat(chunks);resolve({status:this.status,headers:this.headers,flushed:this.flushed,chunks:chunks.length,bytes,data:JSON.parse(bytes.toString())});}});server.emit('request',req,res);});}
const cloud=extra=>createServer({apiKey:'',cloudOrigins:['https://forge.vercel.app'],cloudReady:async()=>true,localStatusImpl:async()=>({configured:false}),...extra});
test('cloud rejects untrusted hosts, cross-origin requests and local engines before any paid call',async()=>{
 let calls=0;const server=cloud({fetchImpl:async()=>{calls++;}});
 assert.equal((await request(server,{host:'attacker.example'})).status,403);
 assert.equal((await request(server,{origin:'https://attacker.example'})).status,403);
 assert.equal((await request(server,{path:'/api/local/latest'})).status,404);
 assert.equal((await request(server,{path:'/api/generate',method:'POST',body:{...brief,provider:'local'}})).status,400);
 assert.equal((await request(server,{path:'/api/generate',method:'POST',body:brief})).status,401);
 assert.equal((await request(server,{path:'/api/generate',method:'POST',body:'x'.repeat(4*1024*1024+1)})).status,413);
 assert.equal(calls,0);const status=await request(server);assert.equal(status.data.deployment,'vercel');assert.equal(status.data.configured,false);
});
test('large cloud image JSON uses a streamed response and preserves the exact bytes',async()=>{
 const source=png(),large='data:image/png;base64,'+Buffer.concat([Buffer.from(source.split(',')[1],'base64'),Buffer.alloc(5*1024*1024)]).toString('base64');let calls=0;
 const server=cloud({cloudProcessor:async()=>({image:large}),fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{inlineData:{mimeType:'image/png',data:source.split(',')[1]}}]}}]})};}});
 const r=await request(server,{path:'/api/generate',method:'POST',body:brief,key:'customer-test-123456'});assert.equal(r.status,200);assert.equal(r.flushed,true);assert.ok(r.chunks>70);assert.equal(r.data.image,large);assert.equal(calls,1);
});
test('both Gemini authorization and standard key forms are supported, header injection is rejected',()=>{
 assert.equal(userGeminiKey('AQ.example_authorization_key_123'),'AQ.example_authorization_key_123');
 assert.equal(userGeminiKey('AIza_example_standard_key_123'),'AIza_example_standard_key_123');
 for(const key of ['AQ.bad\r\nInjected: secret','invalid/key/123456789','x.y.z.12345678901234'])assert.throws(()=>userGeminiKey(key));
});
test('cloud alpha cleanup preserves enclosed white clothes and existing transparency',()=>{
 const pixels=Buffer.alloc(7*7*4,255);for(let y=1;y<=5;y++)for(let x=1;x<=5;x++)if(x===1||x===5||y===1||y===5){const p=(y*7+x)*4;pixels[p]=pixels[p+1]=pixels[p+2]=20;}
 assert.equal(removeEdgeWhite(pixels,7,7),'edge-white');assert.equal(pixels[3],0);assert.equal(pixels[(3*7+3)*4+3],255);
 const alpha=Buffer.from([255,255,255,128]);assert.equal(removeEdgeWhite(alpha,1,1),'source-alpha');assert.equal(alpha[3],128);
});
test('browser Unity exports match server asset content and metadata, reject missing frames and unsafe paths',()=>{
 const c={id:'luna',name:'Luna',role:'Alchemist',description:'An adult game alchemist',palette:brief.palette,animations:[{id:'walk',name:'Walk',prompt:'Eight walking poses',loop:true}],abilities:[]};
 const plan={title:'Example',synopsis:'A moonlit world',characters:[c]},results=[{id:'luna',image:png(),clips:[{id:'walk',sheet:png(256,256),frames:Array(8).fill(png())}]}],project={plan,results,request:{style:'painted'}};
 const expected=projectFiles({plan,results,style:'painted'},'// editor'),files=browserProjectFiles(project,'// editor');
 // Both exporters use the same folder and metadata shape.
 for(const [path,content] of Object.entries(files)){if(path==='README-PROJECT.txt')continue;assert.deepEqual(Buffer.from(content),Buffer.from(expected[path]),path);}
 const zip=portableZip(files);assert.equal(new DataView(zip.buffer).getUint32(0,true),0x04034b50);
 assert.throws(()=>portableZip({'../escape':'bad'}));
 results[0].clips[0].frames.pop();assert.throws(()=>browserProjectFiles(project,'// editor'));
});
let sharp;try{sharp=(await import('sharp')).default;}catch(error){if(process.env.CI)throw error;}
test('native cloud processor normalizes JPEG and splits eight transparent PNG frames',{skip:!sharp},async()=>{
 const jpg=await sharp({create:{width:256,height:256,channels:3,background:'#ffffff'}}).jpeg().toBuffer();
 const result=await processVercelImages({mode:'sheet',image:'data:image/jpeg;base64,'+jpg.toString('base64')});
 assert.equal(result.frames.length,8);assert.equal(result.frameWidth,64);assert.equal(result.frameHeight,128);assert.equal(result.warnings.length,8);
 const meta=await sharp(Buffer.from(result.frames[0].split(',')[1],'base64')).metadata();assert.equal(meta.hasAlpha,true);
 await assert.rejects(processVercelImages({mode:'sheet',image:png(257,256)}));
});
