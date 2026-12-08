import {HttpError,STYLES,decodePng,slugify} from './domain.mjs';
import {geminiContent,geminiRaster} from './gemini.mjs';
import {clipFps} from '../public/character-editor-core.js';
import {normalizeVfx,choreographyFor} from '../public/vfx.js';
import {VFX_SCHEMA,VFX_GUIDE} from './power-design.mjs';
const idPattern=/^[a-z][a-z0-9-]{0,39}$/;
function text(value,max,label){if(typeof value!=='string'||!value.trim()||value.length>max)throw new HttpError(400,`${label} geçersiz.`);return value.trim();}
export function validateProjectRequest(input){
  const story=text(input.story,6000,'Oyun betimlemesi'),count=input.characterCount;
  if(!Number.isInteger(count)||count<1||count>6)throw new HttpError(400,'Karakter sayısı 1–6 arasında olmalı.');
  if(!Object.hasOwn(STYLES,input.style)||!['front','side','threequarter'].includes(input.view))throw new HttpError(400,'Tarz veya oyun görünümü geçersiz.');
  const animations=text(input.animations,1500,'Animasyon istekleri'),powers=typeof input.powers==='string'?input.powers.trim():'';
  if(powers.length>1500)throw new HttpError(400,'Güç betimlemesi çok uzun.');
  if(input.reference)decodePng(input.reference);
  const referenceMode=input.referenceMode==='transform'?'transform':'preserve';
  return {story,characterCount:count,style:input.style,view:input.view,animations,powers,reference:input.reference||null,referenceMode};
}
export function validateProjectPlan(value,expectedCount){
  const title=text(value?.title,100,'Proje adı'),synopsis=text(value?.synopsis,2000,'Hikâye özeti');
  if(!Array.isArray(value.characters)||value.characters.length<1||value.characters.length>6||(expectedCount&&value.characters.length!==expectedCount))throw new HttpError(400,'Planın karakter sayısı istekle uyuşmuyor.');
  const characters=value.characters.map(c=>{
    if(!idPattern.test(c.id||''))throw new HttpError(400,'Karakter kimliği geçersiz.');
    const palette=c.palette??['#9369dc','#50d7c1','#e8bc76','#302a4c'];
    if(!Array.isArray(c.animations)||c.animations.length<1||c.animations.length>8||!Array.isArray(c.abilities)||c.abilities.length>4)throw new HttpError(400,'Her karakter için 1–8 animasyon ve en fazla 4 güç desteklenir.');
    const animations=c.animations.map(a=>{if(!idPattern.test(a.id||'')||typeof a.loop!=='boolean')throw new HttpError(400,'Animasyon kimliği veya döngüsü geçersiz.');return {id:a.id,name:text(a.name,100,'Animasyon adı'),prompt:text(a.prompt,2000,'Animasyon tarifi'),loop:a.loop};});
    if(new Set(animations.map(a=>a.id)).size!==animations.length)throw new HttpError(400,'Animasyon kimlikleri benzersiz olmalı.');
    const abilities=c.abilities.map(a=>{if(!animations.some(clip=>clip.id===a.animationId))throw new HttpError(400,'Her gücün animasyonu planda bulunmalı.');return {name:text(a.name,100,'Güç adı'),description:text(a.description,1000,'Güç tarifi'),animationId:a.animationId,vfx:normalizeVfx(a.vfx,palette[1])};});
    if(!Array.isArray(palette)||palette.length!==4||!palette.every(color=>typeof color==='string'&&/^#[a-f0-9]{6}$/i.test(color)))throw new HttpError(400,'Her karakter için dört geçerli renk gerekli.');
    return {id:c.id,name:text(c.name,80,'Karakter adı'),role:text(c.role,150,'Karakter rolü'),description:text(c.description,2400,'Karakter betimlemesi'),palette,animations,abilities};
  });
  if(new Set(characters.map(c=>c.id)).size!==characters.length)throw new HttpError(400,'Karakter kimlikleri benzersiz olmalı.');
  return {schemaVersion:1,title,synopsis,characters};
}
export function projectImageCount(plan){return plan.characters.reduce((n,c)=>n+1+c.animations.length,0);}
const string={type:'string'};
const schema={type:'object',properties:{title:string,synopsis:string,characters:{type:'array',items:{type:'object',properties:{id:string,name:string,role:string,description:string,palette:{type:'array',items:string},animations:{type:'array',items:{type:'object',properties:{id:string,name:string,prompt:string,loop:{type:'boolean'}},required:['id','name','prompt','loop']}},abilities:{type:'array',items:{type:'object',properties:{name:string,description:string,animationId:string,vfx:VFX_SCHEMA},required:['name','description','animationId','vfx']}}},required:['id','name','role','description','palette','animations','abilities']}}},required:['title','synopsis','characters']};
export async function planProject(request,{apiKey,model='gemini-3.1-flash-lite',fetchImpl=fetch}){
  const prompt=`You are the art director and animation director of a Unity 2D game asset production studio. Return a concrete production plan in JSON, no code. Exactly ${request.characterCount} distinct original characters, not more. Preserve the user's requested animations and powers. A character must have 1 to 8 animation clips and at most 4 powers. Every power must reference its own matching animationId. Include idle and walk if requested. Use lowercase ASCII hyphenated unique ids. Names, roles, synopsis and descriptions should be in Turkish; animation prompts in English describing 8 sequential BODY poses; for powers describe anticipation, a clear release pose with the casting hand or weapon extended away from the torso, and recovery. Power effects are NOT drawn into the poses: a separate engine layer renders them from each power's vfx design. ${VFX_GUIDE} Choose vfx colours that belong to the character palette and the power description. Respect coherent art direction, readable full body, separated limbs and game camera. Don't claim that generated assets are validated. ${request.reference?(request.referenceMode==='transform'?'The supplied image (it may be a photo, sketch, toy, pet or any artwork) is SOURCE MATERIAL for the FIRST character: transform it into an original game character that fits the story and the requested art style. Keep its most recognizable traits (silhouette, hair, colors, signature items, personality) and redesign everything else for the game world. Describe the transformed result in detail. Other characters must fit the same world.':'The supplied PNG is the identity reference for the FIRST character; describe its visible features and preserve them. Other characters must fit the same world.'):''}\nArt: ${STYLES[request.style]}. Camera: ${request.view}.\nGame: ${request.story}\nRequested animations: ${request.animations}\nRequested powers: ${request.powers||'No powers requested; do not add powers.'}`;
  const parts=[{text:prompt+'\nIMPORTANT JSON constraints: every character.palette is exactly FOUR strings in #RRGGBB hexadecimal format, never color names. Each animation loop is a JSON boolean. Each power animationId is an exact match to an animations[].id on that character. Keep descriptions under 2400 characters, prompts under 2000, power descriptions under 1000. Include all required arrays, even abilities: [] for characters without powers.'}];if(request.reference)parts.push({inlineData:{mimeType:'image/png',data:request.reference.split(',')[1]}});
  const strictSchema=structuredClone(schema),characterSchema=strictSchema.properties.characters;
  characterSchema.minItems=request.characterCount;characterSchema.maxItems=request.characterCount;
  characterSchema.items.properties.palette={type:'array',minItems:4,maxItems:4,items:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}};
  characterSchema.items.properties.animations.minItems=1;characterSchema.items.properties.animations.maxItems=8;
  characterSchema.items.properties.abilities.maxItems=4;
  const identifier={type:'string',pattern:'^[a-z][a-z0-9-]{0,39}$'};
  characterSchema.items.properties.id=identifier;
  characterSchema.items.properties.animations.items.properties.id=identifier;
  characterSchema.items.properties.abilities.items.properties.animationId=identifier;
  strictSchema.properties.title={type:'string',maxLength:100};strictSchema.properties.synopsis={type:'string',maxLength:2000};
  for(const [field,maxLength] of [['name',80],['role',150],['description',2400]])characterSchema.items.properties[field]={type:'string',maxLength};
  for(const [field,maxLength] of [['name',100],['prompt',2000]])characterSchema.items.properties.animations.items.properties[field]={type:'string',maxLength};
  for(const [field,maxLength] of [['name',100],['description',1000]])characterSchema.items.properties.abilities.items.properties[field]={type:'string',maxLength};
  const output=await geminiContent({apiKey,model,parts,fetchImpl,generationConfig:{maxOutputTokens:12000,responseMimeType:'application/json',responseJsonSchema:strictSchema}});
  const raw=output.filter(p=>p.text&&!p.thought).map(p=>p.text).join('').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let result;try{result=JSON.parse(raw);}catch{throw new HttpError(502,'Gemini geçerli bir proje planı döndürmedi. Metin isteği ücretlenmiş olabilir.');}
  try{return validateProjectPlan(result,request.characterCount);}catch(error){throw new HttpError(502,'Gemini planı doğrulanamadı: '+(error.status===400?error.message:'Beklenen plan yapısı eksik.')+' Otomatik tekrar yapılmadı.');}
}
export async function generateProjectSheet({character,animation,reference,style,view,model,apiKey,fetchImpl,resolution='2K'}){
  const power=character.abilities.find(a=>a.animationId===animation.id);
  const prompt=`Produce ONE complete animation sprite sheet of the SAME adult game character in the reference. Professional hand-painted game production art: precise anatomy, controlled material rendering, clean silhouette, consistent face and costume construction. Exactly 8 sequential frames in an exact 4-column by 2-row equal-cell grid, read left to right, top to bottom. Leave clear white space between neighbouring poses so each pose can be cut out automatically. Square image; each cell is a tall 1:2 portrait. NO gutters, borders, labels, text or numbers. Pure white background. Each cell contains exactly one full-body character with head, hands and feet entirely inside its own cell; generous padding. Same scale, costume, face and equipment in every cell. Keep the character centered and a consistent ground baseline at 90% of each cell height. No poses crossing cell boundaries. This is REAL pose drawing, not the same standing pose repeated.\nCharacter: ${character.name}, ${character.description}. Style: ${STYLES[style]}, camera: ${view}.\nAnimation: ${animation.name}. ${animation.prompt}\nIf this is WALK: pose 1 right-foot contact, 2 right-foot down and weight acceptance, 3 left leg passing, 4 right heel rising with left knee forward, 5 left-foot contact, 6 left-foot down, 7 right leg passing, 8 left heel rising. Alternate visible foot lift and ground contact. Opposite arm swings forward with each leading leg. Maintain pelvis width; hands and forearms are separate forms and never merge into the hip outline. Small natural pelvis rise/fall and shoulder counter-rotation. No permanently planted feet, no skating, no rubber limbs.\n${animation.loop?'Frame 8 must naturally lead back into frame 1.':'Frame 1 is anticipation, middle frames perform the action and last frames recover or settle.'}\n${power?`POWER CAST (${power.name}): draw ONLY the body performance, with big, readable, dynamic key poses (arms clearly raised, thrown and extended; not a small gesture). ${choreographyFor(power.vfx).prompt} The casting hand or weapon must be clearly separated from the body silhouette in the release frames. ABSOLUTELY NO magic effects, glow, light rays, projectiles, beams, particles, smoke, shields or auras: a separate transparent VFX layer is composited later by the game engine and any painted effect will break it. Keep the background pure white around the hands.`:'Draw no magic effects, glows or particles in this clip.'} Preserve image identity. Draw all eight complete poses.`;
  return geminiRaster({prompt,reference,model,apiKey,fetchImpl,imageSize:resolution,aspectRatio:'1:1'});
}
export function projectFiles(input,editor){
  const plan=validateProjectPlan(input.plan),characters=input.results;
  if(!Array.isArray(characters)||characters.length!==plan.characters.length)throw new HttpError(400,'Projedeki karakter çıktıları eksik.');
  const files={},root=`Assets/CharacterForge/Projects/${slugify(plan.title)}`;let total=0;
  const add=(path,data)=>{const png=decodePng(data);total+=png.bytes.length;if(total>120*1024*1024)throw new HttpError(413,'Proje paketi çok büyük.');files[path]=png.bytes;return png;};
  const manifest={schemaVersion:1,title:plan.title,synopsis:plan.synopsis,characters:[],quality:'requires-visual-review'};
  for(const [i,c] of plan.characters.entries()){
    const result=characters[i];if(result?.id!==c.id||!Array.isArray(result.clips)||result.clips.length!==c.animations.length)throw new HttpError(400,'Karakter veya animasyon sırası uyuşmuyor.');
    const folder=`${root}/${c.id}`;add(`${folder}/Character.png`,result.image);
    const meta={schemaVersion:1,name:c.name,style:input.style==='pixel'?'pixel':'painted',pixelsPerUnit:64,pivotX:.5,pivotY:.1,fps:8,abilities:c.abilities,clips:[]};
    for(const [j,a] of c.animations.entries()){
      const clip=result.clips[j];if(clip?.id!==a.id||!Array.isArray(clip.frames)||clip.frames.length!==8)throw new HttpError(400,'Sekiz animasyon karesi gerekli.');
      const sheet=add(`${folder}/Sheets/${a.id}.png`,clip.sheet);let dimensions;
      const frames=clip.frames.map((f,k)=>{const path=`Animations/${a.id}/Frame_${String(k).padStart(3,'0')}.png`,png=add(`${folder}/${path}`,f);if(!dimensions)dimensions=[png.width,png.height];if(png.width!==dimensions[0]||png.height!==dimensions[1])throw new HttpError(400,'Animasyon kare boyutları uyuşmuyor.');return path;});
      if(sheet.width!==dimensions[0]*4||sheet.height!==dimensions[1]*2)throw new HttpError(400,'Animasyon sheet ızgarası uyuşmuyor.');
      meta.clips.push({id:a.id,name:a.name,loop:a.loop,fps:clipFps(clip),frames,trigger:'Play_'+a.id.replace(/-/g,'_')});
    }
    files[`${folder}/project-character.json`]=JSON.stringify(meta,null,2);manifest.characters.push({id:c.id,name:c.name,role:c.role,description:c.description,palette:c.palette,metadata:`${c.id}/project-character.json`});
  }
  files[`${root}/project.json`]=JSON.stringify(manifest,null,2);
  files['Assets/CharacterForge/Editor/CharacterForgeProject.cs']=editor;
  files['README-PROJECT.txt']='CHARACTERFORGE GAME ASSET PROJECT\nCopy Assets into your Unity project. Let C# compile, then run Tools > CharacterForge > Build project characters. Every character receives its own sprite clips, Animator and prefab. Animator trigger names are listed in project-character.json. Power VFX are baked into the AI frames; gameplay damage, physics and cooldown controllers are not included. Inspect frame consistency, feet, anatomy, effects and transitions before selling. Unity Editor execution is not verified on the development host.\n';
  return files;
}
export function validateCastSheetRequest(input){
  const name=text(input?.name,80,'Karakter adı'),description=text(input?.description,2400,'Karakter betimlemesi');
  if(!Object.hasOwn(STYLES,input.style)||!['front','side','threequarter'].includes(input.view))throw new HttpError(400,'Tarz veya görünüm geçersiz.');
  decodePng(input.reference);const power=input.power||{};
  return {character:{name,description,abilities:[{name:text(power.name||'Güç',100,'Güç adı'),description:typeof power.description==='string'?power.description.slice(0,1000):'',animationId:'cast',vfx:normalizeVfx(power.vfx,power.vfx?.glow)}]},style:input.style,view:input.view,reference:input.reference};
}
export function castAnimation(character){const power=character.abilities[0];return {id:'cast',name:power.name,prompt:(power.description?'Power: '+power.description+' ':'')+'Eight sequential casting poses.',loop:false};}
