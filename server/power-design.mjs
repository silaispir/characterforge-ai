import {HttpError} from './domain.mjs';
import {geminiContent} from './gemini.mjs';
import {ARCHETYPES,PARTICLES,normalizeVfx} from '../public/vfx.js';

const hex={type:'string',pattern:'^#[a-fA-F0-9]{6}$'};
// Shared JSON schema for a power's VFX: also embedded in the project planner.
export const VFX_SCHEMA={type:'object',properties:{archetype:{type:'string',enum:ARCHETYPES},particles:{type:'string',enum:PARTICLES},core:hex,glow:hex,accent:hex,intensity:{type:'number',minimum:.5,maximum:1.5}},required:['archetype','particles','core','glow','accent','intensity']};
export const VFX_GUIDE='VFX archetypes: projectile = a glowing orb/potion/fireball thrown forward; arrow = a fast energy arrow or bolt; beam = a continuous ray; shield = a protective barrier in front of the caster; nova = a radial blast/shockwave around the body; orb = a dark or cosmic sphere with orbiting rings held in front; aura = rising energy around the whole body (buffs, transformations, rage). Particles: motes = soft glowing dust, sparks = streaking sparks/lightning, embers = fire sparks, shards = ice/crystal/glass fragments, petals = leaves/feathers/petals. core is the hottest near-white colour, glow the main energy colour, accent a contrasting secondary colour. intensity 0.5 (subtle) to 1.5 (ultimate ability).';

export function validatePowerDesignRequest(input){
  const str=(v,max,label,required=true)=>{if(v==null&&!required)return '';if(typeof v!=='string'||(required&&!v.trim())||v.length>max)throw new HttpError(400,label+' geçersiz.');return v.trim();};
  return {name:str(input?.name,100,'Güç adı'),description:str(input?.description,1000,'Güç tarifi'),character:str(input?.character,400,'Karakter',false)};
}
export async function designPower(request,{apiKey,model,fetchImpl}){
  const prompt=`You are a senior VFX artist for 2D action games. Design the visual effect for this power so a procedural VFX engine can render it as a clean transparent sprite layer. Pick the single archetype and particle style that read best in a side-scrolling game, and an energetic, high-contrast colour triad that suits the description. Return JSON only.\n${VFX_GUIDE}\nPower: ${request.name}\nDescription: ${request.description}${request.character?`\nCaster: ${request.character}`:''}`;
  const output=await geminiContent({apiKey,model,parts:[{text:prompt}],fetchImpl,generationConfig:{maxOutputTokens:600,responseMimeType:'application/json',responseJsonSchema:VFX_SCHEMA}});
  const raw=output.filter(p=>p.text&&!p.thought).map(p=>p.text).join('').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let value;try{value=JSON.parse(raw);}catch{throw new HttpError(502,'Gemini geçerli bir efekt tasarımı döndürmedi. Metin isteği ücretlenmiş olabilir; otomatik tekrar yapılmadı.');}
  if(!ARCHETYPES.includes(value?.archetype))throw new HttpError(502,'Gemini tanınmayan bir efekt türü döndürdü. Otomatik tekrar yapılmadı.');
  return normalizeVfx(value,value.glow);
}
