import test from 'node:test';
import assert from 'node:assert/strict';
import {geminiContent} from '../server/gemini.mjs';

test('Gemini transport keeps its key in a server header and supports structured text and reference parts',async()=>{
  let request;
  const parts=[{text:'Design a game character'},{inlineData:{mimeType:'image/png',data:'AAAA'}}];
  const result=await geminiContent({apiKey:'test-key',model:'gemini-3.1-flash-lite',parts,generationConfig:{responseMimeType:'application/json'},fetchImpl:async(url,init)=>{request={url,init};return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"name":"Hero"}'}]}}]})};}});
  assert.equal(request.init.headers['x-goog-api-key'],'test-key');assert.ok(!request.url.includes('test-key'));
  assert.deepEqual(JSON.parse(request.init.body).contents[0].parts,parts);assert.equal(result[0].text,'{"name":"Hero"}');
});
test('Gemini transport rejects missing keys and unsafe model paths before sending a request',async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;};
  await assert.rejects(geminiContent({apiKey:'',model:'gemini-3.1-flash-lite',parts:[],fetchImpl}),e=>e.status===503);
  await assert.rejects(geminiContent({apiKey:'secret',model:'../other?key=secret',parts:[],fetchImpl}),e=>e.status===503);
  assert.equal(calls,0);
});
test('Gemini errors are redacted, never retried, and never fall back to another provider',async()=>{
  for(const status of [400,401,403,404,429,500]){
    let calls=0;
    await assert.rejects(geminiContent({apiKey:'private-key',model:'gemini-3.1-flash-lite',parts:[],fetchImpl:async()=>{calls++;return {ok:false,status,json:async()=>({error:'private-key confidential upstream detail'})};}}),e=>!e.message.includes('private-key')&&!e.message.includes('upstream')&&e.status===(status===429?429:502));
    assert.equal(calls,1);
  }
});
test('Gemini content filters and incomplete generations do not become successful outputs',async()=>{
  for(const data of [{promptFeedback:{blockReason:'SAFETY'}},{candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'partial'}]}}]},{candidates:[]}]){
    await assert.rejects(geminiContent({apiKey:'test',model:'gemini-3.1-flash-lite',parts:[],fetchImpl:async()=>({ok:true,json:async()=>data})}),e=>[422,502].includes(e.status));
  }
});
