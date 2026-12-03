import {DEFAULT_RIG,CLIPS,framePlan,renderFrame} from './animation.js';
const $=id=>document.getElementById(id);
export function createAnimationEditor({source,toast,download,filename,brief,validBrief,isBusy}){
  let playing=false,raf=null,start=0,frame=0,lastSource=null,lastFlip=null;
  const canvas=$('animation-canvas');
  function settings(){return {clip:$('animation-clip').value,fps:Number($('animation-fps').value),count:Number($('animation-count').value),size:Number($('animation-size').value),amount:Number($('animation-amount').value)/100,rig:{head:Number($('rig-head').value)/100,hip:Number($('rig-hip').value)/100,arms:Number($('rig-arms').value)/100}};}
  function draw(){const s=source();if(!s.image)return;const v=settings(),phase=frame/(v.clip==='jump'?v.count-1:v.count);renderFrame(canvas,s.image,s.bounds,v,v.clip,phase,{flip:s.flip,pixel:s.pixel,guides:$('rig-guides').checked});$('animation-frame').max=v.count-1;$('animation-frame').value=frame;$('animation-counter').textContent=`Kare ${frame+1} / ${v.count} · ${(v.count/v.fps).toFixed(2)} sn`;$('animation-amount-value').textContent=`%${Math.round(v.amount*100)}`;for(const key of ['head','hip','arms'])$(`rig-${key}-value`).textContent=`%${Math.round(v.rig[key]*100)}`;}
  function pause(){playing=false;if(raf!=null)cancelAnimationFrame(raf);raf=null;$('animation-play').textContent='Oynat';$('animation-play').setAttribute('aria-pressed','false');}
  function tick(now){const v=settings(),index=Math.floor((now-start)*v.fps/1000);if(v.clip==='jump'&&index>=v.count){frame=v.count-1;draw();pause();return;}frame=index%v.count;draw();raf=requestAnimationFrame(tick);}
  $('animation-play').addEventListener('click',()=>{if(isBusy())return;if(playing){pause();return;}playing=true;start=performance.now()-(frame===settings().count-1?0:frame/settings().fps*1000);$('animation-play').textContent='Duraklat';$('animation-play').setAttribute('aria-pressed','true');raf=requestAnimationFrame(tick);});
  for(const id of ['animation-clip','animation-fps','animation-count','animation-size','animation-amount','rig-head','rig-hip','rig-arms','rig-guides'])$(id).addEventListener('input',()=>{pause();frame=0;draw();});
  $('animation-frame').addEventListener('input',()=>{pause();frame=Number($('animation-frame').value);draw();});
  $('rig-reset').addEventListener('click',()=>{for(const [key,value] of Object.entries(DEFAULT_RIG))$(`rig-${key}`).value=value*100;pause();frame=0;draw();});
  function bake(){
    const s=source(),v=settings(),plan=framePlan(v.count,v.size),sheet=document.createElement('canvas');sheet.width=v.size*v.count;sheet.height=v.size*3;const ctx=sheet.getContext('2d');const cell=document.createElement('canvas');cell.width=cell.height=v.size;
    const clips=plan.map(clip=>({id:clip.id,frames:clip.frames.map(f=>{renderFrame(cell,s.image,s.bounds,v,clip.id,f.phase,{flip:s.flip,pixel:s.pixel});ctx.drawImage(cell,f.x,f.y);return cell.toDataURL('image/png');})}));
    return {...brief(),style:s.style,source:s.source,ppu:Number($('ppu').value),frameSize:v.size,frameCount:v.count,fps:v.fps,sheet:sheet.toDataURL('image/png'),clips};
  }
  async function exportAnimation(pngOnly=false){
    if(isBusy()||!validBrief()||!$('ppu').reportValidity())return;
    const buttons=[$('animation-export'),$('animation-sheet')];buttons.forEach(b=>b.disabled=true);
    try{const data=bake();if(pngOnly){const raw=Uint8Array.from(atob(data.sheet.split(',')[1]),c=>c.charCodeAt(0));download(new Blob([raw],{type:'image/png'}),`${filename()}-spritesheet.png`);toast('Sprite sheet indirildi: satırlar bekleme, yürüme, zıplama.');return;}
      const response=await fetch('/api/export-animation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!response.ok)throw new Error((await response.json()).error||'Animasyon paketi hazırlanamadı.');download(await response.blob(),`${filename()}-animation-unity.zip`);toast('Animasyon paketi hazır. Unity’de Build animation prefabs menüsünü çalıştır.');
    }catch(error){toast(error.message||'Animasyon dışa aktarılamadı.',true);}finally{buttons.forEach(b=>b.disabled=false);}
  }
  $('animation-export').addEventListener('click',()=>exportAnimation());$('animation-sheet').addEventListener('click',()=>exportAnimation(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {settings,restore(value){pause();const v=value||{};for(const [id,key,fallback,allowed] of [['animation-clip','clip','idle',CLIPS],['animation-fps','fps',12,[8,12,16]],['animation-count','count',8,[8,12]],['animation-size','size',256,[128,256]]])$(id).value=allowed.includes(v[key])?v[key]:fallback;$('animation-amount').value=Number.isFinite(v.amount)?Math.max(0,Math.min(100,v.amount*100)):65;for(const [key,fallback] of Object.entries(DEFAULT_RIG))$(`rig-${key}`).value=Number.isFinite(v.rig?.[key])?v.rig[key]*100:fallback*100;frame=0;},refresh(){const s=source();if(s.image!==lastSource||s.flip!==lastFlip){pause();frame=0;lastSource=s.image;lastFlip=s.flip;}draw();},pause};
}
