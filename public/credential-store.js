// Credentials stay outside project data and exports. Persistent storage is opt-in.
export const SESSION_KEY='characterforge.gemini.session.v1';
export const DEVICE_KEY='characterforge.gemini.remembered.v1';
const valid=value=>typeof value==='string'&&value.trim().length>=16&&value.trim().length<=512&&/^(?:AQ\.)?[A-Za-z0-9_-]+$/.test(value.trim());
export function createKeyStore({local,session}={}){
  const get=(storage,id)=>{try{return storage?.getItem(id)||'';}catch{return '';}};
  const remove=(storage,id)=>{try{storage?.removeItem(id);return Boolean(storage);}catch{return false;}};
  const put=(storage,id,value)=>{try{if(!storage)return false;storage.setItem(id,value);return true;}catch{return false;}};
  return {
    read(){const saved=get(local,DEVICE_KEY),temporary=get(session,SESSION_KEY);return valid(saved)?{key:saved.trim(),remember:true}: {key:valid(temporary)?temporary.trim():'',remember:false};},
    write(value,remember){
      const key=value.trim();
      if(!valid(key)){this.clear();return {key,remember:Boolean(remember),saved:false};}
      if(remember&&put(local,DEVICE_KEY,key)){remove(session,SESSION_KEY);return {key,remember:true,saved:true};}
      // Remove the previous persistent key before switching to session storage.
      const removed=remove(local,DEVICE_KEY),saved=put(session,SESSION_KEY,key);
      return {key,remember:false,saved:saved&&removed};
    },
    clear(){const a=remove(local,DEVICE_KEY),b=remove(session,SESSION_KEY);return a&&b;},
    clearSession(){remove(session,SESSION_KEY);}
  };
}
function browserStorage(name){try{return window[name];}catch{return undefined;}}
export function bindGeminiCredentials({input,remember,forget,status,onChange=()=>{}}){
  const store=createKeyStore({local:browserStorage('localStorage'),session:browserStorage('sessionStorage')});
  function display(state){
    remember.checked=state.remember;
    status.textContent=state.saved===false&&valid(state.key)?'Tarayıcı kayda izin vermedi. Anahtar şu an bu sayfada kullanılabilir.':!state.key?'Aynı anahtarı tekrar kullanabilirsin. Yeni anahtar alman gerekmez.':!valid(state.key)?'Anahtarın biçimini kontrol et. En az 16 karakter olmalı; boşluk veya açıklama içermemeli.':state.remember?'Anahtar bu cihazda kaydedildi. Karakter pencerelerinde de kullanılabilir.':'Anahtar bu sekmede kaydedildi; sayfayı yenileyince korunur.';
    onChange(state.key);
  }
  function restore(){const state=store.read();input.value=state.key;display(state);}
  function save(){display(store.write(input.value,remember.checked));}
  input.addEventListener('input',save);remember.addEventListener('change',save);
  forget.addEventListener('click',()=>{const cleared=store.clear();input.value='';display({key:'',remember:false});if(!cleared)status.textContent='Tarayıcı kayıtları silmeye izin vermedi. Site ayarlarından depolamayı temizle.';});
  window.addEventListener('storage',event=>{
    if(event.key!==DEVICE_KEY&&event.key!==null)return;
    // Forgetting a remembered key also invalidates this window's session copy.
    if(!event.newValue)store.clearSession();
    restore();
  });
  window.addEventListener('pageshow',restore);
  restore();return {restore};
}
