import test from 'node:test';
import assert from 'node:assert/strict';
import {syncCharacterControls,characterControlState} from '../public/control-state.js';
const project={request:{reference:'png',characterReferences:{sera:'other-png'}},plan:{characters:[{id:'luna',name:'Luna',animations:[{id:'walk',name:'Walk'}]},{id:'sera',name:'Sera',animations:[{id:'walk',name:'Walk'}]}]},results:[{id:'luna',image:null,clips:[]},{id:'sera',image:null,clips:[]}],attempts:[]};
function cards(){const buttons=['luna','sera'].map(id=>({dataset:{characterAction:id},disabled:true,textContent:''})),notes=new Map(['luna','sera'].map(id=>[id,{textContent:''}]));return {buttons,notes,querySelectorAll:()=>buttons,querySelector:selector=>notes.get(selector.match(/="([^"]+)"/)[1])};}
test('cards loaded before connection readiness become clickable when the status request completes',()=>{
 const container=cards(),state={project,busy:false,processingState:'loading',planChanged:false};
 syncCharacterControls(container,state);assert.ok(container.buttons.every(b=>b.disabled));
 syncCharacterControls(container,{...state,processingState:'ready'});assert.ok(container.buttons.every(b=>!b.disabled));assert.ok([...container.notes.values()].every(n=>n.textContent.includes('eksik')));
});
test('failed or finished production releases the same previously rendered card buttons',()=>{
 const container=cards(),state={project,processingState:'ready',planChanged:false};
 syncCharacterControls(container,{...state,busy:true});assert.ok(container.buttons.every(b=>b.disabled));
 syncCharacterControls(container,{...state,busy:false});assert.ok(container.buttons.every(b=>!b.disabled));
});
test('connection failure explains recovery and a successful retry re-enables cards without recreating them',()=>{
 const container=cards(),state={project,busy:false,planChanged:false};
 syncCharacterControls(container,{...state,processingState:'error'});assert.ok(container.buttons.every(b=>b.disabled&&b.title.includes('yeniden dene')));
 syncCharacterControls(container,{...state,processingState:'ready'});assert.ok(container.buttons.every(b=>!b.disabled));
});
test('changed plans and already completed clips remain blocked with accurate explanations',()=>{
 const state={project,characterId:'luna',busy:false,processingState:'ready',planChanged:true};assert.equal(characterControlState(state).label,'Planı güncelle');
 const complete=structuredClone(project);complete.results[0].clips=[{id:'walk'}];assert.equal(characterControlState({...state,project:complete,planChanged:false}).label,'Hareketler hazır');
});
