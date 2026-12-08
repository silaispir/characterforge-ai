import {bindGeminiCredentials} from './credential-store.js';
import {postJson} from './api-client.js';
import {preferredAnimation,clipQuality} from './production.js';
import {readProject,writeProject,withProjectLock,projectChannel,announceProject} from './project-store.js';
import {clipFps,timelineFrame,reorderFrames,updateCharacterMetadata,characterProject,previewSource,unresolvedAttempts} from './character-editor-core.js';
import {exportBrowserProject} from './project-export.js';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),projectId=params.get('project'),characterId=params.get('character');
let project,character,result,selected=null,draft=[],images=[],playing=true,frame=0,started=performance.now(),busy=false,dirty=false,loadToken=0,key='',raf;
const status=text=>$('editor-status').textContent=text;
function error(text){$('editor-error').textContent=text||'';$('editor-error').hidden=!text;}
function node(tag,text){const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;}
function blobData(blob){return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob);});}
async function loadImage(data){const img=new Image();img.src=data;await img.decode();return img;}
function download(data,name){const url=URL.createObjectURL(data),a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();status(name+' indiriliyor.');setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function downloadPng(data,name){const encoded=data.split(',')[1],bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));download(new Blob([bytes],{type:'image/png'}),name);}
function clip(){return result?.clips.find(c=>c.id===selected);}
function animation(){return character?.animations.find(a=>a.id===selected);}
function controls(){
  for(const el of document.querySelectorAll('input,textarea,select,button'))el.disabled=busy;
  const hasClip=Boolean(clip());$('play-pause').disabled=busy||!hasClip;$('play-pause').textContent=hasClip?(playing?'Duraklat':'Oynat'):'Statik görsel';for(const id of ['step-back','step-forward','frame-scrub','frame-x','frame-y','move-frame-left','move-frame-right','apply-frames','reset-frames','download-sheet','download-frame','onion-skin'])$(id).disabled=busy||!hasClip;
  for(const id of ['clip-loop','clip-prompt','save-animation'])$(id).disabled=busy||!animation();
  $('clip-fps').disabled=busy||!hasClip;$('download-character').disabled=busy||!result?.image;
  $('generate-clip').disabled=busy||!animation()||!previewSource(project,character).image;$('import-sheet').disabled=busy||!animation()||!result?.image;
  $('download-unity').disabled=busy||!result?.image||character.animations.some(a=>!result.clips.some(c=>c.id===a.id));
  $('restore-version').disabled=busy||!$('character-history').value;
}
async function refresh(){
  const current=await readProject(projectId);if(!current)throw Error('Bu tarayıcıda proje bulunamadı. Önce proje atölyesinden karakteri aç.');
  project=current;character=project.plan.characters.find(c=>c.id===characterId);result=project.results.find(r=>r.id===characterId);if(!character||!result)throw Error('Karakter bulunamadı.');
  document.title=character.name+' · CharacterForge';$('editor-name').textContent=character.name;$('editor-role').textContent=character.role;$('editor-project-title').textContent=project.plan.title;
  $('character-name').value=character.name;$('character-role').value=character.role;$('character-description').value=character.description;
  $('character-nav').replaceChildren();
  for(const c of project.plan.characters){const link=node('a'),source=previewSource(project,c);link.href='/character.html?project='+encodeURIComponent(projectId)+'&character='+encodeURIComponent(c.id);if(c.id===characterId)link.setAttribute('aria-current','page');if(source.image){const img=node('img');img.src=source.image;img.alt='';link.append(img);}const info=node('span',c.name);info.append(node('small',source.generated?'Karakter hazır':'Üretim bekliyor'));link.append(info);$('character-nav').append(link);}
  $('clip-select').replaceChildren();const identity=node('option','Kimlik çizimi / referans');identity.value='source';$('clip-select').append(identity);
  for(const a of character.animations){const option=node('option',a.name+(result.clips.some(c=>c.id===a.id)?' · hazır':' · üretilmedi'));option.value=a.id;$('clip-select').append(option);}
  if(selected===null)selected=preferredAnimation(result);else if(selected!=='source'&&!animation())selected='source';$('clip-select').value=selected;
  $('character-history').replaceChildren();const empty=node('option','Sürüm seç');empty.value='';$('character-history').append(empty);for(const [i,version] of (result.history||[]).entries()){const option=node('option',new Date(version.at).toLocaleString('tr-TR')+' · '+version.reason);option.value=String(i);$('character-history').append(option);}
  const uncertain=unresolvedAttempts(project).some(a=>a.id.startsWith(characterId+':'));$('editor-retry-wrap').hidden=!uncertain;
  dirty=false;await loadSelection();controls();
}
async function loadSelection(){
  const token=++loadToken,source=previewSource(project,character),current=clip(),a=animation();
  draft=(current?.frames||[source.image].filter(Boolean)).map(data=>({data,x:0,y:0}));images=await Promise.all(draft.map(d=>loadImage(d.data)));if(token!==loadToken)return;
  frame=0;started=performance.now();$('frame-scrub').max=String(Math.max(0,draft.length-1));$('clip-fps').value=current?clipFps(current):8;
  $('clip-loop').checked=a?.loop??true;$('clip-prompt').value=a?.prompt||'';$('frame-x').value=$('frame-y').value='0';
  $('source-badge').textContent=current?'Animasyon · '+(current.source==='import'?'İçe aktarıldı':'AI kareleri'):source.label;
  $('stage-label').textContent=a&&!current?a.name+' · Henüz üretilmedi':current?a.name:source.label;$('stage-empty').hidden=images.length>0;
  $('ability-list').replaceChildren();for(const ability of character.abilities.filter(a=>a.animationId===selected))$('ability-list').append(node('p',ability.name+' — '+ability.description));
  renderStrip();controls();status(current?'Klip hazır. Kareleri ve hızı düzenleyebilirsin.':source.generated?'Karakter çizimi hazır. Seçtiğin hareketler ayrı üretilir.':source.image?'Referans gösteriliyor. Bu henüz yeni AI çıktısı değil.':'Çizim üret veya PNG yükle.');
}
function renderStrip(){
  $('frame-strip').replaceChildren();if(!clip())return;
  draft.forEach((d,index)=>{const button=node('button'),img=node('img');img.src=d.data;img.alt='';button.setAttribute('aria-label','Kare '+(index+1));button.setAttribute('aria-pressed',String(index===frame));button.append(img,node('small',String(index+1)));button.addEventListener('click',()=>selectFrame(index));$('frame-strip').append(button);});
}
function selectFrame(index){frame=index;playing=false;$('play-pause').textContent='Oynat';$('frame-scrub').value=String(frame);$('frame-x').value=draft[frame]?.x||0;$('frame-y').value=draft[frame]?.y||0;}
function draw(now){
  raf=requestAnimationFrame(draw);
  if(frame>=images.length)frame=0;
  if(images.length&&images[frame]?.width){if(playing&&clip())frame=timelineFrame(now-started,Number($('clip-fps').value)||8,images.length,$('clip-loop').checked);const canvas=$('editor-canvas'),ctx=canvas.getContext('2d'),img=images[frame],scale=Math.min(690/img.width,690/img.height),w=img.width*scale,h=img.height*scale;
    ctx.clearRect(0,0,768,768);ctx.imageSmoothingEnabled=project?.request.style!=='pixel';
    const paint=(i,alpha)=>{ctx.globalAlpha=alpha;ctx.drawImage(images[i],(768-w)/2+(draft[i].x*scale),(768-h)/2+(draft[i].y*scale),w,h);};
    if($('onion-skin').checked&&images.length>1)paint((frame+images.length-1)%images.length,.2);paint(frame,1);ctx.globalAlpha=1;
    $('frame-readout').textContent=(frame+1)+' / '+images.length;$('frame-scrub').value=String(frame);for(const [i,b] of [...$('frame-strip').children].entries())b.setAttribute('aria-pressed',String(i===frame));
  }
}
async function mutate(action){
  if(busy)return;busy=true;controls();error('');
  try{await withProjectLock(projectId,async()=>{const latest=await readProject(projectId);if((latest.revision||0)!==(project.revision||0))throw Error('Proje başka pencerede değişti. Sayfayı yenileyip güncel sürümü aç.');const next=await action(structuredClone(latest));await writeProject(next);announceProject(projectId);});dirty=false;await refresh();}
  catch(e){error(e.message);}finally{busy=false;controls();}
}
function archive(r,reason){r.history??=[];if(r.image)r.history.push({at:new Date().toISOString(),reason,image:r.image,clips:structuredClone(r.clips),source:r.source||'ai',model:r.model});}
async function bakeFrames(){return Promise.all(draft.map(async(d,i)=>{const img=images[i],canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;canvas.getContext('2d').drawImage(img,d.x,d.y);return canvas.toDataURL('image/png');}));}
async function sheet(frames){const imgs=await Promise.all(frames.map(loadImage)),canvas=document.createElement('canvas');canvas.width=imgs[0].width*4;canvas.height=imgs[0].height*2;imgs.forEach((img,i)=>canvas.getContext('2d').drawImage(img,i%4*img.width,Math.floor(i/4)*img.height));return canvas.toDataURL('image/png');}
async function importPng(file){if(!file||file.type!=='image/png'||file.size>8*1024*1024)throw Error('En fazla 8 MB PNG seç.');const data=await blobData(file),img=await loadImage(data);if(Math.max(img.width,img.height)>4096||!img.width)throw Error('PNG en fazla 4096 piksel olabilir.');return {data,img};}
for(const tab of ['identity','animation','ai'])$('tab-'+tab).addEventListener('click',()=>{for(const name of ['identity','animation','ai']){$('tab-'+name).setAttribute('aria-selected',String(tab===name));$('panel-'+name).hidden=tab!==name;}});
for(const id of ['character-name','character-role','character-description','clip-prompt','clip-loop','clip-fps'])$(id).addEventListener('input',()=>{dirty=true;});
$('clip-select').addEventListener('change',()=>{if(dirty){$('clip-select').value=selected;error('Önce düzenlemelerini kaydet veya Kaydedilen karelere dön düğmesini kullan.');return;}selected=$('clip-select').value;playing=true;loadSelection().catch(e=>error(e.message));});
$('play-pause').addEventListener('click',()=>{playing=!playing;started=performance.now()-frame/(Number($('clip-fps').value)||8)*1000;$('play-pause').textContent=playing?'Duraklat':'Oynat';});
$('frame-scrub').addEventListener('input',()=>selectFrame(Number($('frame-scrub').value)));
$('step-back').addEventListener('click',()=>selectFrame(Math.max(0,frame-1)));$('step-forward').addEventListener('click',()=>selectFrame(Math.min(images.length-1,frame+1)));
for(const axis of ['x','y'])$('frame-'+axis).addEventListener('input',()=>{const value=Number($('frame-'+axis).value);if(!Number.isFinite(value)||Math.abs(value)>128)return;playing=false;$('play-pause').textContent='Oynat';draft[frame][axis]=value;dirty=true;});
for(const [id,direction] of [['move-frame-left',-1],['move-frame-right',1]])$(id).addEventListener('click',()=>{draft=reorderFrames(draft,frame,direction);images=reorderFrames(images,frame,direction);selectFrame(Math.max(0,Math.min(7,frame+direction)));dirty=true;renderStrip();});
$('reset-frames').addEventListener('click',()=>{dirty=false;error('');refresh().catch(e=>error(e.message));});
const metadata=()=>({name:$('character-name').value,role:$('character-role').value,description:$('character-description').value,animationId:selected,animationPrompt:$('clip-prompt').value,loop:$('clip-loop').checked,fps:Number($('clip-fps').value)});
$('save-metadata').addEventListener('click',()=>mutate(next=>updateCharacterMetadata(next,characterId,metadata())));
$('save-animation').addEventListener('click',()=>mutate(next=>updateCharacterMetadata(next,characterId,metadata())));
$('apply-frames').addEventListener('click',()=>mutate(async next=>{const frames=await bakeFrames(),r=next.results.find(r=>r.id===characterId),c=r.clips.find(c=>c.id===selected);if(!c)throw Error('Önce animasyon üret.');archive(r,'Kare düzenlemesinden önce');c.frames=frames;c.sheet=await sheet(frames);c.fps=clipFps({fps:Number($('clip-fps').value)});c.editedAt=new Date().toISOString();return updateCharacterMetadata(next,characterId,metadata());}));
$('import-character').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;await mutate(async next=>{const {data}=await importPng(file),r=next.results.find(r=>r.id===characterId);archive(r,'PNG içe aktarımından önce');r.image=data;r.clips=[];r.source='import';return next;});e.target.value='';});
$('import-sheet').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;await mutate(async next=>{const {data,img}=await importPng(file);if(img.width%4||img.height%2||img.width/4<64||img.height/2<64)throw Error('4 × 2 eşit hücre, en az 64 piksel kare genişliği gerekli.');const w=img.width/4,h=img.height/2,frames=[];for(let i=0;i<8;i++){const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,i%4*w,Math.floor(i/4)*h,w,h,0,0,w,h);frames.push(c.toDataURL('image/png'));}const r=next.results.find(r=>r.id===characterId),index=r.clips.findIndex(c=>c.id===selected),current={id:selected,sheet:data,frames,columns:4,rows:2,frameWidth:w,frameHeight:h,warnings:[],quality:'requires-visual-review',source:'import',fps:8};if(index>=0)r.clips[index]=current;else r.clips.push(current);return next;});e.target.value='';});
$('character-history').addEventListener('change',controls);
$('restore-version').addEventListener('click',()=>{const index=Number($('character-history').value);mutate(next=>{const r=next.results.find(r=>r.id===characterId),version=structuredClone(r.history[index]);if(!version)throw Error('Sürüm bulunamadı.');archive(r,'Geri yüklemeden önce');Object.assign(r,{image:version.image,clips:version.clips,source:version.source,model:version.model});return next;});});
$('download-character').addEventListener('click',()=>downloadPng(result.image,characterId+'.png').catch(e=>error(e.message)));
$('download-frame').addEventListener('click',async()=>{try{const frames=await bakeFrames();await downloadPng(frames[frame],characterId+'-'+selected+'-'+frame+'.png');}catch(e){error(e.message);}});
$('download-sheet').addEventListener('click',async()=>{try{downloadPng(await sheet(await bakeFrames()),characterId+'-'+selected+'-sheet.png');}catch(e){error(e.message);}});
$('download-unity').addEventListener('click',async()=>{try{download(await exportBrowserProject(characterProject(project,characterId)),characterId+'-unity.zip');}catch(e){error(e.message);}});
async function compactReference(data){if(!data||data.length<3.7*1024*1024)return data;const img=await loadImage(data);let ratio=Math.min(1,1536/Math.max(img.width,img.height));for(let i=0;i<6;i++){const c=document.createElement('canvas');c.width=Math.round(img.width*ratio);c.height=Math.round(img.height*ratio);c.getContext('2d').drawImage(img,0,0,c.width,c.height);const png=c.toDataURL('image/png');if(png.length<3.7*1024*1024)return png;ratio*=.75;}throw Error('Referans çok büyük. Daha küçük PNG seç.');}
async function aiRequest(path,body){if(body.reference)body.reference=await compactReference(body.reference);const encoded=JSON.stringify(body);if(new TextEncoder().encode(encoded).length>4*1024*1024)throw Error('İstek çok büyük; AI isteği gönderilmedi.');return postJson(path,body,{key});}
async function generate(kind){
  if(busy||!project)return;key=$('editor-api-key').value.trim();if(key.length<16){error('Bu penceredeki Gemini API anahtarını gir.');return;}if(!$('editor-ai-consent').checked){error('Bir görsel isteğinin kullanım onayını işaretle.');return;}if(!$('editor-retry-wrap').hidden&&!$('editor-retry-consent').checked){error('Önceki eksik isteği kontrol edip yeniden deneme onayını işaretle.');return;}
  if(dirty){error('Önce değişikliklerini kaydet.');return;}busy=true;controls();error('');$('editor-ai-consent').checked=false;
  try{await withProjectLock(projectId,async()=>{let next=await readProject(projectId);if((next.revision||0)!==(project.revision||0))throw Error('Proje başka pencerede değişti. Sayfayı yenile.');
    const attempt={id:characterId+':'+(kind==='character'?'character':selected),status:'requested',at:new Date().toISOString()};next.attempts??=[];next.attempts.push(attempt);await writeProject(next);announceProject(projectId);status('Google görseli üretiyor. Yanıt alınana kadar bu pencereyi açık tut.');
    try{const r=next.results.find(r=>r.id===characterId),c=next.plan.characters.find(c=>c.id===characterId);
      if(kind==='character'){const source=previewSource(next,c),data=await aiRequest('/api/generate',{name:c.name,description:c.description,style:next.request.style,view:next.request.view,palette:c.palette||['#9369dc','#50d7c1','#e8bc76','#302a4c'],provider:'gemini',production:false,reference:source.image,revision:$('revision-prompt').value.trim(),billingConsent:true,approvedImageRequests:1});archive(r,'AI kimlik düzenlemesinden önce');r.image=data.image;r.model=data.model;r.source='ai';r.clips=[];selected='source';}
      else{const a=c.animations.find(a=>a.id===selected);if(!a)throw Error('Bir klip seç.');if(!r.image){const source=previewSource(next,c);if(!source.image)throw Error('Önce karakter PNG veya referans yükle.');r.image=source.image;r.source='reference';await writeProject(next);}const data=await aiRequest('/api/project-sheet',{plan:next.plan,characterId,animationId:selected,style:next.request.style,view:next.request.view,resolution:next.request.resolution,reference:r.image,billingConsent:true,approvedImageRequests:1});data.qualityCheck=clipQuality(data);const index=r.clips.findIndex(c=>c.id===selected);if(index>=0)r.clips[index]=data;else r.clips.push(data);playing=true;started=performance.now();}
      attempt.status='complete';await writeProject(next);announceProject(projectId);
    }catch(e){attempt.status='failed';attempt.error=e.message;if(e.diagnostics)attempt.diagnostics=e.diagnostics;await writeProject(next);announceProject(projectId);throw e;}
  });await refresh();status('Varlık kaydedildi. Animasyonu ve anatomiyi görsel olarak incele.');}
  catch(e){error(e.message+' Otomatik tekrar yapılmadı.');await refresh().catch(()=>{});}finally{busy=false;controls();}
}
$('generate-character').addEventListener('click',()=>generate('character'));$('generate-clip').addEventListener('click',()=>generate('clip'));
bindGeminiCredentials({input:$('editor-api-key'),remember:$('editor-remember-key'),forget:$('forget-editor-key'),status:$('editor-key-storage-status'),onChange:value=>{key=value;$('editor-ai-consent').checked=false;$('editor-retry-consent').checked=false;}});
projectChannel?.addEventListener('message',event=>{if(event.data.id!==projectId||busy)return;if(dirty){status('Proje başka pencerede güncellendi. Yerel değişikliklerini kaydetmeden önce güncel sürümü kontrol et.');return;}refresh().catch(e=>error(e.message));});
window.addEventListener('pagehide',()=>{key='';$('editor-api-key').value='';cancelAnimationFrame(raf);projectChannel?.close();});
window.addEventListener('beforeunload',e=>{if(busy||dirty){e.preventDefault();e.returnValue='';}});
try{if(!projectId||!characterId)throw Error('Önce proje atölyesinde bir karakterin Düzenle düğmesini aç.');await refresh();raf=requestAnimationFrame(draw);}catch(e){error(e.message);status('Karakter açılamadı.');document.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);}
