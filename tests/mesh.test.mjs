import test from 'node:test';
import assert from 'node:assert/strict';
import {skinWeights,poseMatrices,deformPoint,solveTwoBone} from '../public/mesh.js';
import {sheetRect} from '../public/sheet.js';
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
test('walk stance feet stay on the ground and all mesh clips return to the same pose',()=>{
  for(let i=0;i<24;i++){
    const t=i/24,s=Math.sin(t*2*Math.PI),{feet}=poseMatrices('walk',t,.45,rig),stance=s>=0?1:0;
    assert.ok(Math.abs(feet[stance].y-1)<1e-5);
  }
  for(const clip of ['idle','walk','jump']){
    const a=poseMatrices(clip,0,.45,rig),b=poseMatrices(clip,1,.45,rig);
    a.matrices.forEach((m,i)=>m.forEach((v,j)=>assert.ok(Math.abs(v-b.matrices[i][j])<1e-7)));
  }
});
test('shared mesh vertices keep a connected, non-inverted surface at the default strength',()=>{
  const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const clip of ['idle','walk','jump'])for(let step=0;step<=12;step++){
    const {matrices}=poseMatrices(clip,step/12,.45,rig),points=[];
    for(let y=0;y<=40;y++)for(let x=0;x<=24;x++)points.push(deformPoint(x/24,y/40,skinWeights(x/24,y/40,rig),matrices));
    for(let y=0;y<40;y++)for(let x=0;x<24;x++){const i=y*25+x;assert.ok(area(points[i],points[i+1],points[i+25])>0);assert.ok(area(points[i+1],points[i+26],points[i+25])>0);}
  }
});
test('sprite sheet lookup preserves frame order and rejects fractional cells or invalid rows',()=>{
  assert.deepEqual(sheetRect(2048,768,8,3,1,5),{x:1280,y:256,width:256,height:256});
  for(const args of [[2049,768,8,3,0,0],[2048,768,8,3,3,0],[2048,768,8,3,0,8],[2048,768,7,3,0,0],[2048,768,8,3,.5,0],[0,768,8,3,0,0]])assert.throws(()=>sheetRect(...args));
});
