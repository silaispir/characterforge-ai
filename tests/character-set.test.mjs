import test from 'node:test';
import assert from 'node:assert/strict';
import {characterSetFiles} from '../server/character-set.mjs';
import {createServer} from '../server/index.mjs';
function png(w,h){const b=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return 'data:image/png;base64,'+b.toString('base64');}
function data(){return {name:'Rig Test',description:'A fully clothed game character',style:'painted',view:'front',palette:['#123456','#654321','#ffffff','#000000'],ppu:64,assetKit:{schemaVersion:1,views:['front','side','back'].map(id=>({id,image:png(64,64),cutout:{schemaVersion:1,direction:id,width:64,height:64,bounds:[4,4,60,60],layers:[{id:'body',bone:1,parent:-1,rect:[20,20,40,40],pivot:[32,32],image:png(20,20)}]}}))}};}
test('character set exports all directions and visible layers while preserving the review requirement',()=>{
  const files=characterSetFiles(data(),'// editor');
  assert.equal(Object.keys(files).length,12);
  const path=Object.keys(files).find(p=>p.endsWith('/front/rig.json')),rig=JSON.parse(files[path]);
  assert.equal(rig.hiddenSurfacesGenerated,false);assert.equal(rig.review.anatomyVerified,false);
  assert.equal(rig.review.status,'needs-art-review');assert.equal(rig.layers[0].path,'Layers/body.png');
});
test('character set rejects forged paths, corrupt part sizes and hierarchy or direction changes',()=>{
  const mutations=[d=>d.assetKit.views[0].cutout.layers[0].id='../escape',d=>d.assetKit.views[0].cutout.layers[0].parent=1,d=>d.assetKit.views[0].cutout.layers[0].image=png(19,20),d=>d.assetKit.views[1].id='front',d=>d.assetKit.views[0].cutout.bounds=[0,0,80,80],d=>d.assetKit.views[0].cutout.layers[0].pivot=[NaN,2]];
  for(const mutate of mutations){const d=data();mutate(d);assert.throws(()=>characterSetFiles(d,''));}
});
test('production generation propagates only explicit boolean local requests',async()=>{
  let called;
  const server=createServer({localRunner:async(...args)=>{called=args;return {image:png(64,64)};}});
  const request={method:'POST',url:'/api/generate',headers:{host:'127.0.0.1:4317','content-type':'application/json'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({...data(),provider:'local',production:true}));}};
  await new Promise(resolve=>server.emit('request',request,{headersSent:false,writeHead(status){assert.equal(status,200);},end(){resolve();}}));
  assert.equal(called[3],true);
});
