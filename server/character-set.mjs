import {HttpError,validateBrief,decodePng,slugify} from './domain.mjs';
const ids=['front','side','back'],parts=['head','body','leftUpperArm','leftForearm','rightUpperArm','rightForearm','leftThigh','leftShin','rightThigh','rightShin'];
const parents=[1,-1,1,2,1,4,1,6,1,8];
export function characterSetFiles(input,editor){
  const brief=validateBrief(input),kit=input.assetKit,ppu=input.ppu;
  const bad=()=>{throw new HttpError(400,'Karakter seti veya katman verisi geçersiz.');};
  if(!Number.isInteger(ppu)||ppu<8||ppu>1024||kit?.schemaVersion!==1||!Array.isArray(kit.views)||kit.views.length!==3)bad();
  const files={},root=`Assets/CharacterForge/Characters/${slugify(brief.name)}/CharacterSet`;
  let total=0;
  for(let i=0;i<3;i++){
    const view=kit.views[i],cut=view?.cutout;if(view?.id!==ids[i]||cut?.schemaVersion!==1||cut.direction!==view.id)bad();
    const png=decodePng(view.image),{width,height}=png,bounds=cut.bounds;
    if(cut.width!==width||cut.height!==height||!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||bounds[0]<0||bounds[1]<0||bounds[2]>width||bounds[3]>height||bounds[0]>=bounds[2]||bounds[1]>=bounds[3])bad();
    if(!Array.isArray(cut.layers)||cut.layers.length<1||cut.layers.length>10||!cut.layers.every(l=>l&&typeof l==='object')||new Set(cut.layers.map(l=>l.id)).size!==cut.layers.length)bad();
    files[`${root}/${view.id}/Source.png`]=png.bytes;total+=png.bytes.length;
    const layers=cut.layers.map(l=>{
      if(!parts.includes(l.id)||l.bone!==parts.indexOf(l.id)||l.parent!==parents[l.bone]||!Array.isArray(l.rect)||l.rect.length!==4||!l.rect.every(Number.isInteger)||!Array.isArray(l.pivot)||l.pivot.length!==2||!l.pivot.every(Number.isFinite))bad();
      const [a,b,c,d]=l.rect;if(a<0||b<0||c>width||d>height||a>=c||b>=d||l.pivot.some((v,j)=>v<0||v>[width,height][j]))bad();
      const image=decodePng(l.image);if(image.width!==c-a||image.height!==d-b)bad();
      const path=`Layers/${l.id}.png`;files[`${root}/${view.id}/${path}`]=image.bytes;total+=image.bytes.length;
      return {id:l.id,bone:l.bone,parent:l.parent,rect:l.rect,pivot:l.pivot,path};
    });
    files[`${root}/${view.id}/rig.json`]=JSON.stringify({schemaVersion:1,name:brief.name,style:brief.style,direction:view.id,width,height,pixelsPerUnit:ppu,bounds,layers,provenance:'visible-pixel-heuristic',hiddenSurfacesGenerated:false,review:{status:'needs-art-review',anatomyVerified:false,directionVerified:false,unityVerified:false}},null,2);
  }
  if(total>32*1024*1024)throw new HttpError(413,'Karakter seti çok büyük.');
  files[`${root}/generation.json`]=JSON.stringify({schemaVersion:1,name:brief.name,description:brief.description,model:typeof kit.model==='string'?kit.model.slice(0,100):null,seed:Number.isInteger(kit.seed)?kit.seed:null,views:ids,identityVerified:false,status:'needs-art-review'},null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeRig.cs']=editor;
  files['README-CHARACTER-SET.txt']='CHARACTERFORGE CHARACTER SET\n\nCopy Assets into your Unity project. Let C# compile. Run Tools > CharacterForge > Build layered rigs. Each direction creates a separate editable bone hierarchy, SpriteRenderers, four transform-animation clips, an Animator and prefab. Run Validate layered rigs and inspect Console before use.\n\nThe poses are local diffusion candidates, NOT verified turnarounds. Layers partition visible pixels with estimated humanoid proportions; hidden surfaces are not reconstructed. Inspect masks, pivots, anatomy and identity between directions. These clips do not include baked web power VFX: use the separate animation PNG package for baked effects. Unity Editor execution is still unverified on this host. No sale-readiness certification is implied.\n';
  return files;
}
