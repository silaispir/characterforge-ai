import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {Readable} from 'node:stream';
import {DEFAULT_RIG,rigRegions,motion,framePlan,atlasLayout} from '../public/animation.js';
import {validateAnimation,animationFiles} from '../server/animation.mjs';
import {crc32,createZip} from '../server/zip.mjs';
import {createServer} from '../server/index.mjs';
function png(width,height=width){const chunk=(type,data)=>{const size=Buffer.alloc(4);size.writeUInt32BE(data.length);const body=Buffer.concat([Buffer.from(type),data]),crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body));return Buffer.concat([size,body,crc]);};const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc(height*(width*4+1)))),chunk('IEND',Buffer.alloc(0))]).toString('base64');}
function payload(){return {name:'Animated hero',description:'A standing forest hero for a game.',style:'pixel',view:'front',palette:['#123456','#abcdef','#987654','#fedcba'],frameSize:128,frameCount:8,fps:12,ppu:64,sheet:png(1024,384),clips:['idle','walk','jump'].map(id=>({id,frames:Array(8).fill(png(128))}))};}
test('rig regions cover the source exactly without losing or duplicating pixels',()=>{
  for(const rig of [DEFAULT_RIG,{head:.15,hip:.75,arms:.35},{head:.4,hip:.45,arms:.1}]){
    const b={x:11,y:8,width:203,height:331},regions=Object.values(rigRegions(b,rig));
    const area=regions.reduce((sum,r)=>sum+r.width*r.height,0);assert.ok(Math.abs(area-b.width*b.height)<1e-6);
    for(const r of regions){assert.ok(r.width>0&&r.height>0);assert.ok(r.x>=b.x&&r.y>=b.y);assert.ok(r.x+r.width<=b.x+b.width+1e-8);assert.ok(r.y+r.height<=b.y+b.height+1e-8);}
  }
});
test('looping motion closes, jump lands and zero strength keeps every pose still',()=>{
  for(const clip of ['idle','walk','jump']){
    const start=motion(clip,0),end=motion(clip,1);for(const key of Object.keys(start))assert.ok(Math.abs(start[key]-end[key])<1e-8);
    assert.ok(Object.values(motion(clip,.25,0)).every(n=>n===0));
  }
  const pose=motion('walk',.25);assert.ok(pose.leftLeg>0&&pose.rightLeg<0);assert.ok(motion('jump',.5).y<0);
});
test('atlas layout keeps rows and phase sampling consistent across clips',()=>{
  const clips=framePlan(12,256);assert.equal(clips.length,4);assert.equal(clips[1].frames[11].x,2816);assert.equal(clips[2].frames[0].y,512);assert.equal(clips[2].frames[11].phase,1);assert.equal(clips[0].frames[11].phase,11/12);assert.equal(clips[2].loop,false);assert.equal(clips[3].loop,false);
  assert.deepEqual(atlasLayout(16,512),{columns:8,rowsPerClip:2,width:4096,height:4096});
  const hd=framePlan(16,512);assert.equal(hd[3].frames[15].x,3584);assert.equal(hd[3].frames[15].y,3584);assert.equal(hd[3].frames[15].phase,1);
});
test('animation export preserves exact frame order, timing, pivot and package paths',()=>{
  const input=payload(),out=validateAnimation(input),files=animationFiles(out,'test importer');
  const meta=JSON.parse(files['Assets/CharacterForge/Characters/Animated-hero/animation-set.json']);
  assert.equal(meta.fps,12);assert.equal(meta.pivotY,.16);assert.equal(meta.method,'continuous-mesh');assert.equal(meta.clips[2].loop,false);
  assert.equal(meta.clips[1].frames[7],'Animations/walk/Frame_007.png');assert.equal(Object.keys(files).filter(p=>p.includes('/Frame_')).length,24);
  assert.deepEqual(files['Assets/CharacterForge/Characters/Animated-hero/Animations/idle/Frame_000.png'],Buffer.from(input.clips[0].frames[0].split(',')[1],'base64'));
  assert.ok(createZip(files).length>1000);
  const imported=JSON.parse(animationFiles(validateAnimation({...input,method:'sprite-sheet',pivotY:.5}),'test importer')['Assets/CharacterForge/Characters/Animated-hero/animation-set.json']);
  assert.equal(imported.method,'sprite-sheet');assert.equal(imported.pivotY,.5);
  for(const change of [{frameSize:1024},{frameCount:30},{fps:0},{ppu:0},{sheet:png(128)},{clips:[]},{clips:[input.clips[1],input.clips[0],input.clips[2]]}])assert.throws(()=>validateAnimation({...input,...change}),e=>e.status===400);
  const wrong=structuredClone(input);wrong.clips[0].frames[0]=png(256);assert.throws(()=>validateAnimation(wrong),e=>e.status===400);
});
test('animation HTTP endpoint delivers a ZIP and rejects cross-origin requests',async()=>{
  const server=createServer({apiKey:''});
  const send=(origin)=>new Promise(resolve=>{const req=Readable.from([Buffer.from(JSON.stringify(payload()))]);req.method='POST';req.url='/api/export-animation';req.headers={host:'127.0.0.1:4317','content-type':'application/json',...(origin?{origin}:{})};const res={headersSent:false,writeHead(status,headers){this.status=status;this.headers=headers;this.headersSent=true;},end(data){resolve({status:this.status,headers:this.headers,data});}};server.emit('request',req,res);});
  const denied=await send('https://example.org');assert.equal(denied.status,403);
  const ok=await send();assert.equal(ok.status,200);assert.equal(ok.headers['Content-Type'],'application/zip');assert.ok(ok.data.subarray(0,2).equals(Buffer.from('PK')));
});
test('HD sixteen-frame export packs four clips including a non-looping cast',()=>{
  const input=payload(),frame=png(512);Object.assign(input,{frameSize:512,frameCount:16,fps:16,sheet:png(4096,4096),power:{type:'sera',color:'#9be38c',enabled:true},clips:['idle','walk','jump','cast'].map(id=>({id,frames:Array(16).fill(frame)}))});
  const out=validateAnimation(input),meta=JSON.parse(animationFiles(out,'importer')['Assets/CharacterForge/Characters/Animated-hero/animation-set.json']);
  assert.equal(meta.sheetColumns,8);assert.equal(meta.rowsPerClip,2);assert.equal(meta.clips[3].id,'cast');assert.equal(meta.clips[3].loop,false);assert.equal(meta.clips[3].frames.length,16);assert.equal(meta.power.type,'sera');
});

test('24 and 30 frame clips: atlas stays 4096 px wide and at most 8192 px tall, export accepts them',async()=>{
  const {frameCountAllowed}=await import('../public/animation.js');
  assert.deepEqual(atlasLayout(24,256),{columns:16,rowsPerClip:2,width:4096,height:2048});
  assert.deepEqual(atlasLayout(30,128),{columns:30,rowsPerClip:1,width:3840,height:512});
  assert.deepEqual(atlasLayout(24,512),{columns:8,rowsPerClip:3,width:4096,height:6144});
  assert.deepEqual(atlasLayout(30,512),{columns:8,rowsPerClip:4,width:4096,height:8192});
  for(const n of [24,30])assert.ok(frameCountAllowed(n));assert.ok(!frameCountAllowed(20));
  const plan=framePlan(24,256);assert.equal(plan[1].frames[23].phase,23/24);assert.equal(plan[3].frames[23].phase,1);
  const input=payload();Object.assign(input,{fps:31});assert.throws(()=>validateAnimation(input),/FPS/);
  Object.assign(input,{fps:24,frameCount:20});assert.throws(()=>validateAnimation(input),/kare sayısı/);
  const big=payload();Object.assign(big,{frameSize:128,frameCount:30,fps:30,sheet:png(3840,384),clips:big.clips.map(c=>({...c,frames:Array(30).fill(png(128,128))}))});
  const out=validateAnimation(big);assert.equal(out.clips[0].frames.length,30);assert.equal(out.fps,30);
  const {decodePng}=await import('../server/domain.mjs');assert.equal(decodePng(png(4096,8192),48*1024*1024,8192).height,8192);assert.throws(()=>decodePng(png(4096,8192)),/4096/);
});
