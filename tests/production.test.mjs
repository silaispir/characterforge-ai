import test from 'node:test';
import assert from 'node:assert/strict';
import {characterProductionPlan,runCharacterProduction,preferredAnimation,productionReport,clipQuality} from '../public/production.js';
import {geminiFailure,inspectGeminiKey} from '../server/gemini-diagnostics.mjs';
const fixture=()=>({id:'p',request:{style:'painted',view:'side',resolution:'2K',reference:'source-png'},plan:{title:'Test',characters:[{id:'luna',name:'Luna',description:'An adult alchemist',animations:[{id:'walk',name:'Walk',loop:true},{id:'power',name:'Power',loop:false}]}]},results:[{id:'luna',image:null,clips:[]}],attempts:[]});
test('existing PNG goes directly to two native animation requests, not an unnecessary identity redraw',async()=>{
 let stored=fixture(),calls=[];const api=async(path,input)=>{calls.push({path,input});return {id:input.animationId,sheet:'sheet',frames:Array.from({length:8},(_,i)=>'pose'+i)};};
 const output=await runCharacterProduction({projectId:'p',characterId:'luna',approvedImageRequests:2,read:async()=>structuredClone(stored),write:async p=>{stored=structuredClone(p);},lock:async(id,run)=>run(),api});
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.path==='/api/project-sheet'&&c.input.reference==='source-png'&&c.input.approvedImageRequests===1));assert.equal(output.results[0].source,'reference');assert.equal(output.results[0].clips.length,2);assert.equal(output.attempts.filter(a=>a.status==='complete').length,2);assert.equal(preferredAnimation(output.results[0]),'walk');assert.ok(!JSON.stringify(productionReport(output,'luna')).includes('source-png'));
});
test('missing source adds one explicitly counted identity call, stale approvals are rejected before calls',async()=>{
 const project=fixture();project.request.reference=null;assert.equal(characterProductionPlan(project,'luna').imageRequests,3);let calls=0;
 await assert.rejects(runCharacterProduction({projectId:'p',characterId:'luna',approvedImageRequests:2,read:async()=>project,write:async()=>{},lock:async(id,run)=>run(),api:async()=>{calls++;}}),/sayısı değişti/);assert.equal(calls,0);
});
test('quota failure stops immediately, preserves source and diagnostics, and does not fabricate frames',async()=>{
 let project=fixture(),calls=0;const failure=Object.assign(Error('Quota zero'),{diagnostics:{code:'quota-zero',quotaZero:true}});
 await assert.rejects(runCharacterProduction({projectId:'p',characterId:'luna',approvedImageRequests:2,read:async()=>structuredClone(project),write:async p=>{project=structuredClone(p);},lock:async(id,run)=>run(),api:async()=>{calls++;throw failure;}}),/Quota zero/);
 assert.equal(calls,1);assert.equal(project.results[0].image,'source-png');assert.equal(project.results[0].clips.length,0);assert.equal(project.attempts[0].status,'failed');assert.equal(project.attempts[0].diagnostics.code,'quota-zero');assert.equal(productionReport(project,'luna').clips[0].ready,false);assert.equal(characterProductionPlan(project,'luna').requiresRetryConsent,true);
});
test('pause and resume only request missing clips; a prior identity error does not retry an adopted PNG',async()=>{
 let project=fixture(),stop=false,calls=0;project.attempts.push({id:'luna:character',status:'failed'});
 const deps={projectId:'p',characterId:'luna',read:async()=>structuredClone(project),write:async p=>{project=structuredClone(p);},lock:async(id,run)=>run(),api:async(path,body)=>{calls++;return {id:body.animationId,sheet:'sheet',frames:Array.from({length:8},(_,i)=>'pose'+i)};}};
 assert.equal(characterProductionPlan(project,'luna').requiresRetryConsent,false);
 await runCharacterProduction({...deps,approvedImageRequests:2,onProgress:(p,t)=>{if(t.complete)stop=true;},shouldStop:()=>stop});assert.equal(calls,1);assert.equal(characterProductionPlan(project,'luna').imageRequests,1);
 await runCharacterProduction({...deps,approvedImageRequests:1});assert.equal(calls,2);assert.equal(project.results[0].clips.length,2);
});
test('autoplay prefers walk, preserves an explicit selection and flags empty-looking repeated output',()=>{
 const r={clips:[{id:'power'},{id:'walk'}]};assert.equal(preferredAnimation(r),'walk');assert.equal(preferredAnimation(r,'power'),'power');assert.equal(preferredAnimation(r,'source'),'source');assert.ok(clipQuality({frames:Array(8).fill('same')}).issues.some(i=>i.issue==='repeated-frames'));
});
test('Gemini diagnostic metadata redacts upstream identifiers, messages and secret fields',async()=>{
 const e=await geminiFailure({status:429,json:async()=>({error:{message:'SECRET-KEY customer-id',details:[{violations:[{quotaValue:'0',quotaId:'FreeTier-secret-customer-id'}]},{retryDelay:'12s'}]}})},'gemini-test');assert.equal(e.diagnostics.code,'quota-zero');assert.equal(e.diagnostics.quotaZero,true);assert.equal(e.diagnostics.freeTier,true);assert.equal(e.diagnostics.retryAfterSeconds,12);assert.ok(!JSON.stringify(e).includes('customer-id'));assert.ok(!e.message.includes('SECRET'));
});
test('key inspection performs one metadata GET, never an image request or a key in URL',async()=>{
 const calls=[];const result=await inspectGeminiKey({apiKey:'private-key',model:'gemini-test',fetchImpl:async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({supportedGenerationMethods:['generateContent']})};}});assert.equal(result.imageRequests,0);assert.equal(result.imageQuotaVerified,false);assert.equal(calls.length,1);assert.ok(!calls[0].url.includes('private-key'));assert.equal(calls[0].init.body,undefined);
});
test('free-tier limit on a paid-only model explains billing instead of a long wait',async()=>{
 const e=await geminiFailure({status:429,json:async()=>({error:{details:[{violations:[{quotaValue:'25',quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]},{retryDelay:'50000s'}]}})},'gemini-nano-banana-3');
 assert.equal(e.diagnostics.code,'rate-limit');assert.equal(e.diagnostics.freeTier,true);assert.match(e.message,/faturalamayı/);assert.match(e.message,/ücret alınmadı/);assert.ok(!e.message.includes('saniye'));
});
