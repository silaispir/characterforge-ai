import {HttpError} from './domain.mjs';

// Shared server-side transport. Never retries or switches providers on failure.
// The caller chooses the modality; this module makes no free-tier promises.
export async function geminiContent({apiKey,model,parts,generationConfig,fetchImpl=fetch,timeoutMs=90_000}){
  if(!apiKey?.trim())throw new HttpError(503,'Gemini anahtarı eksik. Bilgisayarındaki .env dosyasına GEMINI_API_KEY ekle ve sunucuyu yeniden başlat.');
  if(typeof model!=='string'||!/^gemini-[a-z0-9._-]{1,90}$/i.test(model))throw new HttpError(503,'Gemini model adı geçersiz. Sunucu ayarını kontrol et.');
  let response;
  try{
    response=await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey.trim()},
      body:JSON.stringify({contents:[{role:'user',parts}],generationConfig}),signal:AbortSignal.timeout(timeoutMs)
    });
  }catch(error){throw new HttpError(error.name==='TimeoutError'?504:502,error.name==='TimeoutError'?'Gemini isteği zaman aşımına uğradı. Yeniden denemeden önce kullanımını kontrol et.':'Gemini servisine bağlanılamadı.');}
  if(!response.ok){
    const messages={400:'Gemini isteği kabul etmedi. Model ve istek ayarlarını kontrol et.',401:'Gemini API anahtarı geçersiz.',403:'Gemini anahtarının bu modele erişimi yok. Proje ve model erişimini kontrol et.',404:'Seçilen Gemini modeli bulunamadı.',429:'Gemini kotası veya istek sınırı doldu. Google AI Studio kullanım ekranını kontrol et.'};
    throw new HttpError(response.status===429?429:502,messages[response.status]||'Gemini servisi şu anda isteği tamamlayamadı.');
  }
  let data;try{data=await response.json();}catch{throw new HttpError(502,'Gemini geçerli bir yanıt döndürmedi.');}
  if(data.promptFeedback?.blockReason)throw new HttpError(422,'Gemini bu isteği içerik filtresi nedeniyle işlemedi.');
  const candidate=data.candidates?.[0];
  if(candidate?.finishReason&&candidate.finishReason!=='STOP')throw new HttpError(422,'Gemini üretimi tamamlayamadı. Betimlemeyi kısalt veya değiştir.');
  if(!Array.isArray(candidate?.content?.parts)||candidate.content.parts.length===0)throw new HttpError(502,'Gemini kullanılabilir içerik döndürmedi.');
  return candidate.content.parts;
}
