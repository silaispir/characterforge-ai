import {HttpError,STYLES,VIEWS,decodePng} from './domain.mjs';
import {geminiFailure} from './gemini-diagnostics.mjs';
import {providerFetch,providerConnectionFailure} from './provider-network.mjs';

export const DEFAULT_GEMINI_IMAGE_MODEL='gemini-3.1-flash-image';
export function userGeminiKey(value){
  if(typeof value!=='string'||!value.trim())throw new HttpError(401,'Kendi Gemini API anahtarını bağlantı alanına gir. Kullanım ücreti senin Google projenize aittir.');
  const key=value.trim();if(key.length<16||key.length>512||!/^(?:AQ\.)?[A-Za-z0-9_-]+$/.test(key))throw new HttpError(400,'Gemini API anahtarı biçimi geçersiz.');
  return key;
}

export function geminiImagePrompt(brief,direction,isEdit=false){
  const view=direction==='back'?'strict rear view from behind, face not visible':VIEWS[direction]||VIEWS.front;
  return `Draw exactly ONE original adult humanoid game character, full body from the complete head to both boot soles. Neutral standing pose, separated arms, visible hands, clear silhouette. Center the character with generous empty padding. No cropping, no outfit-only display, no multiple views, no text, no signature. Camera: ${view}.\nCharacter: ${brief.name}. Description (may be Turkish): ${brief.description}\nStyle: ${STYLES[brief.style]}. Palette guidance: ${brief.palette.join(', ')}.\nUse a flat pure white background without shadow, floor, checkerboard or scenery; background will be removed locally. ${isEdit?(brief.referenceMode==='transform'?'The supplied image is SOURCE MATERIAL, not the final design. It may be a photo, sketch, toy, animal or artwork in any style. TRANSFORM it into the described game character in the requested art style: keep its most recognizable traits (face shape, hair, colors, silhouette, signature items) but redraw it completely as a clean full-body game character following the description.':'Use the supplied character as identity reference. Preserve face, outfit, proportions, colors and equipment while following the requested camera view.'):''}\n${brief.revision?`Requested edit: ${brief.revision}`:''}`;
}

export async function generateGeminiImages({brief,reference,production=false,apiKey,model=DEFAULT_GEMINI_IMAGE_MODEL,fetchImpl=providerFetch,onImage}){
  const views=[],directions=production?['front','side','back']:[brief.view];
  for(const [index,direction] of directions.entries()){
    const ref=index===0?reference:views[0].image;
    const parts=[{text:geminiImagePrompt(brief,direction,Boolean(ref))}];
    if(ref){const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(ref);if(!match)throw new HttpError(400,'Geçersiz referans görsel.');parts.push({inlineData:{mimeType:match[1],data:match[2]}});}
    const result=await geminiContent({apiKey,model,parts,fetchImpl,timeoutMs:240_000,generationConfig:{responseModalities:['TEXT','IMAGE'],imageConfig:{aspectRatio:'2:3',imageSize:'1K'}}});
    const output=result.find(p=>!p.thought&&(p.inlineData||p.inline_data)),blob=output?.inlineData||output?.inline_data,mime=blob?.mimeType||blob?.mime_type;
    if(!blob||!['image/png','image/jpeg','image/webp'].includes(mime)||typeof blob.data!=='string'||blob.data.length>Math.ceil(8*1024*1024*4/3)||!/^[A-Za-z0-9+/]+=*$/.test(blob.data))throw new HttpError(502,'Gemini geçerli bir görsel döndürmedi. Önceki istek ücretlenmiş olabilir; kullanımını kontrol et.');
    const bytes=Buffer.from(blob.data,'base64');
    if(mime==='image/png')decodePng('data:image/png;base64,'+blob.data);
    if(mime==='image/jpeg'&&(bytes.length<3||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255))throw new HttpError(502,'Gemini görsel biçimi geçersiz.');
    if(mime==='image/webp'&&(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'))throw new HttpError(502,'Gemini görsel biçimi geçersiz.');
    views.push({id:production?direction:'front',image:`data:${mime};base64,${blob.data}`});
    if(onImage)await onImage(views,index);
  }
  return views;
}

export async function geminiRaster({prompt,reference,apiKey,model=DEFAULT_GEMINI_IMAGE_MODEL,fetchImpl=providerFetch,imageSize='2K',aspectRatio='1:1'}){
  const parts=[{text:prompt}];
  if(reference){decodePng(reference);parts.push({inlineData:{mimeType:'image/png',data:reference.split(',')[1]}});}
  const result=await geminiContent({apiKey,model,parts,fetchImpl,timeoutMs:240_000,generationConfig:{responseModalities:['TEXT','IMAGE'],imageConfig:{aspectRatio,imageSize}}});
  const part=result.find(p=>!p.thought&&(p.inlineData||p.inline_data)),blob=part?.inlineData||part?.inline_data,mime=blob?.mimeType||blob?.mime_type;
  if(!blob||!['image/png','image/jpeg','image/webp'].includes(mime)||typeof blob.data!=='string'||blob.data.length>Math.ceil(8*1024*1024*4/3)||!/^[A-Za-z0-9+/]+=*$/.test(blob.data))throw new HttpError(502,'Gemini geçerli bir animasyon görseli döndürmedi. İstek ücretlenmiş olabilir.');
  return `data:${mime};base64,${blob.data}`;
}

// Shared server-side transport. Never retries or switches providers on failure.
// The caller chooses the modality; this module makes no free-tier promises.
export async function geminiContent({apiKey,model,parts,generationConfig,fetchImpl=providerFetch,timeoutMs=90_000}){
  if(!apiKey?.trim())throw new HttpError(503,'Gemini anahtarı eksik. Kendi API anahtarını bağlantı alanına gir.');
  if(typeof model!=='string'||!/^gemini-[a-z0-9._-]{1,90}$/i.test(model))throw new HttpError(503,'Gemini model adı geçersiz. Sunucu ayarını kontrol et.');
  let response;
  try{
    response=await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey.trim()},
      body:JSON.stringify({contents:[{role:'user',parts}],generationConfig}),signal:AbortSignal.timeout(timeoutMs)
    });
  }catch(error){throw providerConnectionFailure(error);}
  if(!response.ok){
    throw await geminiFailure(response,model);
  }
  let data;try{data=await response.json();}catch{throw new HttpError(502,'Gemini geçerli bir yanıt döndürmedi.');}
  if(data.promptFeedback?.blockReason)throw new HttpError(422,'Gemini bu isteği içerik filtresi nedeniyle işlemedi.');
  const candidate=data.candidates?.[0];
  if(candidate?.finishReason&&candidate.finishReason!=='STOP')throw new HttpError(422,'Gemini üretimi tamamlayamadı. Betimlemeyi kısalt veya değiştir.');
  if(!Array.isArray(candidate?.content?.parts)||candidate.content.parts.length===0)throw new HttpError(502,'Gemini kullanılabilir içerik döndürmedi.');
  return candidate.content.parts;
}
