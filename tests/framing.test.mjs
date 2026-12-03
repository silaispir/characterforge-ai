import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alphaBounds,placement} from '../public/framing.js';

test('alpha bounds ignore invisible borders and keep the last occupied pixel',()=>{
  const data=new Uint8ClampedArray(10*20*4);
  for(let y=4;y<16;y++)for(let x=2;x<6;x++)data[(y*10+x)*4+3]=255;
  data[3]=8;
  assert.deepEqual(alphaBounds(data,10,20),{x:2,y:4,width:4,height:12});
  assert.equal(alphaBounds(new Uint8ClampedArray(16),2,2),null);
});
test('character pivot follows visible pixels and horizontal mirroring',()=>{
  const bounds={x:2,y:4,width:4,height:12};
  const normal=placement(10,20,bounds,100,'original');
  const flipped=placement(10,20,bounds,100,'original',true);
  assert.equal(normal.pivotX,.45);assert.ok(Math.abs(normal.pivotY-.2)<1e-9);
  assert.equal(flipped.pivotX,.55);assert.equal(flipped.pivotY,normal.pivotY);
});
test('tight framing keeps the whole character inside the requested padding',()=>{
  const bounds={x:2,y:4,width:4,height:12};
  const tight=placement(10,20,bounds,100,'tight');
  assert.deepEqual(tight.source,bounds);assert.equal(tight.y,4);assert.equal(tight.height,92);
  assert.ok(tight.x>=4&&tight.x+tight.width<=96);assert.ok(Math.abs(tight.pivotY-.04)<1e-9);
  const wide=placement(100,100,{x:5,y:40,width:90,height:20},100,'tight');
  assert.ok(wide.pivotY>0.3,'wide sprites retain a pivot at the visible base, not the canvas edge');
});
