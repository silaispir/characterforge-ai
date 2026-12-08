import {HttpError} from './domain.mjs';
import {geminiContent} from './gemini.mjs';
import {ARCHETYPES,PARTICLES,normalizeVfx,MOTION_FIELDS} from '../public/vfx.js';

const hex={type:'string',pattern:'^#[a-fA-F0-9]{6}$'};
// Shared JSON schema for a power's VFX: also embedded in the project planner.
export const VFX_SCHEMA={type:'object',properties:{archetype:{type:'string',enum:ARCHETYPES},particles:{type:'string',enum:PARTICLES},core:hex,glow:hex,accent:hex,intensity:{type:'number',minimum:.5,maximum:1.5}},required:['archetype','particles','core','glow','accent','intensity']};
export const VFX_GUIDE='VFX archetypes: projectile = a glowing orb/potion/fireball thrown forward; arrow = a fast energy arrow or bolt; beam = a continuous ray; shield = a protective barrier in front of the caster; nova = a radial blast/shockwave around the body; orb = a dark or cosmic sphere with orbiting rings held in front; aura = rising energy around the whole body (buffs, transformations, rage). Particles: motes = soft glowing dust, sparks = streaking sparks/lightning, embers = fire sparks, shards = ice/crystal/glass fragments, petals = leaves/feathers/petals. core is the hottest near-white colour, glow the main energy colour, accent a contrasting secondary colour. intensity 0.5 (subtle) to 1.5 (ultimate ability).';

const num={type:'number'};
export const MOTION_SCHEMA={type:'object',properties:{keys:{type:'array',minItems:5,maxItems:9,items:{type:'object',properties:{t:num,...Object.fromEntries(MOTION_FIELDS.map(f=>[f,num]))},required:['t',...MOTION_FIELDS]}}},required:['keys']};
export const POWER_SCHEMA={...VFX_SCHEMA,properties:{...VFX_SCHEMA.properties,motion:MOTION_SCHEMA},required:[...VFX_SCHEMA.required,'motion']};
export const MOTION_GUIDE="Also animate the caster: a front-facing 2D sprite whose arms rotate at the shoulder and bend at the elbow in the picture plane. Give motion.keys, 5-9 keyframes with t from 0 to 1. Angles are degrees. leadShoulder/offShoulder: 0 = arm relaxed at the side as painted, 90 = straight out sideways, 180 = straight up overhead. leadElbow/offElbow: 0 = straight, 90 = right angle, 140 = folded so the hand is near the head. lean: -20..20, positive leans toward the cast. crouch: -1 rise on toes .. 1 deep crouch. lead is the casting hand. Timing is fixed by the effect engine: t=0 rest; 0.05-0.36 anticipation (gather energy, wind up with weight shift; elbows bent, never a stiff straight stick arm); t=0.42 RELEASE, the lead hand must be at the launch point at exactly t=0.42; 0.45-0.75 follow-through and hold; t=1 back to rest (all zero). Make it read like a real game animator's key poses: overhand throws cock the bent arm back above the head (leadShoulder ~150-170, leadElbow ~100-130) then snap the elbow straight forward-up at release (leadShoulder ~120, leadElbow ~10) and follow through down (leadShoulder ~60); two-handed beams push both arms forward (~90) with elbows extending; shields raise the forearm across (shoulder ~100, elbow ~90); overhead spheres lift both arms (~165) with soft elbows (~30); ground slams raise both (~170) then smash down (~20) with a deep crouch; power-ups crouch with fists low then spread arms (~120) rising on toes. The off arm balances (counter-swing), it is never idle.";
export function validatePowerDesignRequest(input){
  const str=(v,max,label,required=true)=>{if(v==null&&!required)return '';if(typeof v!=='string'||(required&&!v.trim())||v.length>max)throw new HttpError(400,label+' geçersiz.');return v.trim();};
  return {name:str(input?.name,100,'Güç adı'),description:str(input?.description,1000,'Güç tarifi'),character:str(input?.character,400,'Karakter',false)};
}
export async function designPower(request,{apiKey,model,fetchImpl}){
  const prompt=`You are a senior VFX artist for 2D action games. Design the visual effect for this power so a procedural VFX engine can render it as a clean transparent sprite layer. Pick the single archetype and particle style that read best in a side-scrolling game, and an energetic, high-contrast colour triad that suits the description. Return JSON only.\n${VFX_GUIDE}\n${MOTION_GUIDE}\nPower: ${request.name}\nDescription: ${request.description}${request.character?`\nCaster: ${request.character}`:''}`;
  const output=await geminiContent({apiKey,model,parts:[{text:prompt}],fetchImpl,generationConfig:{maxOutputTokens:2000,responseMimeType:'application/json',responseJsonSchema:POWER_SCHEMA}});
  const raw=output.filter(p=>p.text&&!p.thought).map(p=>p.text).join('').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let value;try{value=JSON.parse(raw);}catch{throw new HttpError(502,'Gemini geçerli bir efekt tasarımı döndürmedi. Metin isteği ücretlenmiş olabilir; otomatik tekrar yapılmadı.');}
  if(!ARCHETYPES.includes(value?.archetype))throw new HttpError(502,'Gemini tanınmayan bir efekt türü döndürdü. Otomatik tekrar yapılmadı.');
  return normalizeVfx(value,value.glow);
}
