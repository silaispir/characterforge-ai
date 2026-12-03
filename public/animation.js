// Deterministic cutout motion. These regions are a user-adjusted rig, not AI poses.
export const CLIPS = ['idle','walk','jump'];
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
  return CLIPS.map((id,row)=>({id,loop:id!=='jump',frames:Array.from({length:count},(_,index)=>({index,x:index*size,y:row*size,width:size,height:size,phase:index/(id==='jump'?count-1:count)}))}));
}
export function renderFrame(target,image,bounds,settings,clip,phase,{flip=false,pixel=false,guides=false}={}) {
  const size=target.width,c=target.getContext('2d'),r=rigRegions(bounds,settings.rig),m=motion(clip,phase,settings.amount);
  c.clearRect(0,0,size,size);c.imageSmoothingEnabled=!pixel;
  // Fixed framing for every pose and clip, with headroom for raised limbs/jumps.
  const scale=Math.min(size*.58/bounds.width,size*.62/bounds.height);
  c.save();if(flip){c.translate(size,0);c.scale(-1,1);}c.translate(size*.5,size*.8+m.y*size);c.scale(scale,scale);c.translate(-bounds.x-bounds.width/2,-bounds.y-bounds.height);
  const part=(rect)=>c.drawImage(image,rect.x,rect.y,rect.width,rect.height,rect.x,rect.y,rect.width,rect.height);
  const rotate=(x,y,angle,draw)=>{c.save();c.translate(x,y);c.rotate(angle);c.translate(-x,-y);draw();c.restore();};
  const hipY=r.leftLeg.y,center=bounds.x+bounds.width/2;
  rotate(center,hipY,m.lean,()=>{
    for(const side of ['left','right']){
      const thigh=r[side+'Leg'],shin=r[side+'Shin'],px=thigh.x+thigh.width/2;
      rotate(px,hipY,m[side+'Leg'],()=>{part(thigh);rotate(px,shin.y,m[side+'Shin'],()=>part(shin));});
    }
    part(r.body);
    for(const side of ['left','right']){const arm=r[side+'Arm'];rotate(side==='left'?arm.x+arm.width:arm.x,arm.y,m[side+'Arm'],()=>part(arm));}
    rotate(center,r.body.y,m.head,()=>part(r.head));
  });
  if(guides){c.strokeStyle='#caff79';c.lineWidth=1.5/scale;c.setLineDash([4/scale,3/scale]);for(const p of Object.values(r))c.strokeRect(p.x,p.y,p.width,p.height);}
  c.restore();
}
