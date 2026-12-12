import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {deflateSync} from 'node:zlib';
import {crc32} from '../server/zip.mjs';
import {createServer} from '../server/index.mjs';
import {normalizeVfx,vfxTimeline,castAnchorFromMask,PRESETS,ARCHETYPES} from '../public/vfx.js';
import {powerSpec} from '../public/powers.js';
import {validateProjectPlan,planProject,validateProjectRequest} from '../server/project.mjs';
import {browserProjectFiles} from '../public/project-export.js';

function png(w=8,h=16){const chunk=(type,b)=>{const len=Buffer.alloc(4),crc=Buffer.alloc(4),data=Buffer.concat([Buffer.from(type),b]);len.writeUInt32BE(b.length);crc.writeUInt32BE(crc32(data));return Buffer.concat([len,data,crc]);};const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(Buffer.alloc(h*(w*4+1)))),chunk('IEND',Buffer.alloc(0))]).toString('base64');}
function dispatch(server,body,key,path){return new Promise(resolve=>{const req=Readable.from([Buffer.from(JSON.stringify(body))]);req.method='POST';req.url=path;req.headers={host:'127.0.0.1:4317','content-type':'application/json',...(key?{'x-gemini-api-key':key}:{})};let raw='';const res={headersSent:false,writeHead(status){this.status=status;this.headersSent=true;},setHeader(){},write(c){raw+=c;},end(c=''){raw+=c;let data;try{data=JSON.parse(raw);}catch{data=raw;}resolve({status:this.status,data});},once(){},on(){}};server.emit('request',req,res);});}
const textResponse=value=>({ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]})});

test('VFX specs are normalized: unknown archetypes, bad colours and extreme intensity are made safe',()=>{
  const v=normalizeVfx({archetype:'meteor',particles:'confetti',core:'white',glow:'#ABCDEF',intensity:9});
  assert.equal(v.archetype,'projectile');assert.equal(v.particles,'motes');assert.equal(v.core,'#ffffff');assert.equal(v.glow,'#abcdef');assert.equal(v.accent,'#abcdef');assert.equal(v.intensity,1.5);
  assert.equal(normalizeVfx(null,'#112233').glow,'#112233');
  for(const preset of Object.values(PRESETS)){const n=normalizeVfx(preset);assert.ok(ARCHETYPES.includes(n.archetype));assert.deepEqual(n,{...preset});}
  assert.equal(powerSpec({type:'aras'}).archetype,'nova');assert.equal(powerSpec({type:'sera',color:'#010203'}).glow,'#010203');
  assert.equal(powerSpec({type:'custom',color:'#445566',vfx:{archetype:'beam'}}).archetype,'beam');
});
test('VFX timeline gathers before release, flashes at release and ends on a clean neutral frame',()=>{
  const at=vfxTimeline;assert.ok(at(.2).gather>.3);assert.ok(at(.2).charge>.3);assert.ok(at(.2).flash<.01);assert.equal(at(.2).sustain,0);
  assert.ok(at(.42).flash>.99);assert.ok(at(.6).sustain>.99);assert.equal(at(.6).gather,0);
  const end=at(1);for(const k of ['gather','charge','sustain','impact','fade'])assert.ok(end[k]<1e-9,k);
  const start=at(0);for(const k of ['gather','charge','sustain','impact'])assert.ok(start[k]<1e-9,k);
});
test('cast anchor finds the outstretched hand on either side and ignores empty frames',()=>{
  const w=40,h=80,draw=(dir)=>{const m=new Uint8Array(w*h);for(let y=10;y<78;y++)for(let x=16;x<24;x++)m[y*w+x]=255;for(let x=0;x<14;x++){const xx=dir>0?24+x:15-x;m[30*w+xx]=255;m[31*w+xx]=255;}return m;};
  const right=castAnchorFromMask(draw(1),w,h);assert.equal(right.facing,1);assert.ok(right.hand.x>34);assert.ok(Math.abs(right.hand.y-30.5)<1.5);assert.equal(right.extended,true);assert.equal(right.ground,77);
  const left=castAnchorFromMask(draw(-1),w,h);assert.equal(left.facing,-1);assert.ok(left.hand.x<5);
  assert.equal(castAnchorFromMask(new Uint8Array(w*h),w,h),null);
});
test('Gemini power design is consented, uses the user key, a strict schema, and returns a normalized spec',async()=>{
  const calls=[];const server=createServer({cloudReady:async()=>true,fetchImpl:async(url,init)=>{calls.push({url,init:JSON.parse(init.body),key:init.headers['x-goog-api-key']});return textResponse({archetype:'beam',particles:'sparks',core:'#FFFFFF',glow:'#8844ff',accent:'#22ddff',intensity:1.2});}});
  const body={name:'Mor Yıldırım',description:'Avucundan mor bir yıldırım ışını çıkar.',character:'Veyra'};
  assert.equal((await dispatch(server,body,'customer-key-123456','/api/power-design')).status,400);assert.equal(calls.length,0);
  assert.equal((await dispatch(server,{...body,textConsent:true},null,'/api/power-design')).status,401);assert.equal(calls.length,0);
  const r=await dispatch(server,{...body,textConsent:true},'customer-key-123456','/api/power-design');
  assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].key,'customer-key-123456');assert.ok(!calls[0].url.includes('customer-key'));
  assert.deepEqual(r.data.vfx,{archetype:'beam',particles:'sparks',core:'#ffffff',glow:'#8844ff',accent:'#22ddff',intensity:1.2});assert.equal(r.data.billing.textRequests,1);
  const config=calls[0].init.generationConfig;assert.equal(config.responseMimeType,'application/json');assert.ok(config.responseJsonSchema.properties.archetype.enum.includes('shield'));
  assert.match(calls[0].init.contents[0].parts[0].text,/Mor Yıldırım/);
});
test('project plans carry a VFX design per power and the planner asks Gemini for it',async()=>{
  const character={id:'veyra',name:'Veyra',role:'Ay büyücüsü',description:'Lacivert pelerinli yetişkin büyücü.',palette:['#202040','#8866ff','#ffffff','#101010'],animations:[{id:'eclipse',name:'Tutulma',prompt:'Eight cast poses',loop:false}],abilities:[{name:'Tutulma',description:'Ay küresi',animationId:'eclipse'}]};
  const plan=validateProjectPlan({title:'Ay',synopsis:'Ay dünyası',characters:[character]},1);
  assert.equal(plan.characters[0].abilities[0].vfx.glow,'#8866ff','missing designs fall back to the palette');
  let sent;const output={title:'Ay',synopsis:'Ay dünyası',characters:[{...character,abilities:[{...character.abilities[0],vfx:{archetype:'orb',particles:'shards',core:'#ffffff',glow:'#7a5cff',accent:'#33ccff',intensity:1.3}}]}]};
  const request=validateProjectRequest({story:'Ay altında geçen bir macera',characterCount:1,style:'painted',view:'side',animations:'Güç',powers:'Tutulma'});
  const result=await planProject(request,{apiKey:'customer-key-123456',fetchImpl:async(url,init)=>{sent=JSON.parse(init.body);return textResponse(output);}});
  assert.equal(result.characters[0].abilities[0].vfx.archetype,'orb');
  const ability=sent.generationConfig.responseJsonSchema.properties.characters.items.properties.abilities.items;assert.ok(ability.required.includes('vfx'));assert.match(sent.contents[0].parts[0].text,/separate engine layer/);
});
test('Unity export writes composited power frames plus a separate transparent VFX layer',()=>{
  const c={id:'luna',name:'Luna',role:'Simyacı',description:'Yetişkin simyacı',palette:['#9369dc','#50d7c1','#e8bc76','#302a4c'],animations:[{id:'walk',name:'Walk',prompt:'walk',loop:true},{id:'drop',name:'Anı Damlası',prompt:'cast',loop:false}],abilities:[{name:'Anı Damlası',description:'küre',animationId:'drop',vfx:PRESETS.luna}]};
  const clip=id=>({id,sheet:png(32,32),frames:Array(8).fill(png())}),project={plan:{title:'Ay',synopsis:'x',characters:[c]},results:[{id:'luna',image:png(),clips:[clip('walk'),{...clip('drop'),vfxLayer:true}]}],request:{style:'painted'}};
  const composite=png(),fx={'luna/drop':{frames:Array(8).fill(composite),layer:Array(8).fill(png())}};
  const files=browserProjectFiles(project,'// editor',fx),root='Assets/CharacterForge/Projects/Ay/luna';
  assert.ok(files[`${root}/Animations/drop/VFX/Frame_007.png`]);assert.ok(!files[`${root}/Animations/walk/VFX/Frame_000.png`]);
  const meta=JSON.parse(files[`${root}/project-character.json`]);const drop=meta.clips.find(x=>x.id==='drop');
  assert.equal(drop.vfx.composited,true);assert.equal(drop.vfx.layerFrames.length,8);assert.equal(drop.vfx.design.archetype,'projectile');assert.equal(meta.clips.find(x=>x.id==='walk').vfx,undefined);
  assert.match(files['README-PROJECT.txt'],/separate transparent layer/);
});
test('each archetype has its own body choreography and the moving hand is found by frame difference',async()=>{
  const {CHOREOGRAPHY,choreographyFor,motionTip}=await import('../public/vfx.js');
  assert.deepEqual(Object.keys(CHOREOGRAPHY).sort(),[...ARCHETYPES].sort());assert.equal(new Set(Object.values(CHOREOGRAPHY).map(c=>c.pose)).size,ARCHETYPES.length);
  assert.match(choreographyFor({archetype:'projectile'}).prompt,/OVERHAND THROW/);assert.match(choreographyFor({archetype:'orb'}).prompt,/above the head/);
  const w=60,h=100,body=()=>{const m=new Uint8Array(w*h);for(let y=10;y<95;y++)for(let x=25;x<35;x++)m[y*w+x]=255;for(let y=4;y<10;y++)for(let x=20;x<50;x++)m[y*w+x]=255;return m;};
  const base=body(),raised=body();for(let y=2;y<30;y++)for(let x=38;x<42;x++)raised[y*w+x]=255;
  const tip=motionTip(raised,base,w,h,{body:{x:30,y:50},height:85,facing:1});assert.ok(tip&&tip.x>=38&&tip.x<42&&tip.y<12,'raised hand, not the static hat brim');
  assert.equal(motionTip(base,base,w,h,{body:{x:30,y:50},height:85,facing:1}),null);
});
test('atelier cast sheet: consent and key gates, power choreography in the prompt, one 1K image, VFX layer flag',async()=>{
  const calls=[];const server=createServer({cloudReady:async()=>true,cloudProcessor:async({mode})=>{assert.equal(mode,'sheet');return {sheet:png(32,32),frames:Array(8).fill(png())};},fetchImpl:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{inlineData:{mimeType:'image/png',data:png(64,64).split(',')[1]}}]}}]})};}});
  const body={name:'Aras',description:'Yetişkin saat ustası muhafız.',style:'painted',view:'front',reference:png(),power:{name:'Zaman Mandalı',description:'Yere vurup zaman dalgası yayar',vfx:PRESETS.aras}};
  assert.equal((await dispatch(server,body,'customer-key-123456','/api/cast-sheet')).status,400);assert.equal(calls.length,0);
  assert.equal((await dispatch(server,{...body,billingConsent:true,approvedImageRequests:1},null,'/api/cast-sheet')).status,401);assert.equal(calls.length,0);
  const r=await dispatch(server,{...body,billingConsent:true,approvedImageRequests:1},'customer-key-123456','/api/cast-sheet');
  assert.equal(r.status,200);assert.equal(r.data.frames.length,8);assert.equal(r.data.vfxLayer,true);assert.equal(calls.length,1);
  const prompt=calls[0].contents[0].parts[0].text;assert.match(prompt,/GROUND SLAM/);assert.match(prompt,/NO magic effects/);assert.equal(calls[0].generationConfig.imageConfig.imageSize,'1K');
});

test('power design asks Gemini for motion keyframes and keeps them',async()=>{
  const calls=[];const motion={keys:[{t:0,leadShoulder:0,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0},{t:.3,leadShoulder:160,leadElbow:120,offShoulder:30,offElbow:20,lean:-6,crouch:.3},{t:.42,leadShoulder:120,leadElbow:10,offShoulder:15,offElbow:10,lean:10,crouch:0},{t:.7,leadShoulder:60,leadElbow:20,offShoulder:5,offElbow:5,lean:4,crouch:0},{t:1,leadShoulder:0,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0}]};
  const server=createServer({fetchImpl:async(url,init)=>{calls.push(JSON.parse(init.body));return textResponse({archetype:'projectile',particles:'sparks',core:'#ffffff',glow:'#aa66ff',accent:'#ccccff',intensity:1.2,motion});}});
  const r=await dispatch(server,{name:'Ay',description:'Mor ay ışığı fırlatır',textConsent:true},'customer-key-123456','/api/power-design');
  assert.equal(r.status,200);assert.equal(r.data.vfx.motion.keys.length,5);assert.equal(r.data.vfx.motion.keys[1].leadElbow,120);
  assert.ok(calls[0].generationConfig.responseJsonSchema.required.includes('motion'));assert.match(calls[0].contents[0].parts[0].text,/never a stiff straight stick arm/);
});

test('every preset carries its own Gemini-designed motion, released at t=0.42',()=>{
  const seen=new Set();
  for(const [id,preset] of Object.entries(PRESETS)){const m=normalizeVfx(preset).motion;assert.ok(m,id);assert.equal(m.keys[0].t,0);assert.equal(m.keys.at(-1).t,1);assert.ok(m.keys.some(k=>k.t===.42),id+' release key');seen.add(JSON.stringify(m.keys));assert.equal(powerSpec({type:id}).motion.keys.length,m.keys.length);}
  assert.equal(seen.size,4,'motions differ');
});

test('aura buildup is kept for attacks, dropped for the aura archetype and drawn before release',()=>{
  assert.equal(normalizeVfx({archetype:'projectile',buildup:'aura'}).buildup,'aura');
  assert.equal(normalizeVfx({archetype:'aura',buildup:'aura'}).buildup,undefined);
  assert.equal(normalizeVfx({archetype:'beam',buildup:'bogus'}).buildup,undefined);
  for(const id of ['luna','aras','veyra'])assert.ok(['projectile','nova','orb'].includes(PRESETS[id].archetype),id+' strikes the enemy');
});

test('lightning is a first-class archetype with its own strike pose and Gemini guide entry',async()=>{
  const {CHOREOGRAPHY,ARCHETYPE_LABELS}=await import('../public/vfx.js');const {VFX_GUIDE}=await import('../server/power-design.mjs');
  assert.ok(ARCHETYPES.includes('lightning'));assert.equal(normalizeVfx({archetype:'lightning',buildup:'aura'}).archetype,'lightning');
  assert.equal(CHOREOGRAPHY.lightning.pose,'strike');assert.equal(ARCHETYPE_LABELS.lightning,'Yıldırım');assert.match(VFX_GUIDE,/lightning = a jagged/);
});
