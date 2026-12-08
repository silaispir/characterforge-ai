import {clipFps} from './character-editor-core.js';
import {clipVfxSpec,composeVfxClip} from './vfx-frames.js';
// Portable ZIP + Unity package. Images stay in the user's browser, even on Vercel.
const utf8=new TextEncoder(),table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
function join(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;}
export function portableZip(files){
  const locals=[],records=[];let offset=0;
  for(const [path,content] of Object.entries(files)){
    if(path.startsWith('/')||path.includes('\\')||path.split('/').some(p=>p==='..'))throw Error('Geçersiz paket yolu.');
    const name=utf8.encode(path),data=typeof content==='string'?utf8.encode(content):content,crc=crc32(data),local=new Uint8Array(30),record=new Uint8Array(46),l=new DataView(local.buffer),r=new DataView(record.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);
    r.setUint32(0,0x02014b50,true);r.setUint16(4,20,true);r.setUint16(6,20,true);r.setUint16(8,0x0800,true);r.setUint16(14,33,true);r.setUint32(16,crc,true);r.setUint32(20,data.length,true);r.setUint32(24,data.length,true);r.setUint16(28,name.length,true);r.setUint32(42,offset,true);
    locals.push(local,name,data);records.push(record,name);offset+=30+name.length+data.length;
  }
  const directory=join(records),end=new Uint8Array(22),e=new DataView(end.buffer),count=Object.keys(files).length;
  e.setUint32(0,0x06054b50,true);e.setUint16(8,count,true);e.setUint16(10,count,true);e.setUint32(12,directory.length,true);e.setUint32(16,offset,true);return join([...locals,directory,end]);
}
function png(data){
  if(typeof data!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(data))throw Error('Geçerli PNG gerekli.');
  const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  if(bytes.length<33||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||view.getUint32(12)!==0x49484452)throw Error('PNG başlığı geçersiz.');
  return {bytes,width:view.getUint32(16),height:view.getUint32(20)};
}
// vfx: optional {'characterId/clipId':{frames:[png data], layer:[png data]}} from composeProjectVfx.
export function browserProjectFiles(project,editor,vfx={}){
  const plan=project.plan,results=project.results,files={},slug=plan.title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'character',root=`Assets/CharacterForge/Projects/${slug}`;
  let total=0;const safe=id=>{if(!/^[a-z][a-z0-9-]{0,39}$/.test(id))throw Error('Varlık kimliği geçersiz.');return id;};
  const add=(path,data)=>{const p=png(data);total+=p.bytes.length;if(p.bytes.length>8*1024*1024||total>120*1024*1024)throw Error('Proje paketi boyut sınırını aştı.');files[path]=p.bytes;return p;};
  const manifest={schemaVersion:1,title:plan.title,synopsis:plan.synopsis,characters:[],quality:'requires-visual-review'};
  if(results.length!==plan.characters.length)throw Error('Karakterler eksik.');
  for(const c of plan.characters){
    safe(c.id);const result=results.find(r=>r.id===c.id);if(!result?.image||result.clips.length!==c.animations.length)throw Error('Varlıklar eksik.');
    const folder=`${root}/${c.id}`;add(`${folder}/Character.png`,result.image);
    const meta={schemaVersion:1,name:c.name,style:project.request.style==='pixel'?'pixel':'painted',pixelsPerUnit:64,pivotX:.5,pivotY:.1,fps:8,abilities:c.abilities,clips:[]};
    for(const a of c.animations){
      safe(a.id);const clip=result.clips.find(r=>r.id===a.id);if(!clip||clip.frames.length!==8)throw Error('Sekiz animasyon karesi gerekli.');
      const sheet=add(`${folder}/Sheets/${a.id}.png`,clip.sheet);let dimensions;const fx=vfx[c.id+'/'+a.id],source=fx?.frames?.length===clip.frames.length?fx.frames:clip.frames;
      const frames=source.map((frame,index)=>{const path=`Animations/${a.id}/Frame_${String(index).padStart(3,'0')}.png`,p=add(`${folder}/${path}`,frame);if(!dimensions)dimensions=[p.width,p.height];if(p.width!==dimensions[0]||p.height!==dimensions[1])throw Error('Kare boyutları uyuşmuyor.');return path;});
      if(sheet.width!==dimensions[0]*4||sheet.height!==dimensions[1]*2)throw Error('Animasyon ızgarası uyuşmuyor.');
      const entry={id:a.id,name:a.name,loop:a.loop,fps:clipFps(clip),frames,trigger:'Play_'+a.id.replace(/-/g,'_')};
      if(source!==clip.frames){entry.vfx={design:c.abilities.find(p=>p.animationId===a.id)?.vfx||null,composited:true,layerFrames:fx.layer.map((frame,index)=>{const path=`Animations/${a.id}/VFX/Frame_${String(index).padStart(3,'0')}.png`;add(`${folder}/${path}`,frame);return path;})};}
      meta.clips.push(entry);
    }
    files[`${folder}/project-character.json`]=JSON.stringify(meta,null,2);manifest.characters.push({id:c.id,name:c.name,role:c.role,description:c.description,palette:c.palette,metadata:`${c.id}/project-character.json`});
  }
  files[`${root}/project.json`]=JSON.stringify(manifest,null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeProject.cs']=editor;
  files['README-PROJECT.txt']='CHARACTERFORGE GAME ASSET PROJECT\nCopy Assets into your Unity project. Let C# compile, then run Tools > CharacterForge > Build project characters. Every character receives sprite clips, Animator and prefab. Power clips: Frame_*.png contain the character with the composited VFX, the VFX/ subfolder holds the same effect as a separate transparent layer (for your own particle/additive setup), and Sheets/ keeps the effect-free body sheet. Gameplay damage, physics and cooldown controllers are not included. Inspect anatomy, feet, identity and transitions before selling. Unity Editor execution is not verified.\n';
  return files;
}
async function loadImage(data){const img=new Image();img.src=data;await img.decode();return img;}
export async function composeProjectVfx(project){
  const out={};
  for(const c of project.plan.characters){const r=project.results.find(r=>r.id===c.id);for(const clip of r?.clips||[]){const spec=clip.vfxLayer?clipVfxSpec(c,clip.id):null;if(!spec)continue;
    const {composite,layer}=composeVfxClip(await Promise.all(clip.frames.map(loadImage)),spec);out[c.id+'/'+clip.id]={frames:composite.map(x=>x.toDataURL('image/png')),layer:layer.map(x=>x.toDataURL('image/png'))};}}
  return out;
}
export async function exportBrowserProject(project){const response=await fetch('/CharacterForgeProject.cs');if(!response.ok)throw Error('Unity oluşturucu indirilemedi.');return new Blob([portableZip(browserProjectFiles(project,await response.text(),await composeProjectVfx(project)))],{type:'application/zip'});}
