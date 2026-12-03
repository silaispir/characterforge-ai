import test from 'node:test';
import assert from 'node:assert/strict';
import {powerTiming,POWER_NAMES,POWER_COLORS} from '../public/powers.js';
import {powerHit} from '../public/test-scene.js';
test('power timing charges, releases and returns to a clean neutral frame',()=>{
  assert.equal(powerTiming(0).charge,0);assert.equal(powerTiming(1).charge,0);assert.ok(powerTiming(.2).charge>0);assert.equal(powerTiming(.2).release,0);assert.ok(powerTiming(.5).release>.9);assert.equal(Object.keys(POWER_NAMES).length,4);
  for(const color of Object.values(POWER_COLORS))assert.match(color,/^#[0-9a-f]{6}$/i);
});
test('power hit requires range and each ability has its own damage profile',()=>{
  assert.equal(powerHit({x:0,y:0},{x:999,y:0},'luna'),0);assert.equal(powerHit({x:0,y:0},{x:100,y:0},'luna'),25);assert.equal(powerHit({x:0,y:0},{x:100,y:0},'aras'),15);assert.equal(powerHit({x:0,y:0},{x:100,y:0},'veyra'),30);
});
