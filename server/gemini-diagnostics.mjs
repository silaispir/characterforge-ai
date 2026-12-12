import {HttpError} from './domain.mjs';
import {providerFetch,providerConnectionFailure} from './provider-network.mjs';
export async function geminiFailure(response,model){
  let data;try{data=await response.json();}catch{}
  const details=Array.isArray(data?.error?.details)?data.error.details:[];
  const reasons=details.map(d=>d?.reason).filter(r=>typeof r==='string');
  const violations=details.flatMap(d=>Array.isArray(d.violations)?d.violations:[]);
  const quotaZero=violations.some(v=>String(v.quotaValue)==='0'),freeTier=violations.some(v=>/free.?tier/i.test(String(v.quotaId||v.quotaMetric||'')));
  let retryAfterSeconds;for(const d of details){if(typeof d.retryDelay==='string'&&/^\d+(\.\d+)?s$/.test(d.retryDelay))retryAfterSeconds=Math.min(86400,Math.ceil(parseFloat(d.retryDelay)));}
  const keyInvalid=reasons.some(r=>['API_KEY_INVALID','API_KEY_EXPIRED'].includes(r));
  const restricted=reasons.some(r=>['API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED','SERVICE_DISABLED'].includes(r));
  const code=response.status===429?(quotaZero?'quota-zero':'rate-limit'):response.status===402?'billing-required':keyInvalid||response.status===401?'invalid-key':restricted||response.status===403?'access-denied':response.status===404?'model-unavailable':'provider-error';
  const messages={'quota-zero':'Bu görsel modeli için kullanılabilir kota 0. Yeni anahtar almak tek başına kota açmaz. Google AI Studio’da model erişimini, faturalandırmayı ve krediyi kontrol et.','rate-limit':'Gemini kotası veya istek sınırı doldu. Google AI Studio kullanım ekranını kontrol et.','billing-required':'Google görsel üretimi için ödeme veya kullanılabilir kredi istiyor.','invalid-key':'Gemini API anahtarı geçersiz.','access-denied':'Gemini anahtarının bu modele erişimi yok.','model-unavailable':'Seçilen Gemini modeli bulunamadı.','provider-error':'Gemini isteği tamamlayamadı. Model ve istek ayarlarını kontrol et.'};
  // A free-tier limit on a paid-only model is not a wait-and-retry case: the
  // key's Google project simply has no billing, so say that plainly.
  const freeTierBlock=code==='rate-limit'&&freeTier;
  const error=new HttpError(response.status===429?429:502,freeTierBlock?`Bu anahtarın Google projesi ücretsiz katmanda; ${model} ücretsiz kotada çalışmıyor. Google AI Studio’da anahtarın projesi için faturalamayı (Set up billing) aç. Google isteği üretimden önce reddetti, ücret alınmadı.`:messages[code]+(code==='rate-limit'&&retryAfterSeconds?' Google en az '+retryAfterSeconds+' saniye beklemeni öneriyor.':''));
  // Return booleans and bounded numbers only; upstream message, project ids,
  // quota strings and credentials are never forwarded.
  error.diagnostics={code,model,upstreamStatus:response.status,quotaZero,freeTier,...(retryAfterSeconds!=null?{retryAfterSeconds}:{})};return error;
}
export async function inspectGeminiKey({apiKey,model,fetchImpl=providerFetch}){
  if(!/^gemini-[a-z0-9._-]{1,90}$/i.test(model))throw new HttpError(400,'Geçersiz model.');
  let response;try{response=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+model,{headers:{'x-goog-api-key':apiKey},signal:AbortSignal.timeout(20000)});}catch(error){throw providerConnectionFailure(error);}
  if(!response.ok)throw await geminiFailure(response,model);
  const data=await response.json();return {authenticated:true,model,supportsGeneration:Array.isArray(data.supportedGenerationMethods)&&data.supportedGenerationMethods.includes('generateContent'),imageQuotaVerified:false,imageRequests:0,message:'Anahtar model bilgisine erişebiliyor. Görsel üretilmedi; görsel üretim kotası henüz doğrulanmadı.'};
}
