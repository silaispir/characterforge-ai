import {createHash} from 'node:crypto';
import {providerFetch} from './provider-network.mjs';

// Google renames/retires Gemini model ids over time. A wrong id turns every
// paid request into a 404, so the server asks the user's own key which models
// it can actually call and picks the best match. Listing models is free and
// never generates an image.
export const IMAGE_MODEL_PREFERENCE=['gemini-nano-banana-3','gemini-3-pro-image','gemini-nano-banana-2.1','gemini-3.1-flash-image','gemini-3.1-flash-image-preview','gemini-3-pro-image','gemini-3-pro-image-preview','gemini-3.1-flash-lite-image','gemini-2.5-flash-image'];
// Best reasoning model first; FREE_PLAN_MODEL is the free-tier fallback.
export const FREE_PLAN_MODEL='gemini-3.1-flash-lite';
export const PLAN_MODEL_PREFERENCE=['gemini-4-carbon','gemini-3.8-flash','gemini-3.6-flash','gemini-3.1-flash-lite','gemini-3-flash','gemini-3-flash-preview','gemini-3.1-flash','gemini-2.5-flash','gemini-2.5-flash-lite'];
const cache=new Map(),TTL=10*60*1000;
const keyId=key=>createHash('sha256').update(key).digest('hex').slice(0,24);

export async function listGeminiModels({apiKey,fetchImpl=providerFetch}){
  const id=keyId(apiKey),hit=cache.get(id);if(hit&&Date.now()-hit.at<TTL)return hit.models;
  const models=[];let pageToken='';
  for(let page=0;page<5;page++){
    const url='https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'+(pageToken?'&pageToken='+encodeURIComponent(pageToken):'');
    const response=await fetchImpl(url,{headers:{'x-goog-api-key':apiKey},signal:AbortSignal.timeout(20000)});
    if(!response.ok)return null;
    const data=await response.json().catch(()=>null);if(!data)return null;
    for(const m of data.models||[])if(typeof m?.name==='string'&&Array.isArray(m.supportedGenerationMethods)&&m.supportedGenerationMethods.includes('generateContent'))models.push(m.name.replace(/^models\//,''));
    if(!data.nextPageToken)break;pageToken=data.nextPageToken;
  }
  cache.set(id,{at:Date.now(),models});return models;
}
export function pickModel(available,configured,preference,kind){
  if(!available)return configured;
  if(available.includes(configured))return configured;
  for(const name of preference)if(available.includes(name))return name;
  const isImage=name=>/image/i.test(name);
  const fallback=kind==='image'?available.filter(isImage):available.filter(n=>/flash/i.test(n)&&!isImage(n)&&!/tts|live|audio|embedding|computer|robotics/i.test(n));
  return fallback.sort().reverse()[0]||configured;
}
export async function resolveGeminiModels({apiKey,imageModel,planModel,fetchImpl=providerFetch}){
  let available=null;try{available=await listGeminiModels({apiKey,fetchImpl});}catch{available=null;}
  return {image:pickModel(available,imageModel,IMAGE_MODEL_PREFERENCE,'image'),plan:pickModel(available,planModel,PLAN_MODEL_PREFERENCE,'text'),listed:Boolean(available)};
}
export function clearModelCache(){cache.clear();}
