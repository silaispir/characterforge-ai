let connection;
export function projectDb(){return connection??=new Promise((ok,fail)=>{const r=indexedDB.open('characterforge-projects',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});}
export async function readProject(id){const db=await projectDb();return new Promise((ok,fail)=>{const r=db.transaction('projects').objectStore('projects').get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});}
export async function writeProject(project){
  const db=await projectDb(),snapshot=structuredClone(project);
  return new Promise((ok,fail)=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),get=store.get(snapshot.id);let conflict=false;
    get.onsuccess=()=>{const latest=get.result;if(latest&&(latest.revision||0)!==(snapshot.revision||0)){conflict=true;tx.abort();return;}snapshot.revision=(snapshot.revision||0)+1;snapshot.updatedAt=new Date().toISOString();store.put(snapshot);};
    tx.oncomplete=()=>{project.revision=snapshot.revision;project.updatedAt=snapshot.updatedAt;ok(project);};tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(conflict?Error('Proje başka pencerede güncellendi. Güncel projeyi açıp tekrar dene.'):tx.error||Error('Proje kaydedilemedi.'));
  });
}
export async function withProjectLock(id,action){
  if(!navigator.locks)throw Error('Bu tarayıcı güvenli çoklu pencere düzenlemeyi desteklemiyor. Güncel Chrome kullan.');
  return navigator.locks.request('characterforge-project:'+id,{ifAvailable:true},lock=>{if(!lock)throw Error('Bu projede başka pencerede üretim veya kayıt sürüyor. Tamamlanmasını bekle.');return action();});
}
export const projectChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('characterforge-project-changes'):null;
export function announceProject(id){projectChannel?.postMessage({id});}
