import test from 'node:test';
import assert from 'node:assert/strict';
import {moveActor,collectNearby} from '../public/test-scene.js';
import {CAST,WORLD} from '../public/world.js';
test('scene movement normalizes diagonal speed and clamps frame time and map bounds',()=>{
  const p={x:450,y:300},straight=moveActor(p,{x:1,y:0},.05),diagonal=moveActor(p,{x:1,y:1},.05);
  assert.ok(Math.abs(Math.hypot(straight.x-p.x,straight.y-p.y)-Math.hypot(diagonal.x-p.x,diagonal.y-p.y))<1e-8);
  assert.deepEqual(moveActor(p,{x:1,y:0},100),straight);
  assert.deepEqual(moveActor({x:41,y:96},{x:-1,y:-1},.05),{x:40,y:95});
});
test('memory traces are collected by proximity and remain collected without mutating inputs',()=>{
  const items=[{x:100,y:100,collected:false},{x:250,y:200,collected:false}];
  const result=collectNearby({x:110,y:100},items);assert.equal(result[0].collected,true);assert.equal(result[1].collected,false);assert.equal(items[0].collected,false);
  assert.equal(collectNearby({x:0,y:0},result)[0].collected,true);
});
test('story cast has distinct assets, briefs and playable rig defaults',()=>{
  assert.equal(new Set(CAST.map(c=>c.id)).size,4);assert.equal(new Set(CAST.map(c=>c.image)).size,4);assert.ok(WORLD.hook.length>100);
  for(const actor of CAST){assert.ok(actor.description.length>=12&&actor.description.length<=2400);assert.equal(actor.palette.length,4);assert.ok(actor.rig.head<actor.rig.hip&&actor.rig.hip<1);}
});
