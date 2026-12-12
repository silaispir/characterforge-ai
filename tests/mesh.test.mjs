import test from 'node:test';
import assert from 'node:assert/strict';
import {skinWeights,poseMatrices,deformPoint,solveTwoBone,pelvisProtection,walkFoot} from '../public/mesh.js';
import {sheetRect,sheetFrameRect} from '../public/sheet.js';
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
    assert.ok(Math.max(...ys)-Math.min(...ys)>.04);assert.ok(Math.max(...xs)-Math.min(...xs)>.005);
  }
  assert.ok(samples.some(p=>Math.abs(p[0].y-p[1].y)>.03));
});
test('all mesh clips close their loop and larger strides increase foot clearance',()=>{
  for(const clip of ['idle','walk','jump','cast']){
    const a=poseMatrices(clip,0,.45,rig),b=poseMatrices(clip,1,.45,rig);
    a.matrices.forEach((m,i)=>m.forEach((v,j)=>assert.ok(Math.abs(v-b.matrices[i][j])<1e-7)));
  }
  const low=poseMatrices('walk',.8,.65,rig,.3),high=poseMatrices('walk',.8,.65,rig,1.2);
  assert.ok(high.feet[0].y<low.feet[0].y);
});
test('shared mesh vertices keep a connected, non-inverted surface at the default strength',()=>{
  const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const actor of CAST)for(const clip of ['idle','walk','jump','cast'])for(let step=0;step<=12;step++){
    const {matrices}=poseMatrices(clip,step/12,.65,actor.rig),points=[];
    for(let y=0;y<=40;y++)for(let x=0;x<=24;x++)points.push(deformPoint(x/24,y/40,skinWeights(x/24,y/40,actor.rig),matrices));
    for(let y=0;y<40;y++)for(let x=0;x<24;x++){const i=y*25+x;assert.ok(area(points[i],points[i+1],points[i+25])>0);assert.ok(area(points[i+1],points[i+26],points[i+25])>0);}
  }
});
test('pelvis has no hand or leg influence and preserves its dimensions through every pose',()=>{
  for(const actor of CAST)for(const clip of ['idle','walk','jump','cast'])for(let frame=0;frame<=16;frame++){
    const r=actor.rig,{matrices}=poseMatrices(clip,frame/16,.65,r);
    const a={x:.29,y:r.hip},b={x:.71,y:r.hip};
    for(const p of [a,b,{x:.5,y:r.hip+.08}]){assert.equal(pelvisProtection(p.x,p.y,r),1);const w=skinWeights(p.x,p.y,r);assert.equal(w[1],1);assert.equal(w.reduce((n,v,i)=>n+(i===1?0:v),0),0);}
    const pa=deformPoint(a.x,a.y,skinWeights(a.x,a.y,r),matrices),pb=deformPoint(b.x,b.y,skinWeights(b.x,b.y,r),matrices);
    assert.ok(Math.abs(Math.hypot(pa.x-pb.x,pa.y-pb.y)-.42)<1e-8);
    for(const index of [6,7,8,9])assert.equal(matrices[index][0],1,'leg projection must not resize width');
  }
});
test('human gait contains contact and swing intervals for alternate feet',()=>{
  assert.equal(walkFoot(0,.1,1).contact,true);assert.equal(walkFoot(0,.8,1).contact,false);assert.equal(walkFoot(1,.3,1).contact,false);
  assert.ok(walkFoot(0,.8,1).lift>walkFoot(0,.1,1).lift);
});
test('sprite sheet lookup preserves frame order and rejects fractional cells or invalid rows',()=>{
  assert.deepEqual(sheetRect(2048,768,8,3,1,5),{x:1280,y:256,width:256,height:256});
  for(const args of [[2049,768,8,3,0,0],[2048,768,8,3,3,0],[2048,768,8,3,0,8],[2048,768,7,3,0,0],[2048,768,8,3,.5,0],[0,768,8,3,0,0]])assert.throws(()=>sheetRect(...args));
});
test('sixteen-frame clips wrap into consecutive rows in the HD atlas',()=>{
  assert.deepEqual(sheetFrameRect(4096,4096,8,8,6,15,16),{x:3584,y:3584,width:512,height:512});
  assert.deepEqual(sheetFrameRect(4096,4096,8,8,2,8,16),{x:0,y:1536,width:512,height:512});
  assert.throws(()=>sheetFrameRect(4096,4096,8,8,7,15,16));
  assert.throws(()=>sheetFrameRect(4096,4096,8,8,0,16,16));
});
test('every cast choreography closes its loop, never folds the single-image mesh, and moves arms fully on layered cutouts',async()=>{
  const {CAST_STYLES,castPose}=await import('../public/mesh.js');
  const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const castStyle of CAST_STYLES){
    const a=poseMatrices('cast',0,.65,rig,.9,{castStyle}),b=poseMatrices('cast',1,.65,rig,.9,{castStyle});
    a.matrices.forEach((m,i)=>m.forEach((v,j)=>assert.ok(Math.abs(v-b.matrices[i][j])<1e-7,castStyle)));
    for(const actor of CAST)for(let step=0;step<=16;step++){
      const {matrices}=poseMatrices('cast',step/16,1,actor.rig,.9,{castStyle}),points=[];
      for(let y=0;y<=40;y++)for(let x=0;x<=24;x++)points.push(deformPoint(x/24,y/40,skinWeights(x/24,y/40,actor.rig),matrices));
      for(let y=0;y<40;y++)for(let x=0;x<24;x++){const i=y*25+x;assert.ok(area(points[i],points[i+1],points[i+25])>0,castStyle);assert.ok(area(points[i+1],points[i+26],points[i+25])>0,castStyle);}
    }
    const peak=Math.max(...Array.from({length:21},(_,i)=>castPose(castStyle,i/20,.65,true).reach[1]));assert.ok(peak>(castStyle==='powerup'?.5:1),castStyle+' must move the casting arm clearly on layered rigs');
  }
  const throwUp=castPose('throw',.3,.65,true),raise=castPose('raise',.3,.65,true),guard=castPose('guard',.6,.65,true);
  assert.ok(throwUp.reach[1]>throwUp.reach[0]+1,'throw raises one arm');assert.ok(Math.abs(raise.reach[0]-raise.reach[1])<.2&&raise.reach[0]>1.5,'orb raises both arms overhead');assert.notDeepEqual(guard,raise);
});
test('arm layer split: arm pixels move to their own layer, stray fragments stay on the body and edge holes become transparent',async()=>{
  const {splitArmPixels,armOnlyWeights}=await import('../public/mesh.js');
  const w=100,h=100,data=new Uint8ClampedArray(w*h*4),put=(x,y,c)=>{const o=(y*w+x)*4;data[o]=c[0];data[o+1]=c[1];data[o+2]=c[2];data[o+3]=255;};
  const r={head:.22,hip:.51,arms:.12};
  for(let y=5;y<95;y++)for(let x=25;x<75;x++)put(x,y,[100,0,100]);          // torso
  for(let y=26;y<50;y++)for(let x=92;x<98;x++)put(x,y,[250,250,250]);       // right arm at the edge
  for(let y=26;y<50;y++)for(let x=3;x<9;x++)put(x,y,[250,250,250]);         // left arm at the edge
  for(let y=30;y<32;y++)for(let x=0;x<2;x++)put(x,y,[100,0,100]);           // a stray cape tip, not connected to the arm
  const {body,arm}=splitArmPixels(data,w,h,{x:0,y:0,width:w,height:h},r);
  const at=(buf,x,y)=>Array.from(buf.slice((y*w+x)*4,(y*w+x)*4+4));
  assert.equal(at(arm,94,40)[3],255);assert.equal(at(arm,5,40)[3],255,'both arms are lifted');
  assert.equal(at(body,94,40)[3],0);assert.equal(at(body,5,40)[3],0,'edge arms leave transparent holes');
  assert.equal(at(arm,50,40)[3],0);assert.deepEqual(at(body,50,40),[100,0,100,255],'torso stays on the body');
  assert.equal(at(arm,0,30)[3],0);assert.equal(at(body,0,30)[3],255,'stray fragment stays on the body');
  const wts=armOnlyWeights({x:.9,y:.4,w:[.2,.3,0,0,.25,.25,0,0,0,0]});assert.ok(Math.abs(wts.reduce((a,b)=>a+b,0)-1)<1e-9);assert.equal(wts[0]+wts[1],0);
  assert.equal(armOnlyWeights({x:.2,y:.9,w:[0,1,0,0,0,0,0,0,0,0]})[2],1);
});

test('Gemini motion keyframes drive shoulder and elbow: bent wind-up, straight release, rest at both ends',async()=>{
  const {normalizeMotion}=await import('../public/vfx.js');const {motionPose,poseMatrices}=await import('../public/mesh.js');
  const motion=normalizeMotion({keys:[{t:.3,leadShoulder:165,leadElbow:120,offShoulder:40,offElbow:30,lean:-8,crouch:.4},{t:.42,leadShoulder:120,leadElbow:10,offShoulder:20,offElbow:20,lean:12,crouch:0},{t:.7,leadShoulder:60,leadElbow:20,offShoulder:10,offElbow:10,lean:6,crouch:0}]});
  assert.equal(motion.keys[0].t,0);assert.equal(motion.keys.at(-1).t,1);
  assert.equal(normalizeMotion({keys:[{t:0}]}),null);assert.equal(normalizeMotion({keys:[{t:0,leadShoulder:999},{t:.5},{t:1}]}).keys[0].leadShoulder,200);
  const wind=motionPose(motion,.3,1,true),rel=motionPose(motion,.42,1,true),rest=motionPose(motion,0,1,true);
  assert.ok(wind.reach[1]>2.8&&wind.bend[1]>2);assert.ok(rel.bend[1]<.2);assert.deepEqual(rest.reach,[0,0]);
  const rig={head:.2,hip:.55,arms:.3};const up=poseMatrices('cast',.3,1,rig,.9,{motion,layered:true}),down=poseMatrices('cast',0,1,rig,.9,{motion,layered:true});
  assert.ok(up.hands[1].y<down.hands[1].y-.3,'lead hand raised');
  assert.ok(Math.abs(motionPose(motion,.3,1,false).reach[1])<=.13,'mesh-only mode stays fold-free');
});

test('crouching in a cast keeps the knees in line: legs shorten instead of bowing into an O',async()=>{
  const {normalizeMotion}=await import('../public/vfx.js');const {poseMatrices,deformPoint,skinWeights}=await import('../public/mesh.js');
  const motion=normalizeMotion({keys:[{t:.3,crouch:1},{t:.42,crouch:1},{t:.7,crouch:0}]}),rig={head:.25,hip:.55,arms:.3};
  const pose=poseMatrices('cast',.35,1,rig,.9,{motion,layered:true});
  for(const x of [.37,.63]){const kneeY=(1+rig.hip)/2,knee=deformPoint(x,kneeY,skinWeights(x,kneeY,rig),pose.matrices),hipP=deformPoint(x,rig.hip+.06,skinWeights(x,rig.hip+.06,rig),pose.matrices),foot=deformPoint(x,.97,skinWeights(x,.97,rig),pose.matrices);
    const line=hipP.x+(foot.x-hipP.x)*(knee.y-hipP.y)/(foot.y-hipP.y);assert.ok(Math.abs(knee.x-line)<.02,'knee stays near the hip-foot line');}
});

test('motion step shifts the body root and older keys without step still play',async()=>{
  const {motionPose}=await import('../public/mesh.js');
  const keys=[{t:0,leadShoulder:0,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0,step:0},{t:.5,leadShoulder:90,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0,step:1},{t:1,leadShoulder:0,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0,step:0}];
  assert.ok(motionPose({keys},.5,1,true).rootX>.01);
  const old=keys.map(({step,...k})=>k);const p=motionPose({keys:old},.5,1,true);
  assert.equal(p.rootX,0);assert.ok(Number.isFinite(p.reach[1]));
});
