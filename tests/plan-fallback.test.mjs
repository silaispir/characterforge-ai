import test from 'node:test';
import assert from 'node:assert/strict';
import {withPlanFallback} from '../server/index.mjs';

const refused=code=>Object.assign(new Error('x'),{diagnostics:{code}});
test('top plan model refused before generating falls back once to the free model',async()=>{
  const seen=[];
  const out=await withPlanFallback('gemini-4-carbon',async m=>{seen.push(m);if(m==='gemini-4-carbon')throw refused('quota-zero');return 'ok';});
  assert.deepEqual(seen,['gemini-4-carbon','gemini-3.1-flash-lite']);assert.deepEqual(out,{model:'gemini-3.1-flash-lite',result:'ok'});
});
test('a free-tier limit on the top model also falls back',async()=>{
  const out=await withPlanFallback('gemini-4-carbon',async m=>{if(m==='gemini-4-carbon')throw Object.assign(new Error('x'),{diagnostics:{code:'rate-limit',freeTier:true}});return 'ok';});
  assert.equal(out.model,'gemini-3.1-flash-lite');
});
test('paid rate limits and the free model itself are not retried',async()=>{
  let calls=0;
  await assert.rejects(withPlanFallback('gemini-4-carbon',async()=>{calls++;throw refused('rate-limit');}));
  await assert.rejects(withPlanFallback('gemini-3.1-flash-lite',async()=>{calls++;throw refused('quota-zero');}));
  assert.equal(calls,2);
});
