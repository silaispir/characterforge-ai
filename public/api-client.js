// Do not retry paid requests automatically, including ambiguous network failures.
export async function postJson(path,body,{key='',fetcher=globalThis.fetch}={}){
  let response;
  try{response=await fetcher(path,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'X-Gemini-Api-Key':key}:{})},body:JSON.stringify(body)});}
  catch{throw Object.assign(Error('Sunucuya ulaşılamadı. Bağlantını kontrol et. İstek otomatik tekrarlanmadı; yeniden denemeden önce Google kullanımını kontrol et.'),{diagnostics:{code:'network-error'}});}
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
