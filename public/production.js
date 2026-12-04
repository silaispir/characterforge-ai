import {previewSource,unresolvedAttempts} from './character-editor-core.js';

export function characterProductionPlan(project,id,useReference=true){
  const character=project.plan.characters.find(c=>c.id===id),result=project.results.find(r=>r.id===id);
  if(!character||!result)throw Error('Karakter bulunamadı.');
  const source=previewSource(project,character),reference=useReference&&!result.image?source.image:null,tasks=[];
  if(!result.image&&!reference)tasks.push({kind:'character'});
  for(const clip of character.animations)if(!result.clips.some(c=>c.id===clip.id))tasks.push({kind:'clip',id:clip.id,name:clip.name});
  const requestedIds=new Set(tasks.map(t=>id+':'+(t.kind==='character'?'character':t.id)));
  return {character,reference,tasks,imageRequests:tasks.length,requiresRetryConsent:unresolvedAttempts(project).some(a=>requestedIds.has(a.id))};
}
export async function runCharacterProduction({projectId,characterId,approvedImageRequests,useReference=true,retryConsent=false,read,write,lock,api,onProgress=()=>{},shouldStop=()=>false}){
  return lock(projectId,async()=>{
    const project=await read(projectId),production=characterProductionPlan(project,characterId,useReference);
    if(!Number.isInteger(approvedImageRequests)||approvedImageRequests!==production.imageRequests)throw Error('İstek sayısı değişti. Güncel üretim sayısını yeniden onayla.');
    if(production.requiresRetryConsent&&!retryConsent)throw Error('Önceki eksik isteği kontrol edip yeniden denemeyi onayla.');
    const c=production.character,r=project.results.find(r=>r.id===characterId);
    if(production.reference){r.image=production.reference;r.source='reference';await write(project);}
    for(const task of production.tasks){
      if(shouldStop())break;
      const attempt={id:characterId+':'+(task.kind==='character'?'character':task.id),status:'requested',at:new Date().toISOString()};project.attempts??=[];project.attempts.push(attempt);await write(project);onProgress(project,task);
      try{
        if(task.kind==='character'){
          const data=await api('/api/generate',{name:c.name,description:c.description,style:project.request.style,view:project.request.view,palette:c.palette||['#9369dc','#50d7c1','#e8bc76','#302a4c'],provider:'gemini',production:false,billingConsent:true,approvedImageRequests:1});
          r.image=data.image;r.source='ai';r.model=data.model;
        }else{
          const data=await api('/api/project-sheet',{plan:project.plan,characterId,animationId:task.id,style:project.request.style,view:project.request.view,resolution:project.request.resolution||'2K',reference:r.image,billingConsent:true,approvedImageRequests:1});
          if(!Array.isArray(data.frames)||data.frames.length!==8||!data.sheet)throw Error('AI yanıtında sekiz animasyon karesi yok. Yeni istek gönderilmedi.');
          r.clips.push({...data,source:'ai',qualityCheck:clipQuality(data)});
        }
        attempt.status='complete';await write(project);onProgress(project,{...task,complete:true});
      }catch(error){attempt.status='failed';attempt.error=error.message;if(error.diagnostics)attempt.diagnostics=error.diagnostics;await write(project);onProgress(project,{...task,failed:true});throw error;}
    }
    return project;
  });
}
export function preferredAnimation(result,previous){if(previous==='source')return 'source';if(result?.clips.some(c=>c.id===previous))return previous;return result?.clips.find(c=>/walk|yur|yür/i.test(c.id))?.id||result?.clips[0]?.id||'source';}
export function productionReport(project,characterId){
  const c=project.plan.characters.find(c=>c.id===characterId),r=project.results.find(r=>r.id===characterId);
  return {schemaVersion:1,createdAt:new Date().toISOString(),title:project.plan.title,character:c?.name,source:r?.source||'none',imageReady:Boolean(r?.image),clips:(c?.animations||[]).map(a=>({id:a.id,name:a.name,ready:Boolean(r?.clips.some(c=>c.id===a.id)),frames:r?.clips.find(c=>c.id===a.id)?.frames.length||0,qualityCheck:r?.clips.find(c=>c.id===a.id)?.qualityCheck})),attempts:(project.attempts||[]).filter(a=>a.id.startsWith(characterId+':')).map(a=>({id:a.id,status:a.status,at:a.at,error:a.error,diagnostics:a.diagnostics})),quality:'requires-visual-review'};
}
export function clipQuality(clip){const frames=clip.frames||[],distinctFrames=new Set(frames).size,issues=[...(clip.warnings||[])];if(frames.length!==8)issues.push({issue:'missing-frames'});if(frames.length===8&&distinctFrames<=2)issues.push({issue:'repeated-frames'});return {frameCount:frames.length,distinctPngFrames:distinctFrames,issues,visualReviewRequired:true};}
