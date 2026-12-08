import {poseMatrices} from './mesh.js';
// One affine transform per visible part. The pelvis never shares hand weights.
export function renderCutoutFrame(canvas,cutout,settings,clip,phase,{flip=false,pixel=false,guides=false}={}){
  const c=canvas.getContext('2d'),size=canvas.width,[bx,by,x1,y1]=cutout.bounds,bw=x1-bx,bh=y1-by;
  const scale=Math.min(size*.65/bw,size*.72/bh),w=bw*scale,h=bh*scale;
  const pose=poseMatrices(clip,phase,settings.amount,settings.rig,settings.stride??.9,{castStyle:settings.castStyle,motion:settings.castMotion||null,layered:true});
  c.clearRect(0,0,size,size);c.imageSmoothingEnabled=!pixel;
  // Legs and arms behind the torso; body silhouette remains a rigid layer.
  const order=[8,9,6,7,4,5,2,3,1,0];
  for(const bone of order){const layer=cutout.layers.find(l=>l.bone===bone);if(!layer)continue;const m=pose.matrices[bone];
    c.save();if(flip){c.translate(size,0);c.scale(-1,1);}
    c.transform(w*m[0]/bw,h*m[1]/bw,w*m[2]/bh,h*m[3]/bh,
      size*.5+w*(m[4]-.5-m[0]*bx/bw-m[2]*by/bh),size*.84+h*(m[5]-1-m[1]*bx/bw-m[3]*by/bh));
    c.drawImage(layer.image,layer.rect[0],layer.rect[1]);c.restore();
  }
  if(guides){c.fillStyle='#caff79';for(const layer of cutout.layers){let x=size*.5+(layer.pivot[0]-bx-bw*.5)*scale;if(flip)x=size-x;const y=size*.84+(layer.pivot[1]-y1)*scale;c.beginPath();c.arc(x,y,2,0,Math.PI*2);c.fill();}}
  canvas.dataset.renderer='layered-cutout';
  return {flip,height:h,hands:pose.hands.map(p=>({x:flip?size-(size*.5+(p.x-.5)*w):size*.5+(p.x-.5)*w,y:size*.84+(p.y-1)*h}))};
}
