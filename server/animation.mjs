import {normalizeVfx} from '../public/vfx.js';
import {HttpError,validateBrief,decodePng,slugify} from './domain.mjs';
import {atlasLayout,CLIPS,frameCountAllowed} from '../public/animation.js';
export function validateAnimation(input){
  const brief=validateBrief(input),size=input.frameSize,count=input.frameCount,fps=input.fps;
  if(![128,256,512].includes(size)||!frameCountAllowed(count,size)||!Number.isInteger(fps)||fps<4||fps>30)throw new HttpError(400,'Geçersiz animasyon boyutu, kare sayısı veya FPS.');
  const method=input.method??'continuous-mesh';
  if(!['continuous-mesh','sprite-sheet','layered-cutout'].includes(method))throw new HttpError(400,'Geçersiz animasyon yöntemi.');
  const pivotY=method==='sprite-sheet'?(input.pivotY??0):.16;
  if(![0,.5,.16].includes(pivotY))throw new HttpError(400,'Geçersiz kare pivotu.');
  if(!Number.isInteger(input.ppu)||input.ppu<8||input.ppu>1024)throw new HttpError(400,'PPU 8–1024 arasında olmalı.');
  if(!Array.isArray(input.clips)||![3,4].includes(input.clips.length))throw new HttpError(400,'Bekleme, yürüme, zıplama ve isteğe bağlı güç klibi gerekli.');
  const ids=CLIPS.slice(0,input.clips.length),layout=atlasLayout(count,size,ids.length),sheet=decodePng(input.sheet,48*1024*1024,8192);
  if(sheet.width!==layout.width||sheet.height!==layout.height)throw new HttpError(400,'Sprite sheet boyutu uyuşmuyor.');
  const clips=ids.map((id,i)=>{
    const clip=input.clips[i];
    if(clip?.id!==id||!Array.isArray(clip.frames)||clip.frames.length!==count)throw new HttpError(400,'Klip kareleri eksik veya sırasız.');
    return {id,loop:id==='idle'||id==='walk',frames:clip.frames.map(data=>{const png=decodePng(data);if(png.width!==size||png.height!==size)throw new HttpError(400,'Kare boyutu uyuşmuyor.');return png.bytes;})};
  });
  if(sheet.bytes.length+clips.reduce((n,c)=>n+c.frames.reduce((sum,f)=>sum+f.length,0),0)>64*1024*1024)throw new HttpError(413,'Animasyon verisi çok büyük. Kare boyutunu azalt.');
  const power=input.power&&['luna','sera','aras','veyra','custom'].includes(input.power.type)?{type:input.power.type,color:/^#[0-9a-f]{6}$/i.test(input.power.color||'')?input.power.color:null,enabled:input.power.enabled!==false,...(input.power.type==='custom'?{vfx:normalizeVfx(input.power.vfx,input.power.color)}:{})}:null;
  return {brief,slug:slugify(brief.name),size,count,fps,ppu:input.ppu,method,pivotY,layout,power,source:['demo','concept','ai','import'].includes(input.source)?input.source:'import',sheet:sheet.bytes,clips};
}
export function animationFiles(out,importer){
  const folder=`Assets/CharacterForge/Characters/${out.slug}`,files={};
  files[`${folder}/SpriteSheet.png`]=out.sheet;
  const metadata={schemaVersion:1,name:out.brief.name,style:out.brief.style,source:out.source,pixelsPerUnit:out.ppu,frameSize:out.size,frameCount:out.count,fps:out.fps,sheetColumns:out.layout.columns,rowsPerClip:out.layout.rowsPerClip,pivotX:.5,pivotY:out.pivotY,method:out.method,power:out.power,clips:[]};
  for(const clip of out.clips){
    const frames=clip.frames.map((bytes,i)=>{const path=`Animations/${clip.id}/Frame_${String(i).padStart(3,'0')}.png`;files[`${folder}/${path}`]=bytes;return path;});
    metadata.clips.push({id:clip.id,loop:clip.loop,frames});
  }
  files[`${folder}/animation-set.json`]=JSON.stringify(metadata,null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeAnimation.cs']=importer;
  files['README-ANIMATION.txt']='CHARACTERFORGE ANIMATION\n\n1. Copy Assets into your Unity project and let scripts compile.\n2. Tools > CharacterForge > Build animation prefabs.\n3. Use GeneratedAnimation/Animated.prefab. Rebuilding creates a new folder.\n4. Animator: Speed (float), Jump (trigger), Cast (trigger, if present). Idle is default. Jump and Cast return to Idle. No physics or damage controller is included.\n\nEach clip has individual PNG sprites. SpriteSheet.png packs clips in metadata order, using sheetColumns and rowsPerClip; frames wrap left to right. No Unity atlas slicing package is needed. Cast effects, when enabled, are baked into the cast frames.\n\nMethod: '+out.method+'. One-image motion is an approximation, not a complete directional hand-animated character set. Inspect silhouette, contacts and transitions before production. Unity Editor execution still needs validation in your project.\n';
  return files;
}
