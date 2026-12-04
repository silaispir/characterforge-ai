import test from 'node:test';
import assert from 'node:assert/strict';
import {clipFps,timelineFrame,reorderFrames,updateCharacterMetadata,characterProject,previewSource,unresolvedAttempts} from '../public/character-editor-core.js';
const character={id:'luna',name:'Luna',role:'Alchemist',description:'Adult alchemist in purple',animations:[{id:'walk',name:'Walk',prompt:'Eight walking poses',loop:true}],abilities:[]};
const project={id:'example',plan:{title:'Moon',characters:[character]},request:{characterReferences:{luna:'data:image/png;base64,reference'}},results:[{id:'luna',image:null,clips:[]}]};
test('workspace distinguishes references from generated and imported characters',()=>{
 assert.equal(previewSource(project,character).generated,false);assert.match(previewSource(project,character).label,/Referans/);
 const next=structuredClone(project);next.results[0].image='actual';assert.equal(previewSource(next,character).generated,true);next.results[0].source='import';assert.match(previewSource(next,character).label,/İçe/);
});
test('editor timing loops precisely while a power animation holds the last frame',()=>{
 assert.equal(timelineFrame(1000,8,8,true),0);assert.equal(timelineFrame(1000,8,8,false),7);assert.equal(timelineFrame(250,12,8,true),3);
 assert.equal(clipFps({}),8);for(const fps of [0,25,NaN,1.5,'12'])assert.throws(()=>clipFps({fps}));
});
test('frame reordering preserves eight frames and is non-mutating at bounds',()=>{
 const frames=Array.from({length:8},(_,i)=>i);assert.deepEqual(reorderFrames(frames,2,-1),[0,2,1,3,4,5,6,7]);assert.deepEqual(frames,[0,1,2,3,4,5,6,7]);assert.deepEqual(reorderFrames(frames,0,-1),frames);assert.throws(()=>reorderFrames([1],0,1));
});
test('metadata edits preserve other characters and exports keep only the selected character',()=>{
 const next=structuredClone(project);next.results[0].clips=[{id:'walk',frames:Array(8).fill('frame')}];next.plan.characters.push({...character,id:'aras',name:'Aras'});next.results.push({id:'aras',image:'other',clips:[]});
 const edited=updateCharacterMetadata(next,'luna',{name:'Luna II',role:'Mage',description:'An adult moon mage',animationId:'walk',animationPrompt:'A grounded walk',loop:false,fps:12});
 assert.equal(edited.results[0].clips[0].fps,12);assert.equal(edited.plan.characters[0].animations[0].loop,false);assert.equal(next.plan.characters[0].name,'Luna');assert.deepEqual(edited.results[1],next.results[1]);assert.equal(characterProject(edited,'luna').results.length,1);assert.throws(()=>characterProject(next,'missing'));
});
test('a completed retry clears stale failure prompts without hiding unrelated pending work',()=>{
 const project={attempts:[{id:'luna:walk',status:'failed'},{id:'luna:walk',status:'complete'},{id:'aras:power',status:'requested'}]};assert.deepEqual(unresolvedAttempts(project),[{id:'aras:power',status:'requested'}]);
});
