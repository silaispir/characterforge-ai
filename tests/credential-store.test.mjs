import test from 'node:test';
import assert from 'node:assert/strict';
import {createKeyStore,bindGeminiCredentials,SESSION_KEY,DEVICE_KEY} from '../public/credential-store.js';
const sample='test-key-for-storage-only';
function storage(){const entries=new Map();return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};}

test('same key survives a page reload in the same session without device persistence',()=>{
  const local=storage(),session=storage();
  createKeyStore({local,session}).write(sample,false);
  assert.deepEqual(createKeyStore({local,session}).read(),{key:sample,remember:false});
  assert.equal(local.getItem(DEVICE_KEY),null);
  assert.equal(createKeyStore({local,session:storage()}).read().key,'');
});
test('remembered key is available to another character window and a new session',()=>{
  const local=storage();createKeyStore({local,session:storage()}).write(sample,true);
  assert.deepEqual(createKeyStore({local,session:storage()}).read(),{key:sample,remember:true});
});
test('switching off device persistence removes the persistent copy',()=>{
  const local=storage(),session=storage(),store=createKeyStore({local,session});
  store.write(sample,true);store.write(sample,false);
  assert.equal(local.getItem(DEVICE_KEY),null);assert.equal(session.getItem(SESSION_KEY),sample);
  store.clear();assert.equal(store.read().key,'');
});
test('blocked persistent storage falls back to session and reports failure accurately',()=>{
  const local={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
  const session=storage(),store=createKeyStore({local,session}),result=store.write(sample,true);
  assert.equal(result.remember,false);assert.equal(result.saved,false);assert.equal(session.getItem(SESSION_KEY),sample);
  assert.doesNotThrow(()=>store.clear());
});
test('incomplete key replaces neither a saved key nor a project record',()=>{
  const local=storage(),session=storage(),store=createKeyStore({local,session});store.write(sample,true);store.write('short',false);
  assert.equal(store.read().key,'');assert.equal(session.getItem(SESSION_KEY),null);
});
test('UI restores, remembers, syncs another window and forgets without network calls',()=>{
  const previous=globalThis.window,win=new EventTarget();win.localStorage=storage();win.sessionStorage=storage();globalThis.window=win;
  const control=()=>Object.assign(new EventTarget(),{value:'',checked:false,textContent:''});
  const input=control(),remember=control(),forget=control(),status=control(),changes=[];
  try{
    const binding=bindGeminiCredentials({input,remember,forget,status,onChange:k=>changes.push(k)});
    remember.checked=true;remember.dispatchEvent(new Event('change'));assert.equal(remember.checked,true);
    input.value=sample;input.dispatchEvent(new Event('input'));input.value='';binding.restore();assert.equal(input.value,sample);
    remember.checked=true;remember.dispatchEvent(new Event('change'));assert.equal(win.localStorage.getItem(DEVICE_KEY),sample);
    win.localStorage.setItem(DEVICE_KEY,'a-different-test-key-only');win.dispatchEvent(Object.assign(new Event('storage'),{key:DEVICE_KEY,newValue:'a-different-test-key-only'}));
    assert.equal(input.value,'a-different-test-key-only');
    forget.dispatchEvent(new Event('click'));assert.equal(input.value,'');assert.equal(remember.checked,false);
    binding.restore();assert.equal(input.value,'');assert.equal(changes.at(-1),'');
  }finally{globalThis.window=previous;}
});
