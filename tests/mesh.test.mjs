import test from 'node:test';
import assert from 'node:assert/strict';
import {skinWeights,poseMatrices,deformPoint,solveTwoBone} from '../public/mesh.js';
import {sheetRect} from '../public/sheet.js';
import {CAST} from '../public/world.js';
const rig={head:.25,hip:.53,arms:.25};
test('skin weights form a continuous partition and zero motion preserves source coordinates',()=>{
  const {matrices}=poseMatrices('walk',.3,0,rig);
  for(let y=0;y<=20;y++)for(let x=0;x<=20;x++){
    const u=x/20,v=y/20,w=skinWeights(u,v,rig),p=deformPoint(u,v,w,matrices);
    assert.ok(w.every(n=>n>=0&&Number.isFinite(n)));assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-10);
    assert.ok(Math.abs(p.x-u)<1e-7&&Math.abs(p.y-v)<1e-7);
    const adjacent=skinWeights(u+1e-6,v,rig);assert.ok(w.every((n,i)=>Math.abs(n-adjacent[i])<.001));
  }
});
test('two-bone IK keeps segment lengths and reaches reachable foot targets',()=>{
  const root={x:0,y:0},target={x:.04,y:.37},r=solveTwoBone(root,target,.2,.2);
  assert.ok(Math.abs(Math.hypot(r.joint.x,r.joint.y)-.2)<1e-9);
  assert.ok(Math.abs(Math.hypot(r.end.x-r.joint.x,r.end.y-r.joint.y)-.2)<1e-9);
  assert.ok(Math.hypot(r.end.x-target.x,r.end.y-target.y)<1e-9);
  assert.ok(Number.isFinite(solveTwoBone(root,{x:0,y:0},.2,.2).joint.x));
});
test('walk feet lift and travel independently instead of remaining locked to the floor',()=>{
  const samples=Array.from({length:24},(_,i)=>poseMatrices('walk',i/24,.65,rig).feet);
  for(let side=0;side<2;side++){
    const ys=samples.map(p=>p[side].y),xs=samples.map(p=>p[side].x);
    assert.ok(Math.max(...ys)-Math.min(...ys)>.06);assert.ok(Math.max(...xs)-Math.min(...xs)>.04);
  }
  assert.ok(Math.abs(samples[6][0].y-samples[6][1].y)>.04);
});
test('all mesh clips close their loop and larger strides increase foot clearance',()=>{
  for(const clip of ['idle','walk','jump']){
    const a=poseMatrices(clip,0,.45,rig),b=poseMatrices(clip,1,.45,rig);
    a.matrices.forEach((m,i)=>m.forEach((v,j)=>assert.ok(Math.abs(v-b.matrices[i][j])<1e-7)));
  }
  const low=poseMatrices('walk',.25,.65,rig,.3),high=poseMatrices('walk',.25,.65,rig,1.2);
  assert.ok(high.feet[0].y<low.feet[0].y);
});
test('shared mesh vertices keep a connected, non-inverted surface at the default strength',()=>{
  const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const actor of CAST)for(const clip of ['idle','walk','jump'])for(let step=0;step<=12;step++){
    const {matrices}=poseMatrices(clip,step/12,.65,actor.rig),points=[];
    for(let y=0;y<=40;y++)for(let x=0;x<=24;x++)points.push(deformPoint(x/24,y/40,skinWeights(x/24,y/40,actor.rig),matrices));
    for(let y=0;y<40;y++)for(let x=0;x<24;x++){const i=y*25+x;assert.ok(area(points[i],points[i+1],points[i+25])>0);assert.ok(area(points[i+1],points[i+26],points[i+25])>0);}
  }
});
test('sprite sheet lookup preserves frame order and rejects fractional cells or invalid rows',()=>{
  assert.deepEqual(sheetRect(2048,768,8,3,1,5),{x:1280,y:256,width:256,height:256});
  for(const args of [[2049,768,8,3,0,0],[2048,768,8,3,3,0],[2048,768,8,3,0,8],[2048,768,7,3,0,0],[2048,768,8,3,.5,0],[0,768,8,3,0,0]])assert.throws(()=>sheetRect(...args));
});
