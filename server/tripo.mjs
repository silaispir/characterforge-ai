// Tripo3D (BYOK): image -> textured 3D model -> auto rig -> preset animations.
// The user's key is passed per request in X-Tripo-Api-Key and never stored or logged.
// Paid steps require explicit consent and are never retried automatically.
import {HttpError,decodePng} from './domain.mjs';

export const TRIPO_BASE='https://openapi.tripo3d.ai/v3';
export const TRIPO_MODEL='v3.1-20260211';
export const TRIPO_RIG_MODEL='v3.0-20260909';
export const TRIPO_ANIMATIONS=['idle','walk','run','jump','slash','shoot','hurt','fall','turn','climb','dive'];
// Prices from Tripo's pricing page (USD). Shown to the user before consent; Tripo bills the actual amount.
export const TRIPO_PRICES={model:.4,rig:.25,animation:.1};

export function userTripoKey(value){
  if(typeof value!=='string'||!value.trim())throw new HttpError(401,'Kendi Tripo API anahtarını gir. Kullanım ücreti senin Tripo hesabına aittir.');
  const key=value.trim();if(key.length<16||key.length>512||!/^[A-Za-z0-9_.-]+$/.test(key))throw new HttpError(400,'Tripo API anahtarı biçimi geçersiz.');
  return key;
}
const taskId=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{6,120}$/.test(v))throw new HttpError(400,'Görev kimliği geçersiz.');return v;};
function failure(status,code,message){
  // Map Tripo's documented failures without forwarding upstream bodies.
  if(status===401||status===403)return new HttpError(401,'Tripo anahtarı geçersiz veya bu işleme izni yok.');
  if(code===2010)return new HttpError(402,'Tripo bakiyesi yetersiz. Tripo hesabına kredi ekle; ücretli istek gerçekleşmedi.');
  if(status===429)return new HttpError(429,'Tripo istek sınırına ulaşıldı. Biraz bekleyip tekrar dene.');
  return new HttpError(502,`Tripo isteği tamamlanamadı${code?` (kod ${code})`:''}.${message?' '+String(message).slice(0,160):''}`);
}
async function call(fetchImpl,key,path,{method='GET',json,form}={}){
  let response;
  try{response=await fetchImpl(TRIPO_BASE+path,{method,headers:{Authorization:`Bearer ${key}`,...(json?{'Content-Type':'application/json'}:{})},body:json?JSON.stringify(json):form,signal:AbortSignal.timeout(120_000)});}
  catch{throw new HttpError(502,'Tripo sunucusuna ulaşılamadı. İstek otomatik tekrarlanmadı.');}
  let data=null;try{data=await response.json();}catch{}
  if(!response.ok||data?.code!==0)throw failure(response.status,data?.code,data?.message);
  return data.data;
}
export async function tripoBalance({apiKey,fetchImpl}){const d=await call(fetchImpl,apiKey,'/account/balance');return {credits:Number(d.balance)||0,amount:String(d.balance_amount??''),currency:d.currency||'USD'};}
export async function startModel({apiKey,fetchImpl,image,quality='standard'}){
  const png=decodePng(image);if(png.bytes.length>20*1024*1024)throw new HttpError(413,'Görsel en fazla 20 MB olabilir.');
  const form=new FormData();form.set('file',new Blob([png.bytes],{type:'image/png'}),'character.png');
  const {file_token}=await call(fetchImpl,apiKey,'/files',{method:'POST',form});
  if(typeof file_token!=='string')throw new HttpError(502,'Tripo yükleme yanıtı geçersiz. Ücretli üretim başlatılmadı.');
  const d=await call(fetchImpl,apiKey,'/generation/image-to-model',{method:'POST',json:{input:file_token,model:TRIPO_MODEL,texture:true,pbr:true,texture_quality:quality==='detailed'?'detailed':'standard',enable_image_autofix:true}});
  return {taskId:taskId(d.task_id)};
}
export async function startRig({apiKey,fetchImpl,modelTask}){
  const d=await call(fetchImpl,apiKey,'/animations/rig',{method:'POST',json:{input:taskId(modelTask),model:TRIPO_RIG_MODEL,rig_type:'biped',spec:'mixamo',out_format:'glb'}});
  return {taskId:taskId(d.task_id)};
}
export function validateAnimations(list){
  if(!Array.isArray(list)||list.length<1||list.length>5||new Set(list).size!==list.length||!list.every(a=>TRIPO_ANIMATIONS.includes(a)))throw new HttpError(400,'1–5 farklı animasyon seç.');
  return list;
}
export async function startAnimations({apiKey,fetchImpl,rigTask,animations}){
  const list=validateAnimations(animations);
  const d=await call(fetchImpl,apiKey,'/animations/retarget',{method:'POST',json:{input:taskId(rigTask),...(list.length===1?{animation:'preset:'+list[0]}:{animations:list.map(a=>'preset:'+a)}),out_format:'glb',animate_in_place:true}});
  return {taskId:taskId(d.task_id)};
}
const STATUS={queued:'queued',running:'running',success:'success',failed:'failed',cancelled:'failed',banned:'failed',expired:'expired'};
export async function taskStatus({apiKey,fetchImpl,id}){
  const d=await call(fetchImpl,apiKey,'/tasks/'+taskId(id));
  const status=d.files_expired?'expired':STATUS[d.status]||'running';
  return {taskId:id,type:typeof d.type==='string'?d.type:null,status,progress:Math.max(0,Math.min(100,Number(d.progress)||0)),hasModel:status==='success'&&typeof d.output?.model_url==='string',preview:status==='success'&&/^https:\/\//.test(d.output?.rendered_image_url||'')?d.output.rendered_image_url:null,cost:typeof d.cost_amount==='string'?d.cost_amount:null,error:status==='failed'?'Tripo görevi başarısız oldu; ücret iade edilir.':null};
}
// Downloads the finished GLB through the server (Tripo URLs are short-lived and the page CSP is same-origin).
export async function taskModel({apiKey,fetchImpl,id}){
  const d=await call(fetchImpl,apiKey,'/tasks/'+taskId(id)),url=d.output?.model_url;
  if(d.status!=='success'||d.files_expired||typeof url!=='string')throw new HttpError(409,'Model henüz hazır değil veya süresi doldu.');
  let parsed;try{parsed=new URL(url);}catch{throw new HttpError(502,'Tripo model adresi geçersiz.');}
  if(parsed.protocol!=='https:')throw new HttpError(502,'Tripo model adresi güvenli değil.');
  let response;try{response=await fetchImpl(parsed.href,{signal:AbortSignal.timeout(120_000)});}catch{throw new HttpError(502,'Model dosyası indirilemedi.');}
  if(!response.ok)throw new HttpError(502,'Model dosyası indirilemedi.');
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length>150*1024*1024)throw new HttpError(413,'Model dosyası çok büyük.');
  if(bytes.toString('ascii',0,4)!=='glTF')throw new HttpError(502,'Tripo beklenen GLB dosyasını döndürmedi.');
  return bytes;
}

// Preview render image proxied as a data URL (page CSP allows only same-origin and data: images).
export async function taskPreview({apiKey,fetchImpl,id}){
  const d=await call(fetchImpl,apiKey,'/tasks/'+taskId(id)),url=d.output?.rendered_image_url;
  if(d.status!=='success'||typeof url!=='string')return {image:null};
  let parsed;try{parsed=new URL(url);}catch{return {image:null};}
  if(parsed.protocol!=='https:')return {image:null};
  let response;try{response=await fetchImpl(parsed.href,{signal:AbortSignal.timeout(30_000)});}catch{return {image:null};}
  const type=(response.headers?.get?.('content-type')||'').split(';')[0].trim();
  if(!response.ok||!['image/png','image/jpeg','image/webp'].includes(type))return {image:null};
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length>8*1024*1024)return {image:null};
  return {image:`data:${type};base64,${bytes.toString('base64')}`};
}
