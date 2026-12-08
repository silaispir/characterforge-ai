import {bindGeminiCredentials} from './credential-store.js';
import {postJson} from './api-client.js';
import {syncCharacterControls} from './control-state.js';
import {characterProductionPlan,runCharacterProduction,preferredAnimation,productionReport,clipQuality} from './production.js';
import {writeProject,withProjectLock,projectChannel,announceProject,readProject} from './project-store.js';
import {previewSource,clipFps,unresolvedAttempts,timelineFrame} from './character-editor-core.js';
import {CAST,WORLD} from './world.js';
import {exportBrowserProject} from './project-export.js';
import {clipVfxSpec,composeVfxClip} from './vfx-frames.js';
const $=id=>document.getElementById(id);
let key='',reference=null,project=null,db=null,busy=false,producing=false,stopping=false,toastTimer,previewRaf,previewVersion=0;
let processingReady=false,processingState='loading',checkingGemini=false,cloudDeployment=false,characterReferences={};
const players=[],selections=new Map();let characterJob=null;
function element(tag,text,className){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;}
function toast(text){clearTimeout(toastTimer);$('project-toast').textContent=text;$('project-toast').hidden=false;toastTimer=setTimeout(()=>$('project-toast').hidden=true,7000);}
function setError(message){$('project-error').textContent=message||'';$('project-error').hidden=!message;$('project-form-error').textContent=message||'';$('project-form-error').hidden=Boolean(project)||!message;$('quota-help').hidden=!message||!/kota|istek sınırı/i.test(message);}
function keyReady(){key=$('project-api-key').value.trim();if(key.length<16){$('project-api-key').reportValidity();toast('Kendi Gemini API anahtarını gir.');return false;}return true;}
function inputSnapshot(){return {story:$('game-story').value.trim(),characterCount:Number($('character-count').value),style:$('project-style').value,view:$('project-view').value,animations:$('requested-animations').value.trim(),powers:$('requested-powers').value.trim(),resolution:$('image-resolution').value,reference,referenceMode:$('reference-mode').value,characterReferences};}
function updateControls(){
  const locked=completedCount()>0,changed=planInputsChanged();
  for(const input of $('project-form').querySelectorAll('input,textarea,select,button'))input.disabled=busy||(locked&&!['project-api-key','project-remember-key','forget-project-key','check-gemini','retry-connection'].includes(input.id));
  $('sample-scenario').hidden=Boolean(project);$('load-luna-aras').disabled=busy;
  $('new-project').disabled=busy;$('load-project').disabled=busy;$('saved-projects').disabled=busy;
  $('stop-project').disabled=!busy||!producing;$('generate-project').disabled=busy||!project||!processingReady||!remainingTasks().length||changed;
  $('plan-change-note').hidden=!changed;
  syncCharacterControls($('project-assets'),{project,busy,processingState,planChanged:changed});
  $('check-gemini').disabled=busy||checkingGemini;
  $('retry-connection').hidden=processingState==='ready'||processingState==='loading';
  $('export-project').disabled=busy||!project||remainingTasks().length>0||!$('review-confirm').checked;
}
function planInputsChanged(){if(!project)return false;const now=inputSnapshot();return ['story','characterCount','style','view','animations','powers','reference'].some(k=>now[k]!==project.request[k]);}
function remainingTasks(){if(!project)return [];const tasks=[];for(const c of project.plan.characters){const result=project.results.find(r=>r.id===c.id);if(!result?.image)tasks.push({kind:'character',character:c});for(const a of c.animations)if(!result?.clips.some(clip=>clip.id===a.id))tasks.push({kind:'clip',character:c,animation:a});}return tasks;}
function completedCount(){return project?project.plan.characters.reduce((n,c)=>{const r=project.results.find(r=>r.id===c.id);return n+(r?.image?1:0)+(r?.clips.length||0);},0):0;}
function plannedCount(){return project?.plan.characters.reduce((n,c)=>n+1+c.animations.length,0)||0;}
async function api(path,data,withKey=true){
  if(cloudDeployment&&data.reference)data={...data,reference:await requestReference(data.reference)};
  const encoded=JSON.stringify(data);if(cloudDeployment&&new TextEncoder().encode(encoded).length>4*1024*1024)throw Error('İstek çok büyük. Referans görseli küçült. Ücretli istek gönderilmedi.');
  const result=await postJson(path,data,{key:withKey?key:''});return {json:async()=>result};}
function openDb(){return new Promise((ok,fail)=>{const r=indexedDB.open('characterforge-projects',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});}
function transaction(mode,run){return new Promise((ok,fail)=>{if(!db){fail(Error('Tarayıcı kaydı kullanılamıyor.'));return;}const tx=db.transaction('projects',mode),r=run(tx.objectStore('projects'));let value;r.onsuccess=()=>value=r.result;tx.oncomplete=()=>ok(value);tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error||Error('Kayıt tamamlanamadı.'));});}
async function save(){if(!project)return;await writeProject(project);announceProject(project.id);await listSaved();}
async function listSaved(){if(!db)return;const rows=await transaction('readonly',s=>s.getAll());$('saved-projects').replaceChildren(element('option','Proje seç'));$('saved-projects').firstChild.value='';for(const row of rows.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))){const option=element('option',row.plan.title);option.value=row.id;$('saved-projects').append(option);}if(project)$('saved-projects').value=project.id;return rows;}
function hydrateInputs(){if(!project)return;const r=project.request;$('game-story').value=r.story;$('character-count').value=r.characterCount;$('project-style').value=r.style;$('reference-mode').value=r.referenceMode==='transform'?'transform':'preserve';$('project-view').value=r.view;$('requested-animations').value=r.animations;$('requested-powers').value=r.powers;$('image-resolution').value=r.resolution;reference=r.reference||null;characterReferences=r.characterReferences||{};updateReference();}
function updateReference(){$('reference-preview').hidden=!reference;if(reference)$('reference-image').src=reference;else $('reference-image').removeAttribute('src');}
function download(blob,name){const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function downloadData(data,name){const match=/^data:image\/png;base64,(.+)$/.exec(data);if(!match)return;const bytes=Uint8Array.from(atob(match[1]),c=>c.charCodeAt(0));download(new Blob([bytes],{type:'image/png'}),name);}
async function image(data){const img=new Image();img.src=data;await img.decode();return img;}
async function requestReference(data){
  if(data.length<3.7*1024*1024)return data;
  const img=await image(data);let scale=Math.min(1,1536/Math.max(img.width,img.height));
  for(let attempt=0;attempt<6;attempt++){
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    const png=canvas.toDataURL('image/png');if(png.length<3.7*1024*1024)return png;scale*=.75;
  }
  throw Error('Referans küçültülemedi. Daha küçük PNG seç.');
}
$('load-luna-aras').addEventListener('click',async()=>{
  if(busy||project)return;busy=true;updateControls();setError('');
  try{
    $('game-story').value=WORLD.hook+' '+WORLD.twist+' Tam olarak dört yetişkin kahraman: '+CAST.map(c=>c.name+' — '+c.description+' Rol: '+c.role).join('\n')+' Aynı yüksek ayrıntılı, elle boyanmış oyun sanat dili; doğal insan oranları, eller ve kalçadan bağımsız kol silueti. İlk referans Luna.';
    $('character-count').value='4';$('project-style').value='painted';$('project-view').value='side';$('image-resolution').value='2K';
    $('requested-animations').value='Her karakter için yalnızca iki klip: 1) Doğal insan yürüyüşü: karşı kol-bacak salınımı, topuk teması, ağırlık aktarımı, ayak ucundan kalkış ve serbest salınım; eller kalça şeklini büyütmesin. 2) Kendi gücünü kullandığı tek seferlik animasyon: hazırlık, güç salımı ve toparlanma. Her klip 8 ayrı poz.';
    $('requested-powers').value='Luna: Anı Damlası; iksirini açıp sağ elini uzatır, turkuaz-gümüş aytozu dalgası salınır. Sera: Yankı Oku; yayı gerer, yeşil-bakır enerji okunu bırakır, yay ve omuzlar doğal şekilde toparlanır. Aras: Zaman Kalkanı; sol kolundaki saat düzeneğini etkinleştirir, bronz-kehribar kalkan darbe alır ve söner. Veyra: Tutulma; iki eliyle ay halkası çizer, lacivert-gümüş enerji küresi yayılır ve peleriniyle birlikte söner. Her güç tek ayrı animasyon klibi olsun.';
    characterReferences={};
    for(const c of CAST){const response=await fetch(c.image);if(!response.ok)throw Error(c.name+' referansı yüklenemedi.');const blob=await response.blob();characterReferences[c.name.toLocaleLowerCase('tr')]=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob);});}
    reference=characterReferences.luna;
    updateReference();$('plan-consent').checked=false;$('project-api-key').focus();toast('Dört karakter ve güç senaryosu yüklendi. Anahtarını ekleyip üretim planını hazırlayabilirsin. Ücretli istek gönderilmedi.');
  }catch(error){setError(error.message);}finally{busy=false;updateControls();}
});
function renderPlan(){
  const has=Boolean(project);$('empty-project').hidden=has;$('project-overview').hidden=!has;$('assets-panel').hidden=!has;
  if(!has){$('character-plans').replaceChildren();$('project-assets').replaceChildren();players.length=0;updateControls();return;}
  $('project-title').textContent=project.plan.title;$('project-synopsis').textContent=project.plan.synopsis;
  $('metric-characters').textContent=project.plan.characters.length;$('metric-clips').textContent=project.plan.characters.reduce((n,c)=>n+c.animations.length,0);$('metric-requests').textContent=plannedCount();
  const host=$('character-plans');host.replaceChildren();
  for(const c of project.plan.characters){const card=element('article',null,'plan-card');card.append(element('h3',c.name),element('span',c.role,'role'),element('p',c.description));const chips=element('div',null,'chips');for(const a of c.animations)chips.append(element('span',a.name+(a.loop?' · döngü':''),'chip'));card.append(chips);const abilities=element('ul',null,'abilities');for(const a of c.abilities)abilities.append(element('li',a.name+' — '+a.description));card.append(abilities);host.append(card);}
  updateProgress();renderAssets();updateControls();
}
function updateProgress(){if(!project)return;const remaining=remainingTasks().length,total=plannedCount(),done=completedCount();$('project-progress').style.width=(total?done/total*100:0)+'%';$('image-consent-label').textContent=`Kalan ${remaining} ücretli görsel isteğini kendi Google projemden karşılamayı ve seçtiğim ${project.request.resolution} çözünürlükle üretimi onaylıyorum.`;
  $('production-approval').hidden=remaining===0;
  const uncertain=unresolvedAttempts(project).length>0;$('retry-consent-wrap').hidden=!uncertain;
  $('generate-project').textContent=done?'Eksik varlıklara devam et':'Tüm varlıkları üret';
  if(!busy)$('project-status').textContent=remaining?`${done} / ${total} varlık hazır. ${remaining} görsel isteği kaldı.`:`${done} / ${total} varlık hazır. Animasyonları inceleyip Unity paketini indirebilirsin.`;
}
async function renderAssets(){
  const token=++previewVersion;players.length=0;$('project-assets').replaceChildren();
  for(const c of project.plan.characters){
    const result=project.results.find(r=>r.id===c.id),preview=previewSource(project,c),card=element('article',null,'asset-card'),canvas=element('canvas');canvas.width=canvas.height=512;canvas.setAttribute('aria-label',c.name+' animasyon önizlemesi');
    card.append(element('h3',c.name),canvas);const select=element('select');select.setAttribute('aria-label',c.name+' hareketi');
    const source=element('option',preview.label);source.value='source';select.append(source);
    for(const clip of result?.clips||[]){const option=element('option',c.animations.find(a=>a.id===clip.id)?.name||clip.id);option.value=clip.id;select.append(option);}select.value=preferredAnimation(result,selections.get(c.id));card.append(select);
    const note=element('p',result?.image?'Karakter hazır · Hareket seç veya ayrı pencerede düzenle.':preview.image?'Referans gösteriliyor · Yeni AI çizimi henüz üretilmedi.':'Henüz çizim yok · Düzenle penceresinden PNG yükleyebilir veya üretebilirsin.','hint');card.append(note);
    const actions=element('div',null,'asset-actions'),png=element('button','PNG indir','secondary');png.disabled=!result?.image;png.addEventListener('click',()=>{const clip=result.clips.find(a=>a.id===select.value);downloadData(clip?clip.sheet:result.image,c.id+(clip?'-'+clip.id+'-sheet':'')+'.png');});const open=element('a','Düzenle ↗','secondary');open.href='/character.html?project='+encodeURIComponent(project.id)+'&character='+encodeURIComponent(c.id);open.target='_blank';open.rel='noopener';open.setAttribute('aria-label',c.name+' ayrı pencerede düzenle');const animate=element('button','AI hareketlerini üret','primary');animate.dataset.characterAction=c.id;animate.disabled=true;animate.addEventListener('click',()=>openCharacterJob(c.id));const report=element('button','Test raporu','secondary');report.addEventListener('click',()=>download(new Blob([JSON.stringify(productionReport(project,c.id),null,2)],{type:'application/json'}),c.id+'-test.json'));const replay=element('button','Tekrar oynat','secondary');replay.disabled=!result?.clips.length;replay.addEventListener('click',()=>{const p=players.find(p=>p.canvas===canvas);if(p)p.started=performance.now();});actions.append(animate,open,replay,png,report);const controlReason=element('p',null,'hint');controlReason.dataset.controlReason=c.id;card.append(actions,controlReason);$('project-assets').append(card);syncCharacterControls($('project-assets'),{project,busy,processingState,planChanged:planInputsChanged()});
    if(!preview.image)continue;
    const player={canvas,frames:[],loop:true,started:performance.now()};players.push(player);
    const load=async()=>{const clip=result.clips.find(a=>a.id===select.value),urls=clip?clip.frames:[preview.image];let frames=await Promise.all(urls.map(image));const spec=clip?.vfxLayer?clipVfxSpec(c,clip.id):null;if(spec)frames=composeVfxClip(frames,spec).composite;if(token!==previewVersion)return;player.frames=frames;player.loop=clip?c.animations.find(a=>a.id===clip.id).loop:true;player.fps=clip?clipFps(clip):8;player.started=performance.now();note.textContent=clip?`${frames.length} ${clip.source==='import'?'içe aktarılan':'AI'} karesi${spec?' + '+(c.abilities.find(a=>a.animationId===clip.id)?.name||'güç')+' efekt katmanı':''} · ${(clip.qualityCheck?.issues||clip.warnings||[]).length} teknik uyarı · Kimlik ve hareket incelemesi gerekli.`:(result?.image?'Karakter çizimi hazır · Animasyonları ayrıca üret.':preview.label);};
    select.addEventListener('change',()=>{selections.set(c.id,select.value);load().catch(()=>toast('Önizleme açılamadı.'));});await load();if(token!==previewVersion)return;
  }
}
function tick(now){previewRaf=requestAnimationFrame(tick);for(const p of players){if(!p.frames.length)continue;const index=timelineFrame(now-p.started,p.fps||8,p.frames.length,p.loop),img=p.frames[index];if(!img?.width)continue;const c=p.canvas.getContext('2d'),scale=Math.min(470/img.width,470/img.height),w=img.width*scale,h=img.height*scale;c.clearRect(0,0,512,512);c.imageSmoothingEnabled=project?.request.style!=='pixel';c.drawImage(img,(512-w)/2,(512-h)/2,w,h);};}
$('project-form').addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!keyReady()||!$('project-form').reportValidity())return;
  if(project&&completedCount()){toast('Tamamlanan varlıkları korumak için Yeni proje düğmesini kullan.');return;}
  const request=inputSnapshot();busy=true;updateControls();setError('');$('plan-project').textContent='AI üretim planı hazırlıyor…';
  try{const response=await api('/api/project-plan',{story:request.story,characterCount:request.characterCount,style:request.style,view:request.view,animations:request.animations,powers:request.powers,reference:request.reference,referenceMode:request.referenceMode,textConsent:$('plan-consent').checked}),data=await response.json();project={id:crypto.randomUUID(),createdAt:new Date().toISOString(),request,plan:data.plan,results:data.plan.characters.map(c=>({id:c.id,image:null,clips:[]})),attempts:[],planner:data.model};await save();$('image-consent').checked=false;$('review-confirm').checked=false;renderPlan();toast('Kadron ve animasyon planın hazır. Görsel isteklerini incele.');}
  catch(error){toast(error.message);setError(error.message);}finally{busy=false;$('plan-project').textContent='Üretim planını hazırla';$('plan-consent').checked=false;updateProgress();updateControls();}
});
$('generate-project').addEventListener('click',async()=>{
  if(busy||!project||!keyReady()||planInputsChanged())return;
  if(!$('image-consent').checked){toast('Kalan ücretli görsel isteği sayısını onayla.');return;}
  if(!$('retry-consent-wrap').hidden&&!$('retry-consent').checked){toast('Yarım kalan isteğin ücret durumunu kontrol edip devam onayını işaretle.');return;}
  if(!processingReady){toast('Görsel işleme bileşeni gerekli: npm run setup:images.');return;}
  busy=true;producing=true;stopping=false;setError('');$('image-consent').checked=false;$('review-confirm').checked=false;updateControls();
  try{
    await withProjectLock(project.id,async()=>{
    const latest=await readProject(project.id);if((latest.revision||0)!==(project.revision||0))throw Error('Proje başka pencerede değişti. Güncel projeyi aç.');
    for(const task of remainingTasks()){
      if(stopping)break;
      const c=task.character,result=project.results.find(r=>r.id===c.id),id=c.id+':'+(task.kind==='character'?'character':task.animation.id);
      const attempt={id,status:'requested',at:new Date().toISOString()};project.attempts.push(attempt);await save();
      $('project-status').textContent=`${c.name} · ${task.kind==='character'?'Kimlik çizimi':task.animation.name} üretiliyor. Bu istek ücretlidir.`;
      try{
        if(task.kind==='character'){
          const description=(c.description+' Oyun dünyası: '+project.plan.synopsis).slice(0,2400);
          const response=await api('/api/generate',{name:c.name,description,style:project.request.style,view:project.request.view,palette:c.palette||['#9369dc','#50d7c1','#e8bc76','#302a4c'],provider:'gemini',production:false,reference:project.request.characterReferences?.[c.name.toLocaleLowerCase('tr')]||(project.plan.characters[0].id===c.id?project.request.reference:null),referenceMode:project.request.referenceMode==='transform'&&project.plan.characters[0].id===c.id?'transform':'preserve',billingConsent:true,approvedImageRequests:1});
          const data=await response.json();result.image=data.image;result.model=data.model;result.source='ai';
        }else{
          const response=await api('/api/project-sheet',{plan:project.plan,characterId:c.id,animationId:task.animation.id,style:project.request.style,view:project.request.view,resolution:project.request.resolution,reference:result.image,billingConsent:true,approvedImageRequests:1});const clip=await response.json();result.clips.push({...clip,qualityCheck:clipQuality(clip)});
        }
        attempt.status='complete';await save();updateProgress();renderAssets();
      }catch(error){attempt.status='failed';attempt.error=error.message;if(error.diagnostics)attempt.diagnostics=error.diagnostics;await save();throw error;}
    }
    });
  }catch(error){setError(error.message+' Üretim durduruldu. Tamamlanan varlıklar korundu; otomatik tekrar yapılmadı.');}
  finally{busy=false;producing=false;stopping=false;updateProgress();updateControls();}
});
$('stop-project').addEventListener('click',()=>{stopping=true;$('stop-project').disabled=true;$('project-status').textContent='Mevcut görsel tamamlandıktan sonra yeni istek gönderilmeyecek.';});
$('review-confirm').addEventListener('change',updateControls);
$('export-project').addEventListener('click',async()=>{if(busy||!project||remainingTasks().length||!$('review-confirm').checked)return;busy=true;updateControls();try{download(await exportBrowserProject(project),'characterforge-project-unity.zip');toast('Unity proje paketi indirildi.');}catch(error){setError(error.message);}finally{busy=false;updateControls();}});
for(const id of ['game-story','character-count','project-style','project-view','requested-animations','requested-powers','reference-mode'])$(id).addEventListener('input',()=>{if(project){$('image-consent').checked=false;updateControls();}});
$('image-resolution').addEventListener('change',()=>{if(project&&!completedCount()){project.request.resolution=$('image-resolution').value;$('image-consent').checked=false;save().catch(()=>toast('Çözünürlük ayarı kaydedilemedi.'));updateProgress();}});
$('clear-project-reference').addEventListener('click',()=>{reference=null;characterReferences={};$('project-reference').value='';updateReference();});
$('project-reference').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('En fazla 8 MB PNG, JPEG veya WebP seç.');const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(file);});const img=await image(data);if(maxDimension(img)>4096)throw Error('Görsel boyutu en fazla 4096 piksel olabilir.');const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);const png=c.toDataURL('image/png');if(png.length>Math.ceil(8*1024*1024*4/3)+64)throw Error('PNG çıktısı 8 MB sınırını aşıyor.');reference=png;characterReferences={};updateReference();}catch(error){toast(error.message);e.target.value='';}});
function maxDimension(img){return Math.max(img.width,img.height);}
const credentials=bindGeminiCredentials({input:$('project-api-key'),remember:$('project-remember-key'),forget:$('forget-project-key'),status:$('project-key-storage-status'),onChange:value=>{key=value;$('plan-consent').checked=false;$('image-consent').checked=false;$('key-next-step').textContent=value?'Anahtar hazır. Proje planını veya karakter penceresindeki üretimi başlatabilirsin.':'Anahtar girmek üretimi başlatmaz. Önce planı, sonra görsel isteği sayısını onayla.';}});
$('new-project').addEventListener('click',()=>{if(busy)return;project=null;reference=null;characterReferences={};updateReference();$('project-form').reset();credentials.restore();$('image-consent').checked=false;$('review-confirm').checked=false;setError('');renderPlan();});
$('load-project').addEventListener('click',async()=>{if(busy||!$('saved-projects').value)return;try{project=await transaction('readonly',s=>s.get($('saved-projects').value));hydrateInputs();$('image-consent').checked=false;$('review-confirm').checked=false;$('retry-consent').checked=false;setError('');renderPlan();restoreProductionError();toast('Proje açıldı. Ücretli üretim otomatik başlamadı.');}catch(error){toast(error.message);}});
window.addEventListener('pagehide',()=>{key='';$('project-api-key').value='';cancelAnimationFrame(previewRaf);});
window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});

function jobPreview(){
  if(!project||!characterJob)return;
  const plan=characterProductionPlan(project,characterJob,$('job-use-reference').checked),r=project.results.find(r=>r.id===characterJob);
  $('job-title').textContent=plan.character.name+' · AI hareket üretimi';
  $('job-summary').textContent=plan.reference?'Bu PNG yeniden çizilmeyecek. Gemini, aynı karakterin planlanan hareketlerini sekiz ayrı poz halinde çizecek.':r.image?'Mevcut karakter çizimi korunacak; eksik hareketler üretilecek.':'Önce bir kimlik çizimi, sonra eksik hareketler üretilecek.';
  $('job-count').textContent=plan.tasks.map(t=>t.kind==='character'?'Kimlik çizimi':t.name).join(' · ');
  $('job-consent-label').textContent=plan.imageRequests+' ücretli görsel isteğini kendi Google hesabımdan karşılamayı onaylıyorum.';
  $('job-retry-wrap').hidden=!plan.requiresRetryConsent;
}
function openCharacterJob(id){
  if(busy||!project)return;if(!keyReady())return;if(!processingReady){toast('Görsel işleme bağlantısı hazır değil.');return;}if(planInputsChanged()){toast('Önce değiştirdiğin proje planını kaydet.');return;}
  characterJob=id;$('job-use-reference').checked=true;$('job-consent').checked=false;$('job-retry-consent').checked=false;jobPreview();$('character-job-dialog').showModal();
}
$('job-use-reference').addEventListener('change',()=>{$('job-consent').checked=false;jobPreview();});
$('cancel-character-job').addEventListener('click',()=>$('character-job-dialog').close());
$('character-job-form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!characterJob||!$('job-consent').checked||!keyReady())return;
  const useReference=$('job-use-reference').checked,plan=characterProductionPlan(project,characterJob,useReference),retryConsent=$('job-retry-consent').checked;
  if(plan.requiresRetryConsent&&!retryConsent){toast('Önceki eksik isteği kontrol edip yeniden denemeyi onayla.');return;}
  const id=characterJob;$('character-job-dialog').close();busy=true;producing=true;stopping=false;setError('');$('review-confirm').checked=false;updateControls();
  try{
    project=await runCharacterProduction({projectId:project.id,characterId:id,useReference,approvedImageRequests:plan.imageRequests,retryConsent,read:readProject,write:async p=>{await writeProject(p);announceProject(p.id);},lock:withProjectLock,api:async(path,body)=>await(await api(path,body)).json(),shouldStop:()=>stopping,onProgress:(next,task)=>{project=next;if(task.complete&&task.kind==='clip')selections.set(id,task.id);const message=plan.character.name+' · '+(task.kind==='character'?'Kimlik çizimi':task.name)+' · '+(task.failed?'Üretim durdu':task.complete?'Hazır':'AI çiziyor');$('production-live-status').textContent=message;$('project-status').textContent=message;updateProgress();renderAssets();}});
    $('production-live-status').textContent=stopping?'Üretim duraklatıldı. Hazır hareketler korundu.':plan.character.name+' için hareketler hazır. Önizleme otomatik oynuyor; istersen Tekrar oynat düğmesini kullan.';
  }catch(error){setError(error.message);$('production-live-status').textContent='AI üretimi tamamlanamadı: '+error.message;const latest=await readProject(project.id);if(latest)project=latest;}
  finally{busy=false;producing=false;stopping=false;await listSaved();updateProgress();renderAssets();updateControls();}
});
async function checkGeminiConnection(){if(busy||checkingGemini||!keyReady())return;checkingGemini=true;$('check-gemini').disabled=true;$('gemini-check-status').textContent='Google model erişimi kontrol ediliyor; görsel üretilmiyor.';try{const result=await(await api('/api/gemini/check',{})).json();$('gemini-check-status').textContent=result.message;}catch(error){$('gemini-check-status').textContent=error.message;setError(error.message);}finally{checkingGemini=false;updateControls();}}
$('check-gemini').addEventListener('click',checkGeminiConnection);
$('project-api-key').addEventListener('paste',()=>setTimeout(()=>{if(key.length>=16)checkGeminiConnection();},0));

function restoreProductionError(){const last=project?unresolvedAttempts(project).filter(a=>a.status==='failed').at(-1):null;setError(last?'Son üretim tamamlanamadı: '+last.error:'');}
projectChannel?.addEventListener('message',async event=>{if(busy||!project||event.data.id!==project.id)return;try{project=await readProject(project.id);hydrateInputs();renderPlan();restoreProductionError();}catch(error){toast(error.message);}});
try{db=await openDb();const saved=await listSaved();if(saved.length){project=saved.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];hydrateInputs();renderPlan();restoreProductionError();$('saved-projects').value=project.id;}}catch{toast('Kalıcı tarayıcı kaydı kullanılamıyor. Üretime başlamadan tarayıcı ayarını kontrol et.');}
async function refreshConnection(){processingReady=false;processingState='loading';$('project-connection').textContent='Bağlantı kontrol ediliyor…';updateControls();
try{const response=await fetch('/api/status',{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Sunucu bağlantısı tamamlanamadı.');const r=await response.json(),g=r.providers.gemini;processingReady=g.processingReady;processingState=processingReady?'ready':'unavailable';cloudDeployment=r.deployment==='vercel';if(cloudDeployment){$('local-workshop-note').textContent='Web sürümü: görseller kendi Gemini hesabınla üretilir. Unity paketi bu tarayıcıda hazırlanır. Ücretsiz yerel motor bilgisayarındaki sürümde kullanılabilir.';document.querySelectorAll('[data-local-link]').forEach(link=>{link.href='https://github.com/silaispir/characterforge-ai';link.textContent='Yerel sürüm';});}$('project-connection').textContent=`Plan: ${g.planModel} · Çizim: ${g.model}. ${processingReady?'Görsel işleme hazır.':'Görsel işleme için npm run setup:images gerekli.'}`;}catch{processingReady=false;processingState='error';$('project-connection').textContent='Sunucuya ulaşılamadı. Bağlantıyı yeniden dene; anahtarın bu sekmede kalır.';}
updateControls();}
$('retry-connection').addEventListener('click',()=>refreshConnection());
await refreshConnection();
updateControls();previewRaf=requestAnimationFrame(tick);
