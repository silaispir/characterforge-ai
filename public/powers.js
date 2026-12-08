import {PRESETS,normalizeVfx,renderVfx} from './vfx.js';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const POWER_NAMES={luna:'Anı Damlası',sera:'Yankı Oku',aras:'Zaman Kalkanı',veyra:'Tutulma'};
export const POWER_COLORS={luna:'#71e1d2',sera:'#9be38c',aras:'#e8bd74',veyra:'#b49aef'};
export function powerTiming(phase){const p=Math.max(0,Math.min(1,phase));return {charge:smooth(.06,.32,p)*(1-smooth(.72,.96,p)),release:smooth(.38,.46,p)*(1-smooth(.78,.94,p)),travel:smooth(.42,.82,p)};}
export function powerSpec(profile){
  const preset=PRESETS[profile?.type]||PRESETS.luna,color=/^#[0-9a-f]{6}$/i.test(profile?.color||'')?profile.color:preset.glow;
  if(profile?.vfx)return normalizeVfx({...profile.vfx,glow:profile.vfx.glow||color},color);
  return normalizeVfx({...preset,glow:color},color);
}
// anchors from the mesh/cutout renderers: {hands:[left,right], flip}. The lead (right) hand casts.
export function renderPower(canvas,profile,phase,anchors){
  if(profile?.enabled===false)return;
  const size=canvas.width,raw=anchors?.hands?.[1]||{x:size*.65,y:size*.43},lead=anchors?.hands?anchors.hands.reduce((a,b)=>(anchors.flip?b.x<a.x:b.x>a.x)?b:a,raw):raw;
  const facing=anchors?.flip?-1:1,height=anchors?.height||size*.68;
  renderVfx(canvas.getContext('2d'),powerSpec(profile),phase,{hand:lead,facing,body:{x:size*.5,y:size*.84-height*.55},ground:size*.84,height},{seed:7});
}
