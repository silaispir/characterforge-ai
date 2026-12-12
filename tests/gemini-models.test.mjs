import test from 'node:test';
import assert from 'node:assert/strict';
import {pickModel,resolveGeminiModels,clearModelCache,IMAGE_MODEL_PREFERENCE,PLAN_MODEL_PREFERENCE} from '../server/gemini-models.mjs';

test('a configured model the key cannot see is replaced by the best available one',()=>{
  const available=['gemini-2.5-flash','gemini-2.5-flash-image','gemini-3-pro-image'];
  assert.equal(pickModel(available,'gemini-nano-banana-2.1',IMAGE_MODEL_PREFERENCE,'image'),'gemini-3-pro-image');
  assert.equal(pickModel(available,'gemini-3.1-flash-lite',PLAN_MODEL_PREFERENCE,'text'),'gemini-2.5-flash');
  assert.equal(pickModel(available,'gemini-2.5-flash-image',IMAGE_MODEL_PREFERENCE,'image'),'gemini-2.5-flash-image');
  assert.equal(pickModel(['gemini-9-flash-image-x','gemini-9-flash-tts'],'missing',[], 'image'),'gemini-9-flash-image-x');
  assert.equal(pickModel(null,'configured',IMAGE_MODEL_PREFERENCE,'image'),'configured');
});

test('model listing sends only the key header, never generates and falls back on failure',async()=>{
  clearModelCache();const calls=[];
  const ok=await resolveGeminiModels({apiKey:'list-key-1234567890',imageModel:'gemini-old-image',planModel:'gemini-old',fetchImpl:async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({models:[{name:'models/gemini-3.1-flash-image',supportedGenerationMethods:['generateContent']},{name:'models/gemini-3-flash',supportedGenerationMethods:['generateContent']}]})};}});
  assert.deepEqual([ok.image,ok.plan,ok.listed],['gemini-3.1-flash-image','gemini-3-flash',true]);
  assert.equal(calls.length,1);assert.ok(calls[0].url.includes('/v1beta/models?'));assert.equal(calls[0].init.method,undefined);assert.equal(calls[0].init.headers['x-goog-api-key'],'list-key-1234567890');
  const failed=await resolveGeminiModels({apiKey:'other-key-1234567890',imageModel:'gemini-a-image',planModel:'gemini-b',fetchImpl:async()=>({ok:false,status:403,json:async()=>({})})});
  assert.deepEqual([failed.image,failed.plan,failed.listed],['gemini-a-image','gemini-b',false]);
});

test('newest models win when the key can see them',()=>{
  const available=['gemini-3.1-flash-image','gemini-nano-banana-3','gemini-3.1-flash-lite','gemini-4-carbon'];
  assert.equal(pickModel(available,'missing',IMAGE_MODEL_PREFERENCE,'image'),'gemini-nano-banana-3');
  assert.equal(pickModel(available,'missing',PLAN_MODEL_PREFERENCE,'text'),'gemini-4-carbon');
});
