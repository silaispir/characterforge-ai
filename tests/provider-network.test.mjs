import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderFetch,providerConnectionFailure} from '../server/provider-network.mjs';
import {geminiFailure} from '../server/gemini-diagnostics.mjs';

test('configured proxy is reused while separate customer headers remain per request',async()=>{
  const dispatcher={},requests=[];let agents=0;
  const fetcher=createProviderFetch({env:{HTTPS_PROXY:'http://configured-proxy:8080',NO_PROXY:'localhost'},createAgent:async options=>{agents++;assert.equal(options.httpsProxy,'http://configured-proxy:8080');assert.equal(options.noProxy,'localhost');return dispatcher;},fetchImpl:async(url,options)=>{requests.push(options);return {ok:true};}});
  await fetcher('https://generativelanguage.googleapis.com/',{headers:{'x-goog-api-key':'customer-one'}});
  await fetcher('https://generativelanguage.googleapis.com/',{headers:{'x-goog-api-key':'customer-two'}});
  assert.equal(agents,1);assert.equal(requests[0].dispatcher,dispatcher);assert.equal(requests[1].headers['x-goog-api-key'],'customer-two');assert.equal(requests[0].headers['x-goog-api-key'],'customer-one');
});
test('no proxy leaves the normal transport untouched and provider failures never retry',async()=>{
  let calls=0;const options={headers:{'x-goog-api-key':'customer'}};
  const fetcher=createProviderFetch({env:{},createAgent:()=>assert.fail('No proxy agent needed'),fetchImpl:async(_,received)=>{calls++;assert.equal(received,options);throw Error('failed');}});
  await assert.rejects(fetcher('https://generativelanguage.googleapis.com/',options));assert.equal(calls,1);
});
test('connection diagnostics distinguish access denial, TLS and timeout without exposing proxy credentials',()=>{
  for(const [code,reason] of [['EACCES','access-denied'],['SELF_SIGNED_CERT_IN_CHAIN','certificate'],['ECONNRESET','reset']]){
    const result=providerConnectionFailure(Object.assign(Error('proxy://secret credentials'),{cause:{code}}));
    assert.equal(result.diagnostics.networkReason,reason);assert.ok(!JSON.stringify(result).includes('secret'));assert.ok(!result.message.includes('secret'));
  }
  assert.equal(providerConnectionFailure({name:'TimeoutError'}).status,504);
});
test('Google HTTP 400 invalid API key is not mislabeled as an image model error',async()=>{
  const e=await geminiFailure({status:400,json:async()=>({error:{message:'secret',details:[{reason:'API_KEY_INVALID'}]}})},'gemini-3.1-flash-image');
  assert.equal(e.diagnostics.code,'invalid-key');assert.equal(e.diagnostics.upstreamStatus,400);assert.ok(!e.message.includes('secret'));
});
