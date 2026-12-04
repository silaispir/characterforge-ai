import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProjectPlan,projectImageCount,validateProjectRequest,planProject,projectFiles} from '../server/project.mjs';
const character={id:'hero',name:'Luna',role:'Simyacı',description:'Gümüş saçlı, mor tunikli bir simyacı.',animations:[{id:'idle',name:'Bekleme',prompt:'Eight complete full body breathing poses.',loop:true},{id:'memory',name:'Anı büyüsü',prompt:'Raise the potion, charge, release a teal orb and recover.',loop:false}],abilities:[{name:'Anı Damlası',description:'Turkuaz anı küresi.',animationId:'memory'}]};
const plan={title:'Ay Kırığı',synopsis:'Anıların silindiği vadide geçen bir macera.',characters:[character]};
const request={story:'Anıların kaybolduğu vadide iki simyacının macerası.',characterCount:1,style:'painted',view:'side',animations:'Bekleme ve güç kullanımı.',powers:'Turkuaz anı küresi.'};
test('project planning preserves requested character count and links every power to a real clip',()=>{
  assert.equal(validateProjectPlan(plan,1).characters[0].abilities[0].animationId,'memory');assert.equal(projectImageCount(validateProjectPlan(plan)),3);
  assert.throws(()=>validateProjectPlan(plan,2));assert.throws(()=>validateProjectPlan({...plan,characters:[{...character,abilities:[{...character.abilities[0],animationId:'missing'}]}]}));
  assert.throws(()=>validateProjectPlan({...plan,characters:[{...character,id:'../escape'}]}));assert.throws(()=>validateProjectPlan({...plan,characters:[character,character]}));
  assert.throws(()=>validateProjectRequest({...request,characterCount:100}));
});
test('Gemini project plan is generated as structured data without starting any image request',async()=>{
  const sent=[];const output=await planProject(validateProjectRequest(request),{apiKey:'customer-test',fetchImpl:async(url,init)=>{sent.push(JSON.parse(init.body));return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(plan)}]}}]})};}});
  assert.equal(output.characters.length,1);assert.equal(sent.length,1);assert.equal(sent[0].generationConfig.responseFormat.text.mimeType,'APPLICATION_JSON');assert.ok(!sent[0].generationConfig.responseModalities);
  const schema=sent[0].generationConfig.responseFormat.text.schema;
  assert.equal(schema.properties.characters.minItems,1);assert.equal(schema.properties.characters.maxItems,1);
  assert.equal(schema.properties.characters.items.properties.palette.minItems,4);
  assert.equal(schema.properties.characters.items.properties.palette.items.pattern,'^#[a-fA-F0-9]{6}$');
  assert.equal(schema.properties.characters.items.properties.id.pattern,'^[a-z][a-z0-9-]{0,39}$');
  assert.equal(schema.properties.title.maxLength,100);assert.equal(schema.properties.synopsis.maxLength,2000);
});
test('an invalid AI plan is rejected without silently changing the requested cast or retrying',async()=>{
  let calls=0;await assert.rejects(planProject({...request,characterCount:2},{apiKey:'customer-test',fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(plan)}]}}]})};}}),e=>e.status===502);assert.equal(calls,1);
});
test('project export rejects missing generated characters and clips before creating a package',()=>{
  assert.throws(()=>projectFiles({plan,results:[]},''));assert.throws(()=>projectFiles({plan,results:[{id:'hero',image:'invalid',clips:[]}]},''));
});
