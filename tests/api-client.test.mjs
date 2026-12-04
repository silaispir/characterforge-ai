import test from 'node:test';
import assert from 'node:assert/strict';
import {postJson} from '../public/api-client.js';
test('default browser transport preserves the global receiver required by window fetch',async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async function(){assert.equal(this,globalThis,'Window fetch must retain its receiver');calls++;return new Response('{"ok":true}');};
  try{assert.deepEqual(await postJson('/api/gemini/check',{}),{ok:true});assert.equal(calls,1);}finally{globalThis.fetch=original;}
});
test('invalid pasted key is rejected before networking and never echoed as a network error',async()=>{
  for(const key of ['a-long-key-with-Türkçe','secret-key-123456\r\nInjected: secret','https://not-an-api-key.example']){
    let calls=0;await assert.rejects(postJson('/api/generate',{}, {key,fetcher:async()=>{calls++;}}),e=>e.diagnostics.code==='invalid-key-format'&&!e.message.includes(key));assert.equal(calls,0);
  }
});
test('request serialization failures are distinguishable from connection failures',async()=>{
  const body={};body.circular=body;let calls=0;
  await assert.rejects(postJson('/api/generate',body,{fetcher:async()=>{calls++;}}),e=>e.diagnostics.code==='request-preparation');assert.equal(calls,0);
});
test('key travels in header and successful JSON is returned',async()=>{
  let calls=0;
  const result=await postJson('/api/generate',{prompt:'test'},{key:'private-test-key',fetcher:async(path,options)=>{
    calls++;assert.equal(path,'/api/generate');assert.equal(options.headers['X-Gemini-Api-Key'],'private-test-key');assert.ok(!options.body.includes('private-test-key'));
    return new Response(JSON.stringify({image:'example'}));
  }});assert.deepEqual(result,{image:'example'});assert.equal(calls,1);
});
test('quota diagnostics and HTTP status remain visible without echoing a key',async()=>{
  await assert.rejects(postJson('/api/project-sheet',{}, {key:'private-test-key',fetcher:async()=>new Response(JSON.stringify({error:'Kota sıfır private-test-key',diagnostics:{code:'quota-zero',quotaZero:true}}),{status:429})}),e=>{
    assert.equal(e.status,429);assert.equal(e.diagnostics.code,'quota-zero');assert.match(e.message,/HTTP 429/);assert.ok(!e.message.includes('private-test-key'));return true;
  });
});
test('HTML from a platform body limit produces a readable 413 error',async()=>{
  await assert.rejects(postJson('/api/generate',{}, {fetcher:async()=>new Response('<html>Too large</html>',{status:413})}),e=>e.status===413&&/PNG/.test(e.message));
});
test('network errors are never retried automatically',async()=>{
  let calls=0;await assert.rejects(postJson('/api/generate',{}, {fetcher:async()=>{calls++;throw Error('network');}}),e=>e.diagnostics.code==='network-error');assert.equal(calls,1);
});
test('browser invocation and permission failures keep distinct safe diagnostics',async()=>{
  for(const [name,message,code] of [['TypeError','Illegal invocation private-test-key','fetch-context'],['SecurityError','blocked private-test-key','browser-blocked']]){
    let calls=0;
    await assert.rejects(postJson('/api/generate',{}, {key:'private-test-key',fetcher:async()=>{calls++;throw Object.assign(Error(message),{name});}}),e=>e.diagnostics.code===code&&!e.message.includes('private-test-key'));
    assert.equal(calls,1);
  }
});
test('non-JSON timeout keeps its HTTP code instead of a JSON SyntaxError',async()=>{
  await assert.rejects(postJson('/api/generate',{}, {fetcher:async()=>new Response('timeout',{status:504})}),e=>e.status===504&&/zaman aşımı/.test(e.message));
});
