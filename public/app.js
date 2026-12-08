import {bindGeminiCredentials} from './credential-store.js';
import { SAMPLES, createSprite } from './sprites.js';
import { alphaBounds, placement } from './framing.js';
import { createAnimationEditor } from './animation-editor.js';
import { WORLD, CAST } from './world.js';
import { createTestScene } from './test-scene.js';
import { POWER_COLORS } from './powers.js';
import {createModel3d} from './model3d.js';
const $=id=>document.getElementById(id);
const state={style:'pixel',imageStyle:'pixel',image:null,source:'demo',sourceWidth:64,sourceHeight:64,reference:null,flip:false,zoom:1,configured:false,busy:false,sampleId:'witch',createdAt:null,model:null,id:null,provider:'local',boundsImage:null,bounds:null,generation:null,promptTruncated:false,assetKit:null,cutout:null,kitDirection:'front'};
const canvas=$('character-canvas'), ctx=canvas.getContext('2d');
let geminiUserKey="";
let db, toastTimer, pendingDelete=null, connectionKnown=false, animator, demo;
const sourceLabels={demo:'Kodla çizilmiş demo',concept:'Hazır konsept · AI çizimi',ai:'AI ile üretildi · Sonucu kontrol et',import:'İçe aktarılan PNG'};
const styles={pixel:'PIXEL ART',painted:'BOYAMA',ink:'ÇİZGİ'};
function toast(message,error=false){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.toggle('error',error);$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,error?9000:5000);}
function palette(){return [...document.querySelectorAll('.palette input')].map(i=>i.value);}
function brief(){return {name:$('name').value.trim(),description:$('description').value.trim(),style:state.style,view:$('view').value,palette:palette()};}
function generationSettings(){return {seed:$('seed').value===''?null:Number($('seed').value),steps:Number($('quality').value),strength:Number($('edit-strength').value)/100};}
function refreshBounds(){
  if(state.boundsImage===state.image)return;
  const raw=document.createElement('canvas');raw.width=state.image.width;raw.height=state.image.height;
  const c=raw.getContext('2d',{willReadFrequently:true});c.drawImage(state.image,0,0);
  state.bounds=alphaBounds(c.getImageData(0,0,raw.width,raw.height).data,raw.width,raw.height);state.boundsImage=state.image;
}
function layout(size,frame=$('framing').value){refreshBounds();return placement(state.image.width,state.image.height,state.bounds,size,frame,state.flip);}
function rawImageData(){const raw=document.createElement('canvas');raw.width=state.image.width;raw.height=state.image.height;raw.getContext('2d').drawImage(state.image,0,0);return raw.toDataURL('image/png');}
function validBrief(){if(!$('name').reportValidity()||!$('description').reportValidity())return false;if($('description').value.trim().length<12){toast('Karakterini en az 12 karakterle betimle.',true);return false;}return true;}
function paint(target,size,frame=$('framing').value){
  target.width=size;target.height=size;
  const c=target.getContext('2d');c.clearRect(0,0,size,size);
  if(!state.image)return;
  c.imageSmoothingEnabled=state.imageStyle!=='pixel';
  const p=layout(size,frame),s=p.source;
  c.save();if(state.flip){c.translate(size,0);c.scale(-1,1);}c.drawImage(state.image,s.x,s.y,s.width,s.height,p.x,p.y,p.width,p.height);c.restore();
}
function render(){
  paint(canvas,1024);
  $('sprite-container').classList.toggle('smooth',state.imageStyle!=='pixel');
  $('source-badge').textContent=sourceLabels[state.source];
  $('dimension-chip').textContent=`${state.sourceWidth} × ${state.sourceHeight} kaynak`;
  $('preview-style').textContent=styles[state.imageStyle];
  $('filter-value').textContent=state.imageStyle==='pixel'?'Point · Pixel Art':'Bilinear';
  const info=[];if(state.generation?.seed!=null)info.push(`Tasarım kodu: ${state.generation.seed}`);if(state.generation?.steps)info.push(`${state.generation.steps} adım`);if(state.promptTruncated)info.push('Uzun betimleme modelin metin sınırına göre kısaltıldı.');
  $('generation-info').textContent=info.join(' · ');$('generation-info').hidden=!info.length;$('reuse-seed').disabled=state.busy||state.generation?.seed==null;
  $('flip-button').setAttribute('aria-pressed',String(state.flip));
  $('zoom-reset').textContent=`${Math.round(state.zoom*100)}%`;
  $('sprite-container').style.setProperty('--zoom',state.zoom);
  document.querySelectorAll('[data-style]').forEach(b=>{const selected=b.dataset.style===state.style;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
  document.querySelectorAll('[data-sample]').forEach(b=>{const selected=b.dataset.sample===state.sampleId;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));b.querySelector('.sample-check').hidden=!selected;});
  $('prompt-count').textContent=`${$('description').value.length} / 2400`;
  $('reference-name').textContent=state.reference?'Referans PNG eklendi':'Çizimini veya PNG karakterini ekle';
  $('reference-icon').textContent=state.reference?'✓':'⊕';$('clear-reference').hidden=!state.reference;
  $('kit-panel').hidden=state.source!=='ai'||!state.assetKit;
  animator?.refresh();
  document.querySelectorAll('[data-concept]').forEach(b=>{const selected=state.source==='concept'&&b.dataset.concept===state.conceptId;b.setAttribute('aria-pressed',String(selected));});
  const actor=state.source==='concept'?CAST.find(item=>item.id===state.conceptId):null;$('world-character-info').textContent=actor?actor.motivation+' '+actor.ability:'Atölyede açık olan karakterle hareketi deneyebilirsin.';
  if(!$('animation-play').disabled)demo?.refresh();
}
function setStyle(style){state.style=style;render();}
async function loadImage(data){const img=new Image();img.src=data;await img.decode();return img;}
async function useConcept(id='luna'){
  if(state.busy)return;
  const actor=CAST.find(item=>item.id===id)||CAST[0];
  const image=await loadImage(actor.image);if(state.busy)return;
  state.image=image;state.source='concept';state.sourceWidth=image.width;state.sourceHeight=image.height;state.style=state.imageStyle='painted';state.sampleId=null;state.flip=false;state.zoom=1;state.reference=null;state.id=null;state.createdAt=null;state.model='ChatGPT · hazır konsept';state.generation=null;state.promptTruncated=false;
  state.conceptId=actor.id;
  $('name').value=actor.name+' — '+actor.title;$('description').value=actor.description;$('view').value='front';$('revision').value='';$('seed').value='';$('framing').value='original';document.querySelectorAll('.palette input').forEach((el,i)=>el.value=actor.palette[i]);animator.restore({clip:'walk',count:16,fps:16,size:512,amount:.65,stride:.9,rig:actor.rig,power:{type:actor.id,color:POWER_COLORS[actor.id],enabled:true}});$('world-character-info').textContent=actor.motivation+' '+actor.ability;render();
}
function useSample(sample){
  if(state.busy)return;
  animator?.restore();
  state.image=createSprite(sample.id,sample.palette);state.source='demo';state.sourceWidth=64;state.sourceHeight=64;state.sampleId=sample.id;state.flip=false;state.zoom=1;state.reference=null;state.id=null;state.createdAt=null;state.model=null;
  state.generation=null;state.promptTruncated=false;$('seed').value='';$('framing').value='original';
  $('name').value=sample.name;$('description').value=sample.description;$('revision').value='';$('view').value='threequarter';$('reference-input').value='';
  document.querySelectorAll('.palette input').forEach((el,i)=>el.value=sample.palette[i]);state.style='pixel';state.imageStyle='pixel';render();
}
function syncGeminiBilling(resetConsent=false){
  const gemini=state.provider==='gemini',count=$('production-mode').checked?3:1;
  $('gemini-settings').hidden=!gemini;$('gemini-user-key').disabled=!gemini||state.busy;$('gemini-user-key').required=gemini;
  $('gemini-cost-consent').disabled=!gemini||state.busy;$('gemini-cost-consent').required=gemini;
  if(resetConsent)$('gemini-cost-consent').checked=false;
  $('gemini-cost-label').textContent=`Bu işlemde ${count} ücretli görsel isteği gönderileceğini ve bedelin kendi Google projemden karşılanacağını onaylıyorum.`;
  $('production-note').textContent=gemini?'Açık: ön, yan ve arka adayları için 3 ücretli istek. Kapalı: 1 ücretli çizim. Yön ve karakter tutarlılığı sonuçta kontrol edilir.':'Ön, yan ve arka görünüm adayları; ayrı katmanlar ve düzenlenebilir iskelet. Tek görselden daha uzun sürer. Yön ve karakter tutarlılığı sonuçta kontrol edilir.';
  $('production-mode').disabled=state.busy||state.provider==='openai';
  if(gemini){state.configured=geminiUserKey.length>=16&&Boolean(state.geminiProcessingReady);$('connection-text').textContent=state.configured?'Gemini · Kendi anahtarın':'Gemini · Anahtar gerekli';$('connection-button').classList.toggle('ready',state.configured);}
  $('generate-label').textContent=state.busy?'Karakter hazırlanıyor…':gemini?(state.configured?`${count} ücretli görsel üret`:'Gemini bağlantısını hazırla'):state.configured?'Karakter oluştur':state.provider==='local'?'Ücretsiz motoru kur':'AI bağlantısını kur';
}
async function connection(showResult=false){
  const local=state.provider==='local',gemini=state.provider==='gemini';
  $('local-generation').hidden=!local;for(const input of $('local-generation').querySelectorAll('input,select'))input.disabled=!local||state.busy;
  $('local-setup').hidden=!local;$('openai-setup').hidden=local||gemini;$('gemini-setup').hidden=!gemini;
  $('provider-note').textContent=local?'Yerel model bilgisayarında çalışır; API ücreti yoktur. Üretilen çizimi ve arka plan kenarlarını kontrol et.':gemini?'Gemini çizim ücretlidir. Her kullanıcı kendi anahtarını kullanır; ücret kendi Google projesine yansır. Anahtar üretim sırasında sunucu üzerinden Google’a iletilir. Ortak bir Gemini anahtarına geçiş yapılmaz.':'OpenAI API ücretlidir. Bu eski sağlayıcı, sunucudaki OPENAI_API_KEY ayarını kullanır; Gemini kullanıcı anahtarından ayrıdır.';
  $('generation-note').textContent=local?'Yerel model: API anahtarı ve üretim ücreti yok. Bilgisayarında çalışır.':gemini?'Kendi Gemini anahtarın · Ücret Google hesabına yansır · Anahtar kaydedilmez.':'OpenAI API kullanımı ücretlidir.';
  try{
    const res=await fetch('/api/status');if(!res.ok)throw new Error();const data=await res.json(),active=data.providers?.[state.provider]||data;
    state.geminiProcessingReady=Boolean(data.providers?.gemini?.processingReady);state.configured=Boolean(active.configured);connectionKnown=true;
    $('latest-button').hidden=!data.providers?.local?.hasLatest;
    $('art-model-note').hidden=!local;$('art-model-note').textContent=active.artUpgrade?'Temel SD 1.5 kurulu. Hazır konseptler bu motorun çıktısı değildir.':`Çizim motoru: ${active.model}.`;
    $('gemini-model-note').textContent=gemini?`Model: ${active.model}. ${state.geminiProcessingReady?'Görsel işleme hazır. Anahtarın geçerliliği yalnızca üretimde doğrulanır.':'Görsel işleme için npm run setup:images gerekli. Henüz ücretli istek gönderilmez.'}`:'';
    $('connection-text').textContent=state.configured?(local?'Yerel AI · Ücretsiz':'OpenAI API · Ücretli'):(local?'Yerel model kurulumu gerekli':'OpenAI API bağlı değil');$('connection-button').classList.toggle('ready',state.configured);
    syncGeminiBilling();
    $('connection-result').textContent=showResult?(gemini?(state.geminiProcessingReady?'Gemini bağlantısı hazırlandı. Atölyede kendi anahtarını gir; ücretli istek sayısını onayla.':'Görsel işleme bileşeni gerekli: npm run setup:images.'):state.configured?`Bağlantı hazır. Model: ${active.model}`:'Sağlayıcı kurulumu veya anahtarı henüz hazır değil.') : '';
    if(showResult)toast(gemini?'Gemini ayarları güncellendi. Üretim isteği gönderilmedi.':state.configured?'AI bağlantısı hazır.':'Sağlayıcı ayarlarını tamamla.');
  }catch{state.configured=false;connectionKnown=false;$('connection-text').textContent='Sunucuya ulaşılamıyor';$('generate-label').textContent='Bağlantıyı kontrol et';if(showResult)$('connection-result').textContent='Sunucuya ulaşılamıyor. npm start ile başlatıp tekrar dene.';}
}
bindGeminiCredentials({input:$('gemini-user-key'),remember:$('gemini-remember-key'),forget:$('gemini-forget-key'),status:$('gemini-key-storage-status'),onChange:value=>{geminiUserKey=value;syncGeminiBilling(true);}});
$('production-mode').addEventListener('change',()=>syncGeminiBilling(true));
window.addEventListener('pagehide',()=>{geminiUserKey='';$('gemini-user-key').value='';$('gemini-cost-consent').checked=false;});

function busy(value){state.busy=value;if(value)animator?.pause();$('generation-overlay').hidden=!value;document.querySelectorAll('main button,main input,main textarea,main select').forEach(el=>el.disabled=value);$('generate-label').textContent=value?'Karakter hazırlanıyor…':state.configured?'Karakter oluştur':'AI bağlantısını kur';if(!value){$('reuse-seed').disabled=state.generation?.seed==null;for(const input of $('local-generation').querySelectorAll('input,select'))input.disabled=state.provider!=='local';}syncGeminiBilling();}
async function generate(edit=false){
  if(state.busy)return;
  if(!connectionKnown)await connection();
  if(!state.configured){$('connection-dialog').showModal();return;}
  if(!validBrief()||!$('brief-form').reportValidity())return;
  if(edit&&!$('revision').value.trim()){toast('Nasıl bir değişiklik istediğini yaz.',true);$('revision').focus();return;}
  const data={...brief(),provider:state.provider,production:['local','gemini'].includes(state.provider)&&$('production-mode').checked,billingConsent:state.provider==='gemini'&&$('gemini-cost-consent').checked,approvedImageRequests:$('production-mode').checked?3:1,generation:generationSettings(),revision:edit?$('revision').value.trim():''};
  if(edit){const ref=document.createElement('canvas');paint(ref,1024,'original');data.reference=ref.toDataURL('image/png');}
  else if(state.reference)data.reference=state.reference;
  const started=Date.now();busy(true);
  $('generation-time').textContent='Bu işlem birkaç dakika sürebilir.';
  let polling=false;
  const timer=setInterval(async()=>{
    const elapsed=Math.floor((Date.now()-started)/1000);
    if(state.provider!=='local'){$('generation-time').textContent=`${elapsed} sn · Görsel hazırlanıyor…`;return;}
    if(polling)return;polling=true;
    try{const info=await(await fetch('/api/status')).json();const p=info.providers?.local?.progress;$('generation-time').textContent=p?`${elapsed} sn · ${p.stage}${p.step!=null?` · ${p.step}/${p.total}`:''}`:`${elapsed} sn · Yerel motor hazırlanıyor…`;}catch{}finally{polling=false;}
  },2000);
  try{
    const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json',...(state.provider==='gemini'?{'X-Gemini-Api-Key':geminiUserKey}:{})},body:JSON.stringify(data)});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Karakter üretilemedi.');
    const image=await loadImage(result.image);state.image=image;state.imageStyle=data.style;state.source='ai';state.sourceWidth=image.width;state.sourceHeight=image.height;state.sampleId=null;state.flip=false;state.zoom=1;state.id=null;state.createdAt=result.createdAt;state.model=result.model;
    state.generation=result.generation||null;state.promptTruncated=Boolean(result.promptTruncated);$('revision').value='';await attachAssetKit(result.assetKit);animator.restore(generatedAnimation());render();
    try{await saveCharacter(false);toast('Karakterin hazır ve koleksiyonuna kaydedildi.');}catch{toast('Karakterin hazır. Tarayıcıya kaydedilemedi; PNG olarak indirerek yedekle.',true);}
  }catch(error){toast(error.message||'Üretim tamamlanamadı. İnternet bağlantını kontrol et.',true);}
  finally{clearInterval(timer);$('gemini-cost-consent').checked=false;busy(false);animator.refresh();}
}

function generatedAnimation(characterName=$('name').value){
  const name=characterName.toLowerCase(),type=name.includes('sera')?'sera':name.includes('aras')?'aras':name.includes('veyra')?'veyra':'luna';
  return {clip:'walk',count:16,fps:16,size:512,amount:.55,stride:.9,rig:state.cutout?.rig||{head:.22,hip:.51,arms:.24},power:{type,color:POWER_COLORS[type],enabled:true}};
}
async function attachAssetKit(kit,direction='front'){
  state.assetKit=kit||null;state.cutout=null;state.kitDirection=direction||'front';
  if(!kit){$('kit-panel').hidden=true;return;}
  const selected=kit.views.find(v=>v.id===state.kitDirection)||kit.views[0];state.kitDirection=selected.id;
  const layers=await Promise.all(selected.cutout.layers.map(async l=>({...l,image:await loadImage(l.image)})));
  state.cutout={...selected.cutout,layers};state.image=await loadImage(selected.image);state.sourceWidth=state.image.width;state.sourceHeight=state.image.height;
  $('kit-direction').value=selected.id;
  const labels={'frame-edge-contact':'Karakter çerçeveye değiyor; kesilme veya arka plan kontrolü gerekli.','small-foreground':'Karakter çok küçük.','missing-visible-parts':'Bazı uzuv katmanları ayrılamadı.','wide-silhouette-check-anatomy':'Geniş siluet; anatomi kontrolü gerekli.'};
  const warnings=selected.cutout.review.warnings.map(w=>labels[w]||w);
  $('kit-status').textContent=`${kit.views.length} görünüm adayı · ${layers.length} görünür katman · Görsel inceleme bekliyor. ${warnings.join(' ')}`;
}
$('kit-direction').addEventListener('change',async()=>{if(state.busy)return;const previous=animator.settings();animator.pause();await attachAssetKit(state.assetKit,$('kit-direction').value);animator.restore({...previous,rig:state.cutout.rig});render();});
$('kit-export').addEventListener('click',async()=>{
  if(state.busy||!state.assetKit||!validBrief()||!$('ppu').reportValidity())return;
  $('kit-export').disabled=true;
  try{const response=await fetch('/api/export-character-set',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...brief(),assetKit:state.assetKit,ppu:Number($('ppu').value)})});if(!response.ok)throw new Error((await response.json()).error);download(await response.blob(),filename()+'-character-set-unity.zip');toast('Katmanlar, üç yön adayı ve Unity iskelet oluşturucu indirildi. Görsel inceleme gerekli.');}
  catch(e){toast(e.message||'Karakter seti indirilemedi.',true);}finally{$('kit-export').disabled=false;}
});

function openDb(){return new Promise((resolve,reject)=>{const request=indexedDB.open('characterforge',1);request.onupgradeneeded=()=>request.result.createObjectStore('characters',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function dbOperation(mode,operation){
  if(!db)throw new Error('Karakter koleksiyonu kullanılamıyor. PNG indirerek yedekle.');
  return new Promise((resolve,reject)=>{const tx=db.transaction('characters',mode);const request=operation(tx.objectStore('characters'));let result;request.onsuccess=()=>result=request.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Kayıt tamamlanamadı.'));});
}
async function allCharacters(){const rows=await dbOperation('readonly',s=>s.getAll());return rows.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
async function updateCount(){try{$('library-count').textContent=(await allCharacters()).length;}catch{$('library-count').textContent='—';}}
async function saveCharacter(notify=true){
  if(!validBrief())return;
  const thumb=document.createElement('canvas');paint(thumb,256);
  // Preserve source pixels; framing and mirror remain reversible after loading.
  const record={...brief(),style:state.imageStyle,id:state.id||crypto.randomUUID(),image:rawImageData(),thumbnail:thumb.toDataURL('image/png'),source:state.source,sourceWidth:state.sourceWidth,sourceHeight:state.sourceHeight,createdAt:state.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),model:state.model,generation:state.generation,promptTruncated:state.promptTruncated,framing:$('framing').value,flip:state.flip,ppu:Number($('ppu').value)||64,size:Number($('export-size').value),pivot:$('pivot').value,animation:animator.settings()};
  record.assetKit=state.source==='ai'?state.assetKit:null;record.kitDirection=state.kitDirection;
  record.conceptId=state.source==='concept'?state.conceptId||null:null;
  await dbOperation('readwrite',s=>s.put(record));state.id=record.id;state.createdAt=record.createdAt;await updateCount();if(notify)toast('Karakter bu tarayıcıdaki koleksiyonuna kaydedildi.');
}
async function loadCharacter(record){
  if(state.busy){toast('Üretim tamamlandıktan sonra karakter açabilirsin.');return;}
  try{const img=await loadImage(record.image);state.image=img;state.source=record.source;state.sourceWidth=record.sourceWidth;state.sourceHeight=record.sourceHeight;state.style=record.style;state.imageStyle=record.style;state.id=record.id;state.createdAt=record.createdAt;state.model=record.model;state.sampleId=null;state.flip=false;state.zoom=1;state.reference=null;
    await attachAssetKit(record.assetKit,record.kitDirection);
    state.flip=Boolean(record.flip);state.generation=record.generation||null;state.promptTruncated=Boolean(record.promptTruncated);state.conceptId=record.conceptId||null;$('framing').value=record.framing||'original';restoreGenerationControls();animator.restore({...record.animation,power:record.animation?.power||(POWER_COLORS[record.conceptId]?{type:record.conceptId,color:POWER_COLORS[record.conceptId],enabled:true}:undefined)});
    $('name').value=record.name;$('description').value=record.description;$('view').value=record.view;$('revision').value='';$('ppu').value=record.ppu;$('export-size').value=record.size;$('pivot').value=record.pivot;
    document.querySelectorAll('.palette input').forEach((el,i)=>el.value=record.palette[i]);render();$('library-dialog').close();toast('Karakter atölyeye açıldı.');
  }catch{toast('Karakter kaydı açılamadı.',true);}
}
async function renderLibrary(){
  const grid=$('library-grid');grid.replaceChildren();
  try{const rows=await allCharacters();if(!rows.length){const empty=document.createElement('p');empty.className='empty-library';empty.textContent='İlk kahramanın burada seni bekliyor. Atölyedeki kalp düğmesiyle bir karakter kaydet.';grid.append(empty);return;}
    rows.forEach(record=>{const card=document.createElement('div');card.className='library-card';const open=document.createElement('button');open.className='library-open';open.setAttribute('aria-label',record.name+' karakterini aç');const img=document.createElement('img');img.src=record.thumbnail;img.alt=record.name;if(record.style==='pixel')img.style.imageRendering='pixelated';const name=document.createElement('strong');name.textContent=record.name;const meta=document.createElement('small');meta.textContent=`${styles[record.style]} · ${new Date(record.updatedAt).toLocaleDateString('tr-TR')}`;open.append(img,name,meta);open.addEventListener('click',()=>loadCharacter(record));const del=document.createElement('button');del.className='delete-card';del.textContent='×';del.setAttribute('aria-label',`${record.name} kaydını sil`);del.addEventListener('click',()=>{pendingDelete=record.id;$('confirm-dialog').showModal();});card.append(open,del);grid.append(card);});
  }catch{const p=document.createElement('p');p.className='empty-library';p.textContent='Bu tarayıcıda karakter koleksiyonu açılamadı. PNG indirerek çalışmanı yedekleyebilirsin.';grid.append(p);}
}
async function importPng(file,asReference=false){
  if(state.busy||!file)return;
  try{
    if(file.size>8*1024*1024)throw new Error('PNG dosyası en fazla 8 MB olabilir.');
    const bytes=new Uint8Array(await file.arrayBuffer());if(![137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))throw new Error('Lütfen geçerli bir PNG dosyası seç.');
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(new Blob([bytes],{type:'image/png'}));});
    const image=await loadImage(data);if(image.width>4096||image.height>4096)throw new Error('PNG boyutları en fazla 4096 × 4096 olabilir.');
    if(asReference){state.reference=data;render();toast('Referans eklendi. Yeni üretimde görsel referans olarak kullanılacak.');return;}
    state.image=image;state.imageStyle=state.style;state.source='import';state.sourceWidth=image.width;state.sourceHeight=image.height;state.sampleId=null;state.flip=false;state.zoom=1;state.id=null;state.createdAt=null;state.model=null;state.reference=null;state.generation=null;state.promptTruncated=false;
    $('name').value=file.name.replace(/\.png$/i,'').slice(0,80)||'Yeni karakter';$('description').value='İçe aktarılan karakter. Tasarımını ve yapılmasını istediğin değişiklikleri buraya yaz.';$('revision').value='';animator.restore();render();toast('PNG içe aktarıldı. Kaynağın arka planı ve alfa kanalı korundu.');
  }catch(error){toast(error.message||'PNG açılamadı.',true);}
}
function exportCanvas(){const size=Number($('export-size').value),out=document.createElement('canvas');paint(out,size);return out;}
function restoreGenerationControls(){
  $('seed').value='';
  const g=state.generation;
  if(g?.steps){if(![...$('quality').options].some(o=>o.value===String(g.steps)))$('quality').add(new Option(`Kaydedilmiş · ${g.steps} adım`,String(g.steps)));$('quality').value=String(g.steps);}
  $('edit-strength').value=Math.max(15,Math.min(65,Math.round((g?.strength??0.35)*20)*5));$('strength-value').textContent=`%${$('edit-strength').value}`;
}
function download(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function filename(){return $('name').value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'character';}
async function exportUnity(){
  if(state.busy||!validBrief())return;
  if(!$('ppu').reportValidity())return;
  $('export-button').disabled=true;
  try{const size=Number($('export-size').value),p=layout(size);const response=await fetch('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...brief(),style:state.imageStyle,image:exportCanvas().toDataURL('image/png'),source:state.source,size,ppu:Number($('ppu').value),pivot:$('pivot').value,pivotX:p.pivotX,pivotY:p.pivotY,framing:$('framing').value,generation:state.generation})});
    if(!response.ok){const result=await response.json();throw new Error(result.error||'Paket hazırlanamadı.');}
    download(await response.blob(),`${filename()}-unity.zip`);toast('Unity paketin hazır. ZIP içindeki Assets klasörünü projenin içine kopyala.');
  }catch(error){toast(error.message||'Unity paketi indirilemedi.',true);}finally{$('export-button').disabled=false;}
}
for(const sample of SAMPLES){const b=document.createElement('button');b.className='sample-card';b.dataset.sample=sample.id;const sprite=createSprite(sample.id,sample.palette);sprite.setAttribute('aria-hidden','true');const strong=document.createElement('strong');strong.textContent=sample.short;const small=document.createElement('small');small.textContent=sample.role;const check=document.createElement('span');check.className='sample-check';check.textContent='✓';check.hidden=true;b.append(sprite,strong,small,check);b.addEventListener('click',()=>{useSample(sample);toast(`${sample.short} örnek karakteri açıldı. AI üretimi yapılmadı.`);});$('sample-grid').append(b);}
document.querySelectorAll('[data-prompt]').forEach(b=>b.addEventListener('click',()=>{const sample=SAMPLES.find(s=>s.id===b.dataset.prompt);$('description').value=sample.description;render();$('description').focus();}));
document.querySelectorAll('[data-style]').forEach(b=>b.addEventListener('click',()=>{setStyle(b.dataset.style);toast('Tarz, sonraki AI üretimi için seçildi. Mevcut görsel yeniden üretilmedi.');}));
document.querySelectorAll('.palette input').forEach(el=>el.addEventListener('input',()=>{if(state.source==='demo'&&state.sampleId){state.image=createSprite(state.sampleId,palette());render();}}));
$('description').addEventListener('input',()=>{$('prompt-count').textContent=`${$('description').value.length} / 2400`;});
$('brief-form').addEventListener('submit',e=>{e.preventDefault();generate();});$('revise-button').addEventListener('click',()=>generate(true));
$('connection-button').addEventListener('click',()=>{$('connection-dialog').showModal();});$('refresh-connection').addEventListener('click',()=>connection(true));
$('provider').addEventListener('change',()=>{state.provider=$('provider').value;syncGeminiBilling(true);connectionKnown=false;connection(true);});
$('framing').addEventListener('change',render);
$('edit-strength').addEventListener('input',()=>{$('strength-value').textContent=`%${$('edit-strength').value}`;});
$('reuse-seed').addEventListener('click',()=>{if(state.generation?.seed!=null){$('seed').value=state.generation.seed;toast('Son tasarım kodu yeni üretim için seçildi.');}});
$('guide-nav').addEventListener('click',()=>$('guide-dialog').showModal());$('library-nav').addEventListener('click',async()=>{await renderLibrary();$('library-dialog').showModal();});$('studio-nav').addEventListener('click',()=>document.querySelector('.workspace').scrollIntoView({behavior:'smooth',block:'start'}));
document.querySelectorAll('.close-dialog').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
$('save-button').addEventListener('click',()=>saveCharacter().catch(e=>toast(e.message||'Karakter kaydedilemedi.',true)));
$('latest-button').addEventListener('click',async()=>{
  if(state.busy)return;
  try{
    const response=await fetch('/api/local/latest');const result=await response.json();if(!response.ok)throw new Error(result.error);
    const image=await loadImage(result.image);state.image=image;state.imageStyle=result.brief.style;state.style=result.brief.style;state.source='ai';state.sourceWidth=image.width;state.sourceHeight=image.height;state.id=null;state.createdAt=result.createdAt;state.model=result.model;state.sampleId=null;state.flip=false;state.zoom=1;state.reference=null;
    state.generation=result.generation||(result.seed!=null?{seed:result.seed,steps:null,strength:0.35}:null);state.promptTruncated=Boolean(result.promptTruncated);$('framing').value='original';restoreGenerationControls();await attachAssetKit(result.assetKit);animator.restore(generatedAnimation(result.brief.name));
    $('name').value=result.brief.name;$('description').value=result.brief.description;$('view').value=result.brief.view;$('revision').value='';document.querySelectorAll('.palette input').forEach((el,i)=>el.value=result.brief.palette[i]);render();toast('Son yerel üretim atölyeye açıldı. Kaydet veya Unity paketi olarak indir.');
  }catch(error){toast(error.message||'Son üretim açılamadı.',true);}
});
$('new-button').addEventListener('click',async()=>{if(state.busy)return;await useConcept();$('name').value='Yeni karakter';$('description').value='';render();$('description').focus();toast('Yeni tasarım açıldı. Önizlemede hazır konsept gösteriliyor.');});
$('reference-input').addEventListener('change',e=>importPng(e.target.files[0],true));$('clear-reference').addEventListener('click',()=>{state.reference=null;$('reference-input').value='';render();});
$('import-button').addEventListener('click',()=>{if(!state.busy){$('import-input').value='';$('import-input').click();}});$('import-input').addEventListener('change',e=>importPng(e.target.files[0]));
$('zoom-out').addEventListener('click',()=>{state.zoom=Math.max(.5,state.zoom-.25);render();});$('zoom-in').addEventListener('click',()=>{state.zoom=Math.min(2,state.zoom+.25);render();});$('zoom-reset').addEventListener('click',()=>{state.zoom=1;render();});$('flip-button').addEventListener('click',()=>{state.flip=!state.flip;render();});
function scene(enabled){$('canvas-stage').classList.toggle('scene',enabled);$('canvas-stage').classList.toggle('checker',!enabled);$('scene-button').classList.toggle('selected',enabled);$('transparent-button').classList.toggle('selected',!enabled);$('scene-button').setAttribute('aria-pressed',String(enabled));$('transparent-button').setAttribute('aria-pressed',String(!enabled));document.querySelector('.preview-meta span:last-child').textContent=enabled?'SAHNE ÖNİZLEMESİ':'ŞEFFAF ZEMİN';}
$('scene-button').addEventListener('click',()=>scene(true));$('transparent-button').addEventListener('click',()=>scene(false));
$('export-button').addEventListener('click',exportUnity);$('png-button').addEventListener('click',()=>{if(state.busy)return;exportCanvas().toBlob(blob=>{if(blob)download(blob,`${filename()}.png`);else toast('PNG hazırlanamadı.',true);},'image/png');});
$('cancel-delete').addEventListener('click',()=>$('confirm-dialog').close());$('confirm-delete').addEventListener('click',async()=>{if(!pendingDelete)return;try{await dbOperation('readwrite',s=>s.delete(pendingDelete));if(state.id===pendingDelete)state.id=null;pendingDelete=null;$('confirm-dialog').close();await updateCount();await renderLibrary();toast('Karakter kaydı silindi.');}catch{toast('Kayıt silinemedi.',true);}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!document.querySelector('dialog[open]')){e.preventDefault();generate();}});
window.addEventListener('beforeunload',e=>{if(state.busy){e.preventDefault();e.returnValue='';}});
animator=createAnimationEditor({source:()=>{if(state.image)refreshBounds();return {image:state.image,bounds:state.bounds||{x:0,y:0,width:state.sourceWidth,height:state.sourceHeight},flip:state.flip,pixel:state.imageStyle==='pixel',style:state.imageStyle,source:state.source,cutout:state.source==='ai'?state.cutout:null};},toast,download,filename,brief,validBrief,isBusy:()=>state.busy,geminiKey:()=>geminiUserKey,referenceImage:()=>state.image?rawImageData():null});
createModel3d({root:document,image:()=>state.image?rawImageData():null,toast,download,filename});
const gallery=document.createElement('div');gallery.className='concept-gallery';
for(const actor of CAST){
  for(const host of [gallery,$('world-cast')]){const button=document.createElement('button');button.className='concept-card';button.dataset.concept=actor.id;button.setAttribute('aria-label',actor.name+' karakterini aç');const img=document.createElement('img');img.src=actor.image;img.alt=actor.name;const name=document.createElement('strong');name.textContent=actor.name;const role=document.createElement('small');role.textContent=actor.title;button.append(img,name,role);button.addEventListener('click',()=>useConcept(actor.id).catch(()=>toast('Konsept açılamadı.',true)));host.append(button);}
}
$('sample-grid').before(gallery);$('world-hook').textContent=WORLD.hook;$('world-loop').textContent=WORLD.loop;$('world-quest').textContent=WORLD.quest;$('world-twist').textContent=WORLD.twist;
demo=createTestScene({canvas:$('demo-canvas'),settings:()=>animator.settings(),drawActor:(target,clip,index)=>animator.drawFrame(target,clip,index),onStart:()=>animator.pause(),toast});
$('world-nav').addEventListener('click',()=>{if(state.busy)return;if($('animation-play').disabled){toast('Bu aday animasyona uygun değil. Yeni bir aday üret veya düzeltilmiş kareleri içe aktar.',true);return;}$('world-dialog').showModal();demo.open();});$('world-dialog').addEventListener('close',()=>demo.pause());
await useConcept();connection();
try{db=await openDb();await updateCount();}catch{toast('Bu tarayıcıda yerel kayıt kapalı. Karakterlerini PNG olarak indirebilirsin.',true);}
