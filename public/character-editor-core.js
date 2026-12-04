export function clipFps(clip){const fps=clip?.fps??8;if(!Number.isInteger(fps)||fps<1||fps>24)throw Error('Hız 1–24 kare/saniye arasında olmalı.');return fps;}
export function timelineFrame(elapsed,fps,count,loop){if(!count)return 0;const index=Math.max(0,Math.floor(elapsed/1000*fps));return loop?index%count:Math.min(index,count-1);}
export function reorderFrames(frames,index,direction){if(frames.length!==8||!Number.isInteger(index)||index<0||index>7||![-1,1].includes(direction))throw Error('Sekiz karelik geçerli sıra gerekli.');const target=index+direction;if(target<0||target>7)return [...frames];const out=[...frames];[out[index],out[target]]=[out[target],out[index]];return out;}
export function updateCharacterMetadata(project,id,{name,role,description,animationId,animationPrompt,loop,fps}){
  const next=structuredClone(project),character=next.plan.characters.find(c=>c.id===id);if(!character)throw Error('Karakter bulunamadı.');
  for(const [field,value,max] of [['name',name,80],['role',role,150],['description',description,2400]])if(typeof value!=='string'||!value.trim()||value.length>max)throw Error('Karakter bilgileri geçersiz.');
  Object.assign(character,{name:name.trim(),role:role.trim(),description:description.trim()});
  const animation=character.animations.find(a=>a.id===animationId);if(animation){if(typeof animationPrompt!=='string'||!animationPrompt.trim()||animationPrompt.length>2000||typeof loop!=='boolean')throw Error('Animasyon tarifi geçersiz.');animation.prompt=animationPrompt.trim();animation.loop=loop;const clip=next.results.find(r=>r.id===id)?.clips.find(c=>c.id===animationId);if(clip)clip.fps=clipFps({fps});}
  return next;
}
export function characterProject(project,id){const character=project.plan.characters.find(c=>c.id===id),result=project.results.find(c=>c.id===id);if(!character||!result)throw Error('Karakter bulunamadı.');return {...project,plan:{...project.plan,characters:[character]},results:[result]};}
export function validateClipTiming(clip){return clipFps(clip);}
export function unresolvedAttempts(project){const latest=new Map();for(const attempt of project.attempts||[])latest.set(attempt.id,attempt);return [...latest.values()].filter(a=>a.status!=='complete');}
export function previewSource(project,character){const result=project.results.find(r=>r.id===character.id);if(result?.image)return {image:result.image,label:result.source==='import'?'İçe aktarılan PNG':'Üretilen karakter',generated:true};const ref=project.request.characterReferences?.[character.name.toLocaleLowerCase('tr')]||project.request.characterReferences?.[character.id]||(project.plan.characters[0].id===character.id?project.request.reference:null);return {image:ref||null,label:ref?'Referans · Henüz üretilmedi':'Henüz çizim üretilmedi',generated:false};}
