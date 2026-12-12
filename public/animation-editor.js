import {DEFAULT_RIG,CLIPS,framePlan,atlasLayout,renderFrame,FRAME_COUNTS} from './animation.js';
import {sheetRect,drawSheetFrame} from './sheet.js';
import {POWER_COLORS,renderPower,powerSpec} from './powers.js';
import {normalizeVfx,ARCHETYPE_LABELS,choreographyFor,renderVfx} from './vfx.js';
import {clipAnchors} from './vfx-frames.js';
import {postJson} from './api-client.js';
import {renderCutoutFrame} from './cutout.js';
const $=id=>document.getElementById(id);
export function createAnimationEditor({source,toast,download,filename,brief,validBrief,isBusy,geminiKey=()=>'',referenceImage=()=>null}){
  let aiCast=null,casting=false,designedVfx=null,designing=false,playing=false,raf=null,start=0,frame=0,lastSource=null,lastFlip=null,sheet=null,revision=0;
  const canvas=$('animation-canvas');
  function settings(){return {clip:$('animation-clip').value,fps:Number($('animation-fps').value),count:Number($('animation-count').value),size:Number($('animation-size').value),amount:Number($('animation-amount').value)/100,stride:Number($('walk-stride').value)/100,aiCast:aiCast?{frames:aiCast.data,power:aiCast.power}:null,power:{type:$('power-profile').value,color:$('power-color').value,enabled:$('power-visible').checked,...($('power-profile').value==='custom'&&designedVfx?{vfx:{...designedVfx,glow:$('power-color').value},brief:$('power-brief').value.trim()}:{})},rig:{head:Number($('rig-head').value)/100,hip:Number($('rig-hip').value)/100,arms:Number($('rig-arms').value)/100},spriteSheet:sheet?{image:sheet.data,name:sheet.name,columns:Number($('sheet-columns').value),rows:Number($('sheet-rows').value),mapping:CLIPS.map(id=>Number($('sheet-'+id).value)-1),pivot:$('sheet-pivot').value}:null};}
  function syncMode(){
    $('sheet-clear').hidden=!sheet;$('animation-count').disabled=Boolean(sheet)||isBusy();
    for(const id of ['animation-amount','walk-stride','rig-head','rig-hip','rig-arms','rig-reset','rig-guides'])$(id).disabled=Boolean(sheet)||isBusy();
    if(sheet)$('animation-count').value=$('sheet-frame-count').value;
    const blocked=!sheet&&source().cutout?.review?.warnings?.some(w=>['frame-edge-contact','missing-visible-parts','wide-silhouette-check-anatomy'].includes(w));
    for(const id of ['animation-play','animation-export','animation-sheet'])$(id).disabled=isBusy()||Boolean(blocked);
  }
  function renderTo(target,v,id,index,guides=false){
    {const spec=powerSpec(v.power);v={...v,castStyle:choreographyFor(spec).pose,castMotion:spec.motion||null};}
    if(id==='cast'&&aiCast&&!sheet){drawAiCast(target,v,index,source().flip);return;}
    const s=source(),phase=index/((id==='jump'||id==='cast')?v.count-1:v.count);let anchors;
    if(!sheet&&s.cutout?.review?.warnings?.some(w=>['frame-edge-contact','missing-visible-parts','wide-silhouette-check-anatomy'].includes(w))){target.getContext('2d').clearRect(0,0,target.width,target.height);throw new Error('Bu adayda kesilme veya ayrışmayan uzuv riski var. Animasyon yerine yeni bir aday üret veya düzeltilmiş kareleri içe aktar.');}
    if(sheet){const row=v.spriteSheet.mapping[CLIPS.indexOf(id)];drawSheetFrame(target,sheet.image,v.spriteSheet.columns,v.spriteSheet.rows,row,index,s.flip,v.count);}
    else if(s.cutout){anchors=renderCutoutFrame(target,s.cutout,v,id,phase,{flip:s.flip,pixel:s.pixel,guides});}
    else{anchors=renderFrame(target,s.image,s.bounds,v,id,phase,{flip:s.flip,pixel:s.pixel,guides});if(target.dataset.renderer!=='mesh')throw new Error('Ağ animasyonu için tarayıcıda WebGL gerekli. Hazır sprite sheet karelerini kullanabilirsin.');}
    if(id==='cast')renderPower(target,v.power,phase,anchors||{flip:s.flip});
  }
  // Gemini-drawn cast frames (aligned, common baseline) with the VFX layer following the detected hand.
  function drawAiCast(target,v,index,flip){
    const ctx=target.getContext('2d'),size=target.width,n=aiCast.frames.length,i=Math.round(index/Math.max(1,v.count-1)*(n-1)),img=aiCast.frames[i],s=size*.84/img.height,x0=(size-img.width*s)/2,y0=size*.84-img.height*.94*s;
    ctx.clearRect(0,0,size,size);ctx.save();if(flip){ctx.translate(size,0);ctx.scale(-1,1);}ctx.imageSmoothingEnabled=source().pixel!==true;ctx.drawImage(img,x0,y0,img.width*s,img.height*s);ctx.restore();
    if(v.power?.enabled===false||!aiCast.anchors)return;const a=aiCast.anchors,X=x=>flip?size-(x0+x*s):x0+x*s;
    const tip=a.hands[i];renderVfx(ctx,powerSpec(v.power),index/Math.max(1,v.count-1),{hand:{x:X(a.hand.x),y:y0+a.hand.y*s},chargeHand:{x:X(tip.x),y:y0+tip.y*s},body:{x:X(a.body.x),y:y0+a.body.y*s},ground:y0+a.ground*s,height:a.height*s,facing:flip?-a.facing:a.facing},{seed:7});
    target.dataset.renderer='ai-cast';
  }
  async function loadAiCast(data,power){const frames=await Promise.all(data.map(async src=>{const img=new Image();img.src=src;await img.decode();return img;}));aiCast={frames,data,power,anchors:clipAnchors(frames)};$('cast-ai-clear').hidden=false;$('cast-ai-status').textContent='Güç klibi Gemini’nin çizdiği 8 pozu kullanıyor. Efekt ayrıca eklenir.';}
  function clearAiCast(){aiCast=null;$('cast-ai-clear').hidden=true;$('cast-ai-status').textContent='Güç klibi rig hareketine döndü.';}
  function updateChoreo(){const c=choreographyFor(powerSpec(settings().power));$('cast-choreo').textContent='Hareket: '+c.label+(aiCast?' · Gemini pozları':' · Rig önizlemesi');}
  $('cast-ai-clear').addEventListener('click',()=>{clearAiCast();pause();frame=0;draw();});
  $('cast-ai').addEventListener('click',async()=>{
    if(casting||isBusy())return;const key=geminiKey(),reference=referenceImage(),b=brief(),v=settings();
    if(!key){$('cast-ai-status').textContent='Üretim motoru alanında Gemini seçip kendi anahtarını gir. İstek gönderilmedi.';return;}
    if(!reference||!b.name||!b.description){$('cast-ai-status').textContent='Önce bir karakter, adı ve betimlemesi gerekli. İstek gönderilmedi.';return;}
    if(!$('cast-ai-consent').checked){$('cast-ai-status').textContent='Ücretli görsel isteğini onayla. İstek gönderilmedi.';return;}
    casting=true;$('cast-ai').disabled=true;$('cast-ai-status').textContent='Gemini 8 büyü pozunu çiziyor… Bu istek ücretlidir.';
    const spec=powerSpec(v.power),power={name:$('power-profile').selectedOptions[0]?.textContent.split('·')[0].trim()||'Güç',description:$('power-brief').value.trim(),vfx:spec};
    try{const data=await postJson('/api/cast-sheet',{name:b.name,description:b.description,style:['pixel','painted','ink','render3d'].includes(b.style)?b.style:'painted',view:['front','side','threequarter'].includes(b.view)?b.view:'front',reference,power,billingConsent:true,approvedImageRequests:1},{key});
      if(!Array.isArray(data.frames)||data.frames.length!==8)throw Error('Gemini yanıtında sekiz kare yok. Yeni istek gönderilmedi.');
      await loadAiCast(data.frames,power);$('animation-clip').value='cast';pause();frame=0;draw();toast('Gerçek büyü pozları hazır. Oynat ile izle; kareleri ve elleri kontrol et.');}
    catch(error){$('cast-ai-status').textContent=error.message;}
    finally{casting=false;$('cast-ai').disabled=false;$('cast-ai-consent').checked=false;}
  });
  function draw(){
    const s=source();if(!s.image)return;syncMode();const v=settings();frame=Math.min(frame,v.count-1);updateChoreo();
    try{renderTo(canvas,v,v.clip,frame,$('rig-guides').checked);$('animation-method').textContent=sheet?`Orijinal kareler · ${sheet.name}`:s.cutout?'Üretimden hazırlanan ayrı katmanlar · Tahmini eklemler':'Kesintisiz ağ · Serbest adım ve ağırlık aktarımı';}
    catch(error){pause();$('animation-method').textContent=error.message;}
    $('animation-frame').max=v.count-1;$('animation-frame').value=frame;$('animation-counter').textContent=`Kare ${frame+1} / ${v.count} · ${(v.count/v.fps).toFixed(2)} sn`;
    $('animation-amount-value').textContent=`%${Math.round(v.amount*100)}`;for(const key of ['head','hip','arms'])$(`rig-${key}-value`).textContent=`%${Math.round(v.rig[key]*100)}`;
    $('walk-stride-value').textContent=`%${Math.round(v.stride*100)}`;
  }
  function pause(){playing=false;if(raf!=null)cancelAnimationFrame(raf);raf=null;$('animation-play').textContent='Oynat';$('animation-play').setAttribute('aria-pressed','false');}
  function tick(now){
    const v=settings(),index=Math.max(0,Math.floor((now-start)*v.fps/1000));
    if((v.clip==='jump'||v.clip==='cast')&&index>=v.count){frame=v.count-1;draw();pause();return;}
    frame=index%v.count;draw();if(playing)raf=requestAnimationFrame(tick);
  }
  $('animation-play').addEventListener('click',()=>{if(isBusy())return;if(playing){pause();return;}playing=true;start=performance.now()-(frame===settings().count-1?0:frame/settings().fps*1000);$('animation-play').textContent='Duraklat';$('animation-play').setAttribute('aria-pressed','true');raf=requestAnimationFrame(tick);});
  for(const id of ['animation-clip','animation-fps','animation-count','animation-size','animation-amount','walk-stride','power-color','power-visible','rig-head','rig-hip','rig-arms','rig-guides','sheet-columns','sheet-frame-count','sheet-rows','sheet-idle','sheet-walk','sheet-jump','sheet-cast','sheet-pivot'])$(id).addEventListener('input',()=>{pause();frame=0;draw();});
  $('power-profile').addEventListener('change',()=>{$('power-color').value=$('power-profile').value==='custom'?designedVfx?.glow||'#73d9c5':POWER_COLORS[$('power-profile').value];$('animation-clip').value='cast';pause();frame=0;draw();});
  function useDesign(vfx){designedVfx=normalizeVfx(vfx);$('power-custom-option').hidden=false;$('power-profile').value='custom';$('power-color').value=designedVfx.glow;$('power-design-status').textContent=`Gemini tasarımı: ${ARCHETYPE_LABELS[designedVfx.archetype]} · ${designedVfx.particles} · yoğunluk ${designedVfx.intensity.toFixed(1)}`;}
  $('power-design').addEventListener('click',async()=>{
    if(designing||isBusy())return;const description=$('power-brief').value.trim(),key=geminiKey();
    if(description.length<8){$('power-design-status').textContent='Önce gücü birkaç kelimeyle anlat.';return;}
    if(!key){$('power-design-status').textContent='Üretim motoru alanında Gemini seçip kendi anahtarını gir. İstek gönderilmedi.';return;}
    if(!$('power-design-consent').checked){$('power-design-status').textContent='Ücretli metin isteğini onayla. İstek gönderilmedi.';return;}
    designing=true;$('power-design').disabled=true;$('power-design-status').textContent='Gemini efekti tasarlıyor…';
    try{const name=description.split(/[.,;:]/)[0].slice(0,100)||'Güç',data=await postJson('/api/power-design',{name,description,character:brief().name||'',textConsent:true},{key});useDesign(data.vfx);$('animation-clip').value='cast';pause();frame=0;draw();toast('Güç efekti Gemini ile tasarlandı. Oynat ile izle.');}
    catch(error){$('power-design-status').textContent=error.message;}
    finally{designing=false;$('power-design').disabled=false;$('power-design-consent').checked=false;}
  });
  $('animation-frame').addEventListener('input',()=>{pause();frame=Number($('animation-frame').value);draw();});
  $('rig-reset').addEventListener('click',()=>{for(const [key,value] of Object.entries(DEFAULT_RIG))$(`rig-${key}`).value=value*100;pause();frame=0;draw();});
  async function loadSheet(data,name,token){
    const image=new Image();image.src=data;await image.decode();if(token!==revision)return;
    if(image.width>4096||image.height>4096)throw new Error('Sprite sheet en fazla 4096 × 4096 olabilir.');
    const columns=Number($('sheet-columns').value),rows=Number($('sheet-rows').value);sheetRect(image.width,image.height,columns,rows,0,0);
    sheet={image,data,name};pause();frame=0;draw();
  }
  $('sheet-input').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file||isBusy())return;const token=++revision;
    try{if(file.size>8*1024*1024)throw new Error('Sprite sheet en fazla 8 MB olabilir.');const bytes=new Uint8Array(await file.arrayBuffer());if(![137,80,78,71,13,10,26,10].every((n,i)=>n===bytes[i]))throw new Error('Geçerli PNG gerekli.');
      const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});await loadSheet(data,file.name,token);if(token===revision)toast('Orijinal animasyon kareleri açıldı. Dört klibin başlangıç satırlarını eşleştir.');
    }catch(error){toast(error.message||'Sprite sheet açılamadı.',true);}finally{e.target.value='';}
  });
  $('sheet-clear').addEventListener('click',()=>{revision++;sheet=null;pause();frame=0;draw();});
  function bake(){
    const s=source(),v=settings(),plan=framePlan(v.count,v.size),layout=atlasLayout(v.count,v.size),atlas=document.createElement('canvas');atlas.width=layout.width;atlas.height=layout.height;
    const ctx=atlas.getContext('2d'),cell=document.createElement('canvas');cell.width=cell.height=v.size;
    const clips=plan.map(clip=>({id:clip.id,frames:clip.frames.map(f=>{renderTo(cell,v,clip.id,f.index);ctx.drawImage(cell,f.x,f.y);return cell.toDataURL('image/png');})}));
    return {...brief(),style:s.style,source:sheet?'import':s.source,method:sheet?'sprite-sheet':s.cutout?'layered-cutout':'continuous-mesh',pivotY:sheet?($('sheet-pivot').value==='center'?.5:0):.16,ppu:Number($('ppu').value),frameSize:v.size,frameCount:v.count,fps:v.fps,power:v.power,sheet:atlas.toDataURL('image/png'),clips};
  }
  async function exportAnimation(pngOnly=false){
    if(isBusy()||!validBrief()||!$('ppu').reportValidity())return;pause();
    const buttons=[$('animation-export'),$('animation-sheet')];buttons.forEach(b=>b.disabled=true);
    try{const data=bake();if(pngOnly){const raw=Uint8Array.from(atob(data.sheet.split(',')[1]),c=>c.charCodeAt(0));download(new Blob([raw],{type:'image/png'}),`${filename()}-spritesheet.png`);toast('Sprite sheet indirildi: bekleme, yürüme, zıplama ve güç kullanımı.');return;}
      const response=await fetch('/api/export-animation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!response.ok)throw new Error((await response.json()).error||'Animasyon paketi hazırlanamadı.');download(await response.blob(),`${filename()}-animation-unity.zip`);toast('Animasyon paketi hazır. Unity’de Build animation prefabs menüsünü çalıştır.');
    }catch(error){toast(error.message||'Animasyon dışa aktarılamadı.',true);}finally{buttons.forEach(b=>b.disabled=false);draw();}
  }
  $('animation-export').addEventListener('click',()=>exportAnimation());$('animation-sheet').addEventListener('click',()=>exportAnimation(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {settings,restore(value){
    pause();sheet=null;const token=++revision,v=value||{};aiCast=null;$('cast-ai-clear').hidden=true;
    if(Array.isArray(v.aiCast?.frames)&&v.aiCast.frames.length===8)loadAiCast(v.aiCast.frames,v.aiCast.power).then(()=>{if(token===revision)draw();}).catch(()=>toast('Kayıtlı büyü pozları açılamadı.',true));
    for(const [id,key,fallback,allowed] of [['animation-clip','clip','idle',CLIPS],['animation-fps','fps',24,[8,12,16,24,30]],['animation-count','count',24,FRAME_COUNTS],['animation-size','size',256,[128,256,512]]])$(id).value=allowed.includes(v[key])?v[key]:fallback;
    $('animation-amount').value=Number.isFinite(v.amount)?Math.max(0,Math.min(100,v.amount*100)):45;
    $('walk-stride').value=Number.isFinite(v.stride)?Math.max(30,Math.min(120,v.stride*100)):90;
    if(v.power?.type==='custom'&&v.power.vfx){useDesign(v.power.vfx);$('power-brief').value=typeof v.power.brief==='string'?v.power.brief:'';}else{designedVfx=null;$('power-custom-option').hidden=true;$('power-profile').value=Object.hasOwn(POWER_COLORS,v.power?.type)?v.power.type:'luna';}$('power-color').value=/^#[0-9a-f]{6}$/i.test(v.power?.color||'')?v.power.color:designedVfx?.glow||POWER_COLORS[$('power-profile').value];$('power-visible').checked=v.power?.enabled!==false;
    for(const [key,fallback] of Object.entries(DEFAULT_RIG))$(`rig-${key}`).value=Number.isFinite(v.rig?.[key])?v.rig[key]*100:fallback*100;
    frame=0;
    if(v.spriteSheet){const input=v.spriteSheet;$('sheet-columns').value=input.columns;$('sheet-frame-count').value=v.count||input.columns;$('sheet-rows').value=input.rows;CLIPS.forEach((id,i)=>$('sheet-'+id).value=(input.mapping?.[i]??0)+1);$('sheet-pivot').value=input.pivot||'bottom';loadSheet(input.image,input.name||'Kaydedilmiş sprite sheet',token).catch(error=>toast(error.message,true));}
  },refresh(){const s=source();if(s.image!==lastSource||s.flip!==lastFlip){pause();frame=0;lastSource=s.image;lastFlip=s.flip;}draw();},drawFrame(target,clip,index){renderTo(target,settings(),clip,index);},pause};
}
