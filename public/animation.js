// Deterministic cutout motion. These regions are a user-adjusted rig, not AI poses.
export const CLIPS = ['idle','walk','jump','cast'];
export const DEFAULT_RIG = {head:0.27,hip:0.61,arms:0.23};
export function rigRegions(bounds, rig=DEFAULT_RIG) {
  const {x,y,width:w,height:h}=bounds, head=y+h*rig.head, hip=y+h*rig.hip;
  const left=x+w*rig.arms,right=x+w*(1-rig.arms),middle=x+w/2,knee=(hip+y+h)/2;
  return {head:{x,y,width:w,height:head-y},body:{x:left,y:head,width:right-left,height:hip-head},
    leftArm:{x,y:head,width:left-x,height:hip-head},rightArm:{x:right,y:head,width:x+w-right,height:hip-head},
    leftLeg:{x,y:hip,width:middle-x,height:knee-hip},rightLeg:{x:middle,y:hip,width:x+w-middle,height:knee-hip},
    leftShin:{x,y:knee,width:middle-x,height:y+h-knee},rightShin:{x:middle,y:knee,width:x+w-middle,height:y+h-knee}};
}
export function motion(clip, phase, amount=0.65) {
  const t=Math.max(0,Math.min(1,phase)),s=Math.sin(t*Math.PI*2),c=Math.cos(t*Math.PI*2),a=amount;
  if(clip==='walk')return {y:-Math.abs(s)*.018*a,lean:.025*s*a,head:-.025*s*a,leftArm:-.4*s*a,rightArm:.4*s*a,leftLeg:.45*s*a,rightLeg:-.45*s*a,leftShin:Math.max(0,-s)*.6*a,rightShin:Math.max(0,s)*.6*a};
  if(clip==='jump'){const lift=Math.sin(Math.PI*t),bend=Math.sin(Math.PI*t)**2;return {y:-.13*lift*a,lean:0,head:0,leftArm:.55*lift*a,rightArm:-.55*lift*a,leftLeg:-.22*bend*a,rightLeg:.22*bend*a,leftShin:.48*bend*a,rightShin:-.48*bend*a};}
  return {y:-.006*(1-c)*a,lean:.012*s*a,head:-.018*s*a,leftArm:.035*s*a,rightArm:-.035*s*a,leftLeg:0,rightLeg:0,leftShin:0,rightShin:0};
}
export function framePlan(count=8,size=256) {
  const layout=atlasLayout(count,size);
  return CLIPS.map((id,row)=>({id,loop:id==='idle'||id==='walk',frames:Array.from({length:count},(_,index)=>({index,x:index%layout.columns*size,y:(row*layout.rowsPerClip+Math.floor(index/layout.columns))*size,width:size,height:size,phase:index/((id==='jump'||id==='cast')?count-1:count)}))}));
}
// The atlas is at most 4096 px wide; 24/30 frames of 512 px make it 6144/8192 px tall (frames ship as separate PNGs too).
export const FRAME_COUNTS=[4,6,8,12,16,24,30],MAX_ATLAS=4096,MAX_ATLAS_HEIGHT=8192;
export const frameCountAllowed=count=>FRAME_COUNTS.includes(count);
export function atlasLayout(count,size,clipCount=CLIPS.length){const columns=Math.min(count,Math.floor(MAX_ATLAS/size)),rowsPerClip=Math.ceil(count/columns);return {columns,rowsPerClip,width:columns*size,height:rowsPerClip*clipCount*size};}
export { renderMeshFrame as renderFrame } from './mesh.js';
