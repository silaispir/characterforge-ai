// Do not retry paid requests automatically, including ambiguous network failures.
const browserFetch=(...args)=>globalThis.fetch(...args);
const failure=(message,code)=>Object.assign(Error(`${message} [${code}]`),{diagnostics:{code}});
export async function postJson(path,body,{key='',fetcher=browserFetch}={}){
  // Invalid header values can throw before any request leaves the browser.
  // Do not misreport them (or JSON encoding failures) as server outages.
  key=typeof key==='string'?key.trim():'';
  if(key&&(key.length<16||key.length>512||!/^(?:AQ\.)?[A-Za-z0-9_-]+$/.test(key)))throw failure('Yapıştırılan Gemini anahtarının biçimi geçersiz. Yalnızca API anahtarını, boşluk veya açıklama eklemeden gir. İstek gönderilmedi.','invalid-key-format');
  let encoded;
  try{encoded=JSON.stringify(body);}catch{throw failure('İstek hazırlanamadı. Projeyi yeniden açıp tekrar dene. Google isteği gönderilmedi.','request-preparation');}
  if(globalThis.navigator?.onLine===false)throw failure('Tarayıcı çevrimdışı. İnternet bağlantısı geldikten sonra tekrar dene. İstek gönderilmedi.','browser-offline');
  let response;
  try{response=await fetcher(path,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'X-Gemini-Api-Key':key}:{})},body:encoded});}
  catch(error){
    // Classify known browser failures without exposing native errors or keys.
    if(/illegal invocation|incompatible receiver/i.test(error?.message||''))throw failure('Tarayıcının istek işlevi çalıştırılamadı. Güncel sürümü yüklemek için sayfayı Ctrl+F5 ile yenile.','fetch-context');
    if(error?.name==='NotAllowedError'||error?.name==='SecurityError')throw failure('Tarayıcı siteye bağlantıyı engelledi. Bu site için tarayıcı izinlerini kontrol et.','browser-blocked');
    throw failure('Tarayıcı sunucuya bağlanamadı. Bağlantını ve bu siteyi engelleyen tarayıcı eklentilerini kontrol et. İstek otomatik tekrarlanmadı; yeniden denemeden önce Google kullanımını kontrol et.','network-error');
  }
  let data;
  try{data=await response.json();}catch{
    const hint=response.status===413?'Referans görseli çok büyük. Daha küçük bir PNG kullan.':response.status===504?'Sunucu zaman aşımına uğradı. Yeniden denemeden önce Google kullanımını kontrol et.':'Sunucu geçerli bir yanıt gönderemedi. Bağlantıyı kontrol edip hata kodunu paylaş.';
    throw Object.assign(Error(`${hint} (HTTP ${response.status})`),{status:response.status,diagnostics:{code:'invalid-response'}});
  }
  if(!response.ok){
    let message=typeof data?.error==='string'?data.error:'İşlem tamamlanamadı.';
    if(key)message=message.split(key).join('[anahtar gizlendi]');
    const code=typeof data?.diagnostics?.code==='string'&&/^[a-z-]{1,40}$/.test(data.diagnostics.code)?data.diagnostics.code:null;
    throw Object.assign(Error(`${message} (HTTP ${response.status}${code?' · '+code:''})`),{status:response.status,diagnostics:data?.diagnostics});
  }
  return data;
}
