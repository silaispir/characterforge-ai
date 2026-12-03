import {HttpError,validateBrief,decodePng,slugify} from './domain.mjs';
const IDS=['idle','walk','jump'];
export function validateAnimation(input){
  const brief=validateBrief(input),size=input.frameSize,count=input.frameCount,fps=input.fps;
  if(![128,256].includes(size)||![8,12].includes(count)||!Number.isInteger(fps)||fps<4||fps>24)throw new HttpError(400,'Geçersiz animasyon boyutu, kare sayısı veya FPS.');
  if(!Number.isInteger(input.ppu)||input.ppu<8||input.ppu>1024)throw new HttpError(400,'PPU 8–1024 arasında olmalı.');
  const sheet=decodePng(input.sheet);
  if(sheet.width!==size*count||sheet.height!==size*3)throw new HttpError(400,'Sprite sheet boyutu uyuşmuyor.');
  if(!Array.isArray(input.clips)||input.clips.length!==3)throw new HttpError(400,'Üç hareket klibi gerekli.');
  const clips=IDS.map((id,i)=>{
    const clip=input.clips[i];
    if(clip?.id!==id||!Array.isArray(clip.frames)||clip.frames.length!==count)throw new HttpError(400,'Klip kareleri eksik veya sırasız.');
    return {id,loop:id!=='jump',frames:clip.frames.map(data=>{const png=decodePng(data);if(png.width!==size||png.height!==size)throw new HttpError(400,'Kare boyutu uyuşmuyor.');return png.bytes;})};
  });
  return {brief,slug:slugify(brief.name),size,count,fps,ppu:input.ppu,source:['demo','ai','import'].includes(input.source)?input.source:'import',sheet:sheet.bytes,clips};
}
export function animationFiles(out,importer){
  const folder=`Assets/CharacterForge/Characters/${out.slug}`,files={};
  files[`${folder}/SpriteSheet.png`]=out.sheet;
  const metadata={schemaVersion:1,name:out.brief.name,style:out.brief.style,source:out.source,pixelsPerUnit:out.ppu,frameSize:out.size,frameCount:out.count,fps:out.fps,pivotX:.5,pivotY:.2,method:'procedural-cutout',clips:[]};
  for(const clip of out.clips){
    const frames=clip.frames.map((bytes,i)=>{const path=`Animations/${clip.id}/Frame_${String(i).padStart(3,'0')}.png`;files[`${folder}/${path}`]=bytes;return path;});
    metadata.clips.push({id:clip.id,loop:clip.loop,frames});
  }
  files[`${folder}/animation-set.json`]=JSON.stringify(metadata,null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeAnimation.cs']=importer;
  files['README-ANIMATION.txt']='CHARACTERFORGE ANIMATION\n\n1. Copy Assets into your Unity project. Let scripts compile.\n2. Run Tools > CharacterForge > Build animation prefabs.\n3. Use the created GeneratedAnimation/Animated.prefab. A new folder is created on each build; existing assets are preserved.\n4. Animator parameters: Speed (float, > 0.1 plays walk), Jump (trigger). Idle is default. Jump returns to Idle; Speed then selects walking if needed. No movement or physics controller is included.\n\nFrames are single PNG sprites; no 2D Sprite package or automatic atlas slicing is needed. SpriteSheet.png is a companion atlas (top-to-bottom rows: idle, walk, jump; left-to-right frame order). animation-set.json records timing and paths.\n\nMotion is procedural cutout from one image, not AI-generated new poses. Parts can separate or overlap on complex drawings. Inspect before use. Unity Editor execution still needs verification on your target version.\n';
  return files;
}
