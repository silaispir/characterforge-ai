import {designPower,validatePowerDesignRequest} from './power-design.mjs';
import {userTripoKey,tripoBalance,startModel,startRig,startAnimations,validateAnimations,taskStatus,taskModel,taskPreview,TRIPO_PRICES,TRIPO_ANIMATIONS} from './tripo.mjs';
import {validateCastSheetRequest,castAnimation} from './project.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { HttpError, validateBrief, buildPrompt, decodePng, validateExport, validateGeneration } from './domain.mjs';
import { createZip } from './zip.mjs';
import { localStatus, runLocal, readLatestLocal } from './local-ai.mjs';
import { validateAnimation, animationFiles } from './animation.mjs';
import {characterSetFiles} from './character-set.mjs';
import {generateGeminiImages,userGeminiKey,DEFAULT_GEMINI_IMAGE_MODEL} from './gemini.mjs';
import {inspectGeminiKey} from './gemini-diagnostics.mjs';
import {providerFetch} from './provider-network.mjs';
import {resolveGeminiModels,FREE_PLAN_MODEL} from './gemini-models.mjs';
// The top reasoning model needs a billed key. When Google refuses it before any
// tokens are generated (zero quota, free-tier limit, no billing, model hidden) retry once on the
// free text model so free-tier users still get a plan/motion design.
const UNCHARGED_REFUSALS=new Set(['quota-zero','billing-required','model-unavailable','access-denied']);
export async function withPlanFallback(model,run){
  try{return {model,result:await run(model)};}
  catch(error){const d=error?.diagnostics||{},refused=UNCHARGED_REFUSALS.has(d.code)||(d.code==='rate-limit'&&d.freeTier);if(model===FREE_PLAN_MODEL||!refused)throw error;return {model:FREE_PLAN_MODEL,result:await run(FREE_PLAN_MODEL)};}
}
import {processCloudImages,assetProcessingReady} from './asset-processing.mjs';
import {validateProjectRequest,validateProjectPlan,planProject,generateProjectSheet,projectFiles} from './project.mjs';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const importer = await readFile(new URL('../unity/Editor/CharacterForgeImporter.cs', import.meta.url), 'utf8');
const animationImporter = await readFile(new URL('../unity/Editor/CharacterForgeAnimation.cs', import.meta.url), 'utf8');
const rigImporter = await readFile(new URL('../unity/Editor/CharacterForgeRig.cs', import.meta.url), 'utf8');
const projectImporter = await readFile(new URL('../unity/Editor/CharacterForgeProject.cs', import.meta.url), 'utf8');
const MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1.5';
const KEY = process.env.OPENAI_API_KEY?.trim();
const GEMINI_IMAGE_MODEL=process.env.GEMINI_IMAGE_MODEL||DEFAULT_GEMINI_IMAGE_MODEL;
const GEMINI_PLAN_MODEL=process.env.GEMINI_PLAN_MODEL||'gemini-4-carbon';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.gif':'image/gif' };
const headers = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store'
};
function json(res, status, data) {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  const bytes=Buffer.from(JSON.stringify(data));
  if(!res.streamJson)return res.end(bytes);
  // Real streaming bypasses the buffered Vercel response limit. Respect backpressure.
  res.flushHeaders?.();
  return (async()=>{for(let offset=0;offset<bytes.length;offset+=64*1024){if(res.destroyed)return;if(!res.write(bytes.subarray(offset,offset+64*1024)))await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve();};res.once('drain',done);res.once('close',done);});}res.end();})();
}
async function body(req, maxBytes = 13 * 1024 * 1024) {
  if(req.cloudMode)maxBytes=Math.min(maxBytes,4*1024*1024);
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'JSON gerekli.');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if(req.cloudMode&&size>maxBytes)throw new HttpError(413,'Web isteği en fazla 4 MB olabilir. Referansını küçült. Google isteği gönderilmedi.');
    if (size > maxBytes) throw new HttpError(413, maxBytes > 13 * 1024 * 1024 ? 'Animasyon paketi çok büyük. Kare boyutunu 128 piksele düşür.' : 'Dosya çok büyük. En fazla 8 MB PNG yükleyebilirsin.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Geçersiz JSON.'); }
}
export function createServer({ apiKey = KEY, imageModel = MODEL, fetchImpl = providerFetch, localStatusImpl = localStatus, localRunner = runLocal,geminiImageModel=GEMINI_IMAGE_MODEL,geminiPlanModel=GEMINI_PLAN_MODEL,cloudProcessor=processCloudImages,cloudReady=assetProcessingReady,cloudOrigins=null,onDiagnostic=null,modelResolver=null } = {}) {
  let generating = false;
  // Real Google calls resolve model ids against what the user's key can access;
  // injected test transports keep the configured ids.
  const resolveModels=modelResolver||(fetchImpl===providerFetch?key=>resolveGeminiModels({apiKey:key,imageModel:geminiImageModel,planModel:geminiPlanModel,fetchImpl}):async()=>({image:geminiImageModel,plan:geminiPlanModel}));
  return http.createServer(async (req, res) => {
    try {
      req.cloudMode=Boolean(cloudOrigins);res.streamJson=req.cloudMode;
      // Local guard stays strict. Cloud hosts come only from Vercel's trusted env.
      const origin=req.cloudMode?cloudOrigins.find(o=>new URL(o).host===req.headers.host):`http://${req.headers.host}`;
      if(req.cloudMode?!origin:!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||''))throw new HttpError(403,'Bu sunucu adresi kabul edilmiyor.');
      if (req.headers.origin && req.headers.origin !== origin) throw new HttpError(403, 'Bu kaynaktan istek kabul edilmiyor.');
      const url = new URL(req.url, `http://${req.headers.host}`);
      if(onDiagnostic)res.once('finish',()=>onDiagnostic({path:url.pathname,status:res.statusCode,code:res.diagnosticCode||null}));
      if(req.cloudMode&&!['/api/status','/api/project-plan','/api/project-sheet','/api/generate','/api/gemini/check','/api/power-design','/api/cast-sheet'].includes(url.pathname))throw new HttpError(404,'Bu işlem yerel atölyede kullanılabilir. Web sürümünde proje atölyesini kullan.');
      if(req.method==='POST'&&url.pathname==='/api/gemini/check'){await body(req,1024);const key=userGeminiKey(req.headers['x-gemini-api-key']);const m=await resolveModels(key);return json(res,200,{...await inspectGeminiKey({apiKey:key,model:m.image,fetchImpl}),planModel:m.plan});}
      if (req.method === 'GET' && url.pathname === '/api/local/latest') return json(res, 200, await readLatestLocal());
      if (req.method === 'GET' && url.pathname === '/api/status') return json(res, 200, {
        configured: Boolean(apiKey), model: apiKey ? imageModel : null, version: '0.15.0', busy: generating,deployment:req.cloudMode?'vercel':'local',
        providers: { local: await localStatusImpl(), openai: { configured: Boolean(apiKey), model: imageModel },gemini:{available:true,configured:false,requiresUserKey:true,model:geminiImageModel,planModel:geminiPlanModel,processingReady:await cloudReady(),paid:true,billing:'user-owned-key'} }
      });
      if (req.method === 'POST' && url.pathname === '/api/generate') {
        const input = await body(req), brief = validateBrief(input);
        brief.referenceMode=input.referenceMode==='transform'?'transform':'preserve';
        const reference = input.reference ? decodePng(input.reference) : null;
        if (brief.revision && !reference) throw new HttpError(400, 'Düzenleme için referans karakter gerekli.');
        const provider = input.provider || 'local';
        if(req.cloudMode&&(provider!=='gemini'||input.production))throw new HttpError(400,'Web sürümünde proje atölyesinden kendi Gemini anahtarınla üretim yap.');
        if (!['local', 'openai','gemini'].includes(provider)) throw new HttpError(400, 'Geçersiz üretim motoru.');
        if(input.production!=null&&typeof input.production!=='boolean')throw new HttpError(400,'Geçersiz karakter seti seçimi.');
        if(input.production&&!['local','gemini'].includes(provider))throw new HttpError(400,'Karakter seti üretimi yerel motor veya kendi anahtarınla Gemini üzerinden kullanılabilir.');
        if (generating) throw new HttpError(429, 'Bir karakter zaten üretiliyor. Tamamlandıktan sonra tekrar dene.');
        if (provider === 'local') {
          const generation = validateGeneration(input.generation);
          generating = true;
          try { return json(res, 200, await localRunner(brief, input.reference || null, generation, input.production===true)); }
          finally { generating = false; }
        }
        if(provider==='gemini'){
          const customerKey=userGeminiKey(req.headers['x-gemini-api-key']),count=input.production?3:1;
          if(input.billingConsent!==true||input.approvedImageRequests!==count)throw new HttpError(400,`${count} ücretli görsel isteği için kullanım onayını işaretle.`);
          if(!/^gemini-[a-z0-9._-]{1,90}$/i.test(geminiImageModel))throw new HttpError(503,'Sunucudaki Gemini model ayarı geçersiz.');
          if(!(await cloudReady()))throw new HttpError(503,'Görsel işleme bileşeni hazır değil. npm run setup:images komutunu çalıştır. Gemini isteği gönderilmedi.');
          generating=true;let completed=0;
          try{
            const imageModelId=(await resolveModels(customerKey)).image;
            const views=await generateGeminiImages({brief,reference:input.reference||null,production:input.production===true,apiKey:customerKey,model:imageModelId,fetchImpl,onImage:()=>{completed++;}});
            const result=await cloudProcessor({views,production:input.production===true,model:imageModelId});decodePng(result.image);
            return json(res,200,{...result,model:imageModelId,provider:'gemini',source:'ai',createdAt:new Date().toISOString(),billing:{provider:'Google',account:'user-owned-key',imageRequests:count}});
          }catch(error){
            throw new HttpError(error.status||502,(error.status?error.message:'Gemini üretimi tamamlanamadı.')+(error.diagnostics?.freeTier&&completed===0?'':` ${completed} görsel yanıtı alındı. Gönderilen istekler ücretlenmiş olabilir; yeniden denemeden önce Google kullanımını kontrol et.`),error.diagnostics);
          }finally{generating=false;}
        }
        if (!apiKey) throw new HttpError(503, 'AI bağlantısı kurulmamış. .env dosyasına OPENAI_API_KEY ekleyip uygulamayı yeniden başlat. Örnekler ve PNG içe aktarma çalışır.');
        generating = true;
        try {
          let requestBody, contentType;
          const params = { model: imageModel, prompt: buildPrompt(brief, Boolean(reference)), n: 1, size: '1024x1024', quality: 'medium', background: 'transparent', output_format: 'png' };
          if (reference) {
            requestBody = new FormData();
            for (const [key, value] of Object.entries(params)) requestBody.set(key, String(value));
            requestBody.set('image', new Blob([reference.bytes], { type: 'image/png' }), 'reference.png');
          } else { requestBody = JSON.stringify(params); contentType = 'application/json'; }
          const response = await fetchImpl(`https://api.openai.com/v1/images/${reference ? 'edits' : 'generations'}`, {
            method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, ...(contentType ? { 'Content-Type': contentType } : {}) },
            body: requestBody, signal: AbortSignal.timeout(240_000)
          });
          if (!response.ok) {
            // Never forward upstream response bodies, credentials or internal URLs.
            const messages = { 400: 'Üretim isteği kabul edilmedi. Betimlemeyi veya seçilen modeli kontrol et.', 401: 'API anahtarı geçersiz. .env dosyasını kontrol et.', 403: 'API hesabının bu görsel modeline erişimi yok.', 429: 'AI servisinin kullanım veya bakiye sınırına ulaşıldı.' };
            throw new HttpError(response.status === 429 ? 429 : 502, messages[response.status] || 'AI servisi şu anda yanıt veremiyor. Daha sonra tekrar dene.');
          }
          const data = await response.json(), encoded = data.data?.[0]?.b64_json;
          if (!encoded) throw new HttpError(502, 'AI servisinden görsel alınamadı.');
          const image = `data:image/png;base64,${encoded}`;
          decodePng(image);
          return json(res, 200, { image, model: imageModel, provider:'openai', createdAt: new Date().toISOString() });
        } finally { generating = false; }
      }
      if(req.method==='POST'&&url.pathname==='/api/project-plan'){
        const input=await body(req),request=validateProjectRequest(input),key=userGeminiKey(req.headers['x-gemini-api-key']);
        if(input.textConsent!==true)throw new HttpError(400,'Plan için bir Gemini metin isteğini onayla.');
        if(generating)throw new HttpError(429,'Başka bir üretim sürüyor.');generating=true;
        try{const {model:planModelId,result:plan}=await withPlanFallback((await resolveModels(key)).plan,model=>planProject(request,{apiKey:key,model,fetchImpl}));return json(res,200,{plan,model:planModelId,billing:{account:'user-owned-key',textRequests:1}});}finally{generating=false;}
      }
      if(req.method==='POST'&&url.pathname.startsWith('/api/3d/')){
        const input=await body(req,30*1024*1024),key=userTripoKey(req.headers['x-tripo-api-key']),route=url.pathname.slice(8),consent=input.billingConsent===true;
        if(route==='balance')return json(res,200,{...await tripoBalance({apiKey:key,fetchImpl}),prices:TRIPO_PRICES,animations:TRIPO_ANIMATIONS});
        if(route==='model'){if(!consent)throw new HttpError(400,'3D model üretimi için ücret onayını işaretle.');return json(res,200,{...await startModel({apiKey:key,fetchImpl,image:input.image,quality:input.quality}),estimatedCost:TRIPO_PRICES.model});}
        if(route==='rig'){if(!consent)throw new HttpError(400,'İskelet ekleme için ücret onayını işaretle.');return json(res,200,{...await startRig({apiKey:key,fetchImpl,modelTask:input.modelTask}),estimatedCost:TRIPO_PRICES.rig});}
        if(route==='animate'){const list=validateAnimations(input.animations);if(!consent||input.approvedAnimations!==list.length)throw new HttpError(400,'Seçilen animasyon sayısı için ücret onayını işaretle.');return json(res,200,{...await startAnimations({apiKey:key,fetchImpl,rigTask:input.rigTask,animations:list}),estimatedCost:+(TRIPO_PRICES.animation*list.length).toFixed(2)});}
        if(route==='task')return json(res,200,await taskStatus({apiKey:key,fetchImpl,id:input.taskId}));
        if(route==='preview')return json(res,200,await taskPreview({apiKey:key,fetchImpl,id:input.taskId}));
        if(route==='download'){const bytes=await taskModel({apiKey:key,fetchImpl,id:input.taskId});res.writeHead(200,{...headers,'Content-Type':'model/gltf-binary','Content-Disposition':'attachment; filename="character.glb"'});return res.end(bytes);}
        throw new HttpError(404,'Bilinmeyen 3D işlemi.');
      }
      if(req.method==='POST'&&url.pathname==='/api/power-design'){
        const input=await body(req,16*1024),request=validatePowerDesignRequest(input),key=userGeminiKey(req.headers['x-gemini-api-key']);
        if(input.textConsent!==true)throw new HttpError(400,'Efekt tasarımı için bir Gemini metin isteğini onayla.');
        const {model:planModelId,result:vfx}=await withPlanFallback((await resolveModels(key)).plan,model=>designPower(request,{apiKey:key,model,fetchImpl}));
        return json(res,200,{vfx,model:planModelId,billing:{account:'user-owned-key',textRequests:1}});
      }
      if(req.method==='POST'&&url.pathname==='/api/cast-sheet'){
        const input=await body(req),key=userGeminiKey(req.headers['x-gemini-api-key']),request=validateCastSheetRequest(input);
        if(input.billingConsent!==true||input.approvedImageRequests!==1)throw new HttpError(400,'Bir ücretli büyü animasyonu isteği için onay gerekli.');
        if(generating)throw new HttpError(429,'Başka bir üretim sürüyor.');
        if(!(await cloudReady()))throw new HttpError(503,'Görsel işleme bileşeni gerekli. npm run setup:images. Ücretli istek gönderilmedi.');
        generating=true;
        try{const imageModelId=(await resolveModels(key)).image,image=await generateProjectSheet({character:request.character,animation:castAnimation(request.character),reference:request.reference,style:request.style,view:request.view,resolution:'1K',model:imageModelId,apiKey:key,fetchImpl});const result=await cloudProcessor({mode:'sheet',image});return json(res,200,{...result,id:'cast',vfxLayer:true,model:imageModelId,billing:{account:'user-owned-key',imageRequests:1}});}
        catch(error){throw new HttpError(error.status||502,(error.status?error.message:'Büyü animasyonu üretilemedi.')+(error.diagnostics?.freeTier?'':' İstek ücretlenmiş olabilir. Otomatik tekrar yapılmadı.'),error.diagnostics);}finally{generating=false;}
      }
      if(req.method==='POST'&&url.pathname==='/api/project-sheet'){
        const input=await body(req),key=userGeminiKey(req.headers['x-gemini-api-key']),plan=validateProjectPlan(input.plan);
        const character=plan.characters.find(c=>c.id===input.characterId),animation=character?.animations.find(a=>a.id===input.animationId);
        if(!character||!animation||!['pixel','painted','ink','render3d'].includes(input.style)||!['front','side','threequarter'].includes(input.view)||!['1K','2K'].includes(input.resolution))throw new HttpError(400,'Proje animasyon isteği geçersiz.');
        decodePng(input.reference);if(input.billingConsent!==true||input.approvedImageRequests!==1)throw new HttpError(400,'Bir ücretli animasyon sheet isteği için onay gerekli.');
        if(generating)throw new HttpError(429,'Başka bir üretim sürüyor.');
        if(!(await cloudReady()))throw new HttpError(503,'Görsel işleme bileşeni gerekli. npm run setup:images. Ücretli istek gönderilmedi.');
        generating=true;
        try{const imageModelId=(await resolveModels(key)).image,image=await generateProjectSheet({character,animation,reference:input.reference,style:input.style,view:input.view,resolution:input.resolution,model:imageModelId,apiKey:key,fetchImpl});const result=await cloudProcessor({mode:'sheet',image});return json(res,200,{...result,id:animation.id,vfxLayer:character.abilities.some(p=>p.animationId===animation.id),model:imageModelId,billing:{account:'user-owned-key',imageRequests:1}});}
        catch(error){throw new HttpError(error.status||502,(error.status?error.message:'Animasyon üretilemedi.')+(error.diagnostics?.freeTier?'':' İstek ücretlenmiş olabilir. Otomatik tekrar yapılmadı.'),error.diagnostics);}finally{generating=false;}
      }
      if(req.method==='POST'&&url.pathname==='/api/export-project'){
        const archive=createZip(projectFiles(await body(req,192*1024*1024),projectImporter));res.writeHead(200,{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="characterforge-project-unity.zip"'});return res.end(archive);
      }
      if(req.method==='POST'&&url.pathname==='/api/export-character-set'){
        const files=characterSetFiles(await body(req,48*1024*1024),rigImporter);
        res.writeHead(200,{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="character-set-unity.zip"'});
        return res.end(createZip(files));
      }
      if (req.method === 'POST' && url.pathname === '/api/export-animation') {
        const out=validateAnimation(await body(req, 96 * 1024 * 1024));
        const archive=createZip(animationFiles(out,animationImporter));
        res.writeHead(200,{...headers,'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${out.slug}-animation-unity.zip"`});
        return res.end(archive);
      }
      if (req.method === 'POST' && url.pathname === '/api/export') {
        const input = await body(req), out = validateExport(input);
        const folder = `Assets/CharacterForge/Characters/${out.slug}`;
        const metadata = { schemaVersion: 1, name: out.brief.name, description: out.brief.description, style: out.brief.style, view: out.brief.view, palette: out.brief.palette, pixelsPerUnit: out.ppu, pivot: out.pivot, pivotX:out.pivotX, pivotY:out.pivotY, framing:out.framing, generation:out.generation, width: out.size, height: out.size, source: ['ai', 'import', 'demo', 'concept'].includes(input.source) ? input.source : 'import', exportedAt: new Date().toISOString() };
        const archive = createZip({
          [`${folder}/Character.png`]: out.png.bytes,
          [`${folder}/characterforge.json`]: JSON.stringify(metadata, null, 2),
          'Assets/CharacterForge/Editor/CharacterForgeImporter.cs': importer,
          'README.txt': 'CHARACTERFORGE / UNITY 2D\n\n1. Close Unity or let the editor finish compiling.\n2. Extract this ZIP and copy its Assets folder into the root of your Unity project. Merge folders.\n3. Let Unity compile CharacterForgeImporter.cs.\n4. Run Tools > CharacterForge > Reimport characters (important on first install).\n5. Drag Character.png into your scene.\n6. Optional: select Character.png, then Tools > CharacterForge > Create prefab from selected sprite.\n\nThis is a single static sprite, not a rig or animated sprite sheet. No controller, physics or animation is added.\nThe importer sets pixels per unit, pivot, transparency and filtering from characterforge.json.\nTested by automated ZIP/metadata checks. The C# importer still needs validation in your Unity Editor.\n'
        });
        res.writeHead(200, { ...headers, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${out.slug}-unity.zip"` });
        return res.end(archive);
      }
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'İşlem bulunamadı.');
      if(url.pathname==='/CharacterForgeProject.cs'){res.writeHead(200,{...headers,'Content-Type':'text/plain; charset=utf-8'});return res.end(projectImporter);}
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Desteklenmeyen istek.');
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { throw new HttpError(400, 'Geçersiz yol.'); }
      if (path.includes('\\') || path.includes('\0')) throw new HttpError(403, 'Geçersiz yol.');
      const file = resolve(root, path === '/' ? 'index.html' : `.${path}`);
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new HttpError(403, 'Geçersiz yol.');
      let bytes;
      try { bytes = await readFile(file); } catch { throw new HttpError(404, 'Dosya bulunamadı.'); }
      res.writeHead(200, { ...headers, 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      res.diagnosticCode=error.diagnostics?.code||null;
      if (!res.headersSent) json(res, error.status || 500, { ...(error.diagnostics?{diagnostics:error.diagnostics}:{}),error: error.status ? error.message : error.name === 'TimeoutError' ? 'Üretim zaman aşımına uğradı. Geçmişini kontrol etmeden yeniden üretme; servis isteği işlemiş olabilir.' : 'İşlem tamamlanamadı. Lütfen tekrar dene.' });
      else res.end();
    }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4317);
  createServer({onDiagnostic:process.env.CF_DIAGNOSTICS==='1'?event=>console.log('API '+JSON.stringify(event)):null}).listen(port, '127.0.0.1', async () => {
    const local = await localStatus();
    console.log(`CharacterForge Studio: http://127.0.0.1:${port}\nFree local AI: ${local.configured ? 'ready' : 'run npm run setup:local'}\nOptional OpenAI API: ${KEY ? 'configured' : 'not configured'}`);
  });
}
