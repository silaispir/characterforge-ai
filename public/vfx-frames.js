// Composites the procedural VFX layer onto effect-free AI cast frames (browser only).
import {castAnchorFromMask,normalizeVfx,renderVfx} from './vfx.js';
export function powerForClip(character,clipId){return character?.abilities?.find(a=>a.animationId===clipId)||null;}
export function clipVfxSpec(character,clipId){const power=powerForClip(character,clipId);return power?normalizeVfx(power.vfx,character.palette?.[1]):null;}
function anchorOf(img){
  const scale=Math.min(1,160/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,w,h);
  const data=x.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3];
  const a=castAnchorFromMask(mask,w,h);if(!a)return null;const k=1/scale;
  const sides={};for(const f of [1,-1])sides[f]={reach:a.sides[f].reach*k,x:a.sides[f].x*k,y:a.sides[f].y*k};
  return {...a,sides,hand:{x:a.hand.x*k,y:a.hand.y*k},body:{x:a.body.x*k,y:a.body.y*k},ground:a.ground*k,height:a.height*k,reach:Math.abs(a.hand.x-a.body.x)*k};
}
// One stable launch point per clip avoids jitter. It is the side that GROWS most relative
// to the first frame (the arm/weapon being thrown out), so static capes or hats do not win.
export function clipAnchors(images){
  const all=images.map(anchorOf),found=all.filter(Boolean);if(!found.length)return null;
  const first=all[0]||found[0];let pick=null;
  for(const a of found)for(const f of [1,-1]){const gain=a.sides[f].reach-first.sides[f].reach;if(!pick||gain>pick.gain)pick={gain,facing:f,side:a.sides[f]};}
  if(!pick||pick.gain<first.height*.04){const launch=found.reduce((a,b)=>b.reach>a.reach?b:a);pick={facing:launch.facing,side:{x:launch.hand.x,y:launch.hand.y}};}
  const hand={x:pick.side.x-pick.facing*first.height*.015,y:pick.side.y};
  return {hand,facing:pick.facing,body:first.body,ground:first.ground,height:Math.max(...found.map(a=>a.height))};
}
export function composeVfxClip(images,spec,{seed=11}={}){
  const anchors=clipAnchors(images),n=images.length,composite=[],layer=[];
  for(const [i,img] of images.entries()){
    const phase=n>1?i/(n-1):.5,make=()=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;return c;};
    const fx=make();renderVfx(fx.getContext('2d'),spec,phase,anchors,{tint:false,seed});layer.push(fx);
    const out=make(),ctx=out.getContext('2d');ctx.drawImage(img,0,0);renderVfx(ctx,spec,phase,anchors,{tint:true,seed});composite.push(out);
  }
  return {composite,layer,anchors};
}
