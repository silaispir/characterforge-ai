import {HttpError,validateBrief,decodePng,slugify} from './domain.mjs';
const IDS=['idle','walk','jump'];
export function validateAnimation(input){
  const brief=validateBrief(input),size=input.frameSize,count=input.frameCount,fps=input.fps;
  if(![128,256,512].includes(size)||![4,6,8,12,16].includes(count)||(size===512&&count>8)||!Number.isInteger(fps)||fps<4||fps>24)throw new HttpError(400,'Geçersiz animasyon boyutu, kare sayısı veya FPS. 512 pikselde en fazla 8 kare desteklenir.');
  const method=input.method??'continuous-mesh';
  if(!['continuous-mesh','sprite-sheet'].includes(method))throw new HttpError(400,'Geçersiz animasyon yöntemi.');
  const pivotY=method==='sprite-sheet'?(input.pivotY??0):.16;
  if(![0,.5,.16].includes(pivotY))throw new HttpError(400,'Geçersiz kare pivotu.');
  if(!Number.isInteger(input.ppu)||input.ppu<8||input.ppu>1024)throw new HttpError(400,'PPU 8–1024 arasında olmalı.');
  const sheet=decodePng(input.sheet);
  if(sheet.width!==size*count||sheet.height!==size*3)throw new HttpError(400,'Sprite sheet boyutu uyuşmuyor.');
  if(!Array.isArray(input.clips)||input.clips.length!==3)throw new HttpError(400,'Üç hareket klibi gerekli.');
  const clips=IDS.map((id,i)=>{
    const clip=input.clips[i];
    if(clip?.id!==id||!Array.isArray(clip.frames)||clip.frames.length!==count)throw new HttpError(400,'Klip kareleri eksik veya sırasız.');
    return {id,loop:id!=='jump',frames:clip.frames.map(data=>{const png=decodePng(data);if(png.width!==size||png.height!==size)throw new HttpError(400,'Kare boyutu uyuşmuyor.');return png.bytes;})};
  });
  return {brief,slug:slugify(brief.name),size,count,fps,ppu:input.ppu,method,pivotY,source:['demo','concept','ai','import'].includes(input.source)?input.source:'import',sheet:sheet.bytes,clips};
}
export function animationFiles(out,importer){
  const folder=`Assets/CharacterForge/Characters/${out.slug}`,files={};
  files[`${folder}/SpriteSheet.png`]=out.sheet;
  const metadata={schemaVersion:1,name:out.brief.name,style:out.brief.style,source:out.source,pixelsPerUnit:out.ppu,frameSize:out.size,frameCount:out.count,fps:out.fps,pivotX:.5,pivotY:out.pivotY,method:out.method,clips:[]};
  for(const clip of out.clips){
    const frames=clip.frames.map((bytes,i)=>{const path=`Animations/${clip.id}/Frame_${String(i).padStart(3,'0')}.png`;files[`${folder}/${path}`]=bytes;return path;});
    metadata.clips.push({id:clip.id,loop:clip.loop,frames});
  }
  files[`${folder}/animation-set.json`]=JSON.stringify(metadata,null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeAnimation.cs']=importer;
  files['README-ANIMATION.txt']='CHARACTERFORGE ANIMATION\n\n1. Copy Assets into your Unity project. Let scripts compile.\n2. Run Tools > CharacterForge > Build animation prefabs.\n3. Use GeneratedAnimation/Animated.prefab. A new folder is created on each build.\n4. Animator parameters: Speed (float, > 0.1 plays walk), Jump (trigger). Idle is default. Jump returns to Idle. No physics or movement controller is included.\n\nFrames are single PNG sprites; no 2D Sprite package or atlas slicing is needed. SpriteSheet.png rows are idle, walk, jump, with frames left to right. animation-set.json records timing, method, provenance and pivot.\n\nMotion method: '+out.method+'. Continuous-mesh deforms one image with weighted skinning and two-bone foot targeting; it does not draw new poses. Sprite-sheet uses imported original frames. Inspect deformation and frame consistency before use. Unity Editor execution still needs verification on your target version.\n';
  return files;
}
