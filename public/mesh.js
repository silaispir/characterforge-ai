// A continuous textured mesh: shared vertices prevent gaps between body regions.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const rotate=(p,o,a)=>({x:o.x+(p.x-o.x)*Math.cos(a)-(p.y-o.y)*Math.sin(a),y:o.y+(p.x-o.x)*Math.sin(a)+(p.y-o.y)*Math.cos(a)});
export function solveTwoBone(root,target,upper,lower,direction=1){
  const dx=target.x-root.x,dy=target.y-root.y,raw=Math.hypot(dx,dy),d=Math.max(1e-8,Math.min(raw,upper+lower));
  const ux=raw>1e-8?dx/raw:0,uy=raw>1e-8?dy/raw:1;
  const along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return {joint:{x:root.x+ux*along-uy*height*direction,y:root.y+uy*along+ux*height*direction},end:{x:root.x+ux*d,y:root.y+uy*d}};
}
function bone(a,b,c,d){const x=b.x-a.x,y=b.y-a.y,u=d.x-c.x,v=d.y-c.y,len=x*x+y*y,co=(u*x+v*y)/len,si=(v*x-u*y)/len;return [co,si,-si,co,c.x-co*a.x+si*a.y,c.y-si*a.x-co*a.y];}
function apply(m,p){return {x:m[0]*p.x+m[2]*p.y+m[4],y:m[1]*p.x+m[3]*p.y+m[5]};}
function projectedLeg(a,b,c,d){
  const length=b.y-a.y,sy=(d.y-c.y)/length,shear=(d.x-c.x)/length;
  return [1,0,shear,sy,c.x-a.x-shear*a.y,c.y-sy*a.y];
}
export function pelvisProtection(x,y,rig){return smooth(.20,.28,x)*(1-smooth(.72,.80,x))*smooth(rig.hip-.15,rig.hip-.07,y)*(1-smooth(rig.hip+.09,rig.hip+.18,y));}
export function skinWeights(x,y,rig){
  const legs=smooth(rig.hip-.035,rig.hip+.1,y)*smooth(.08,.3,x)*(1-smooth(.7,.92,x)),head=(1-smooth(rig.head-.025,rig.head+.065,y))*(1-legs),upper=Math.max(0,1-legs-head);
  const armHeight=1-smooth(rig.hip-.02,rig.hip+.18,y);
  const armProgress=smooth(rig.head+.025,rig.hip-.04,y),edge=mix(rig.arms+.09,Math.min(.20,rig.arms-.035),armProgress);
  const outside=mix(Math.max(0,rig.arms-.13),-.04,armProgress);
  const leftArm=upper*armHeight*smooth(outside-.05,outside+.035,x)*(1-smooth(edge-.035,edge+.025,x)),rightArm=upper*armHeight*smooth(1-edge-.025,1-edge+.035,x)*(1-smooth(1-outside-.035,1-outside+.05,x));
  const lowerArm=smooth(rig.head+(rig.hip-rig.head)*.38,rig.head+(rig.hip-rig.head)*.68,y);
  const split=mix(.065,.008,smooth(rig.hip+.04,rig.hip+.18,y));
  const right=smooth(.5-split,.5+split,x),shin=smooth((1+rig.hip)/2-.09,(1+rig.hip)/2+.09,y);
  const weights=[head,Math.max(0,upper-leftArm-rightArm),leftArm*(1-lowerArm),leftArm*lowerArm,rightArm*(1-lowerArm),rightArm*lowerArm,legs*(1-right)*(1-shin),legs*(1-right)*shin,legs*right*(1-shin),legs*right*shin],lock=pelvisProtection(x,y,rig);
  return weights.map((w,i)=>w*(1-lock)+(i===1?lock:0));
}
export function walkFoot(side,phase,amount,stride=0.9){
  const p=((phase+(side?0.5:0))%1+1)%1,a=amount*stride;
  const stance=p<.6,q=stance?p/.6:(p-.6)/.4,depth=stance?1-2*q:-Math.cos(Math.PI*q);
  const clearance=stance?.003*Math.sin(Math.PI*q):.095*Math.sin(Math.PI*q)**2;
  return {x:(side?1:-1)*.008*Math.sin(p*Math.PI*2)*a,lift:(clearance-.016*depth)*a,contact:stance};
}
// Cast choreography per power style. Arm angles raise the arm outward/up from the shoulder
// (side 1 = lead/casting arm). A continuous single-image mesh folds above ~0.13 rad, so
// those arms are clamped; layered cutouts (separate limb layers) get the full motion.
export const CAST_STYLES=['throw','draw','push','guard','slam','raise','powerup'];
export function castPose(style,t,a,layered=false){
  const antic=smooth(0,.3,t)*(1-smooth(.34,.44,t)),release=smooth(.34,.46,t)*(1-smooth(.7,.97,t)),hold=smooth(.34,.46,t)*(1-smooth(.75,.95,t)),recoil=Math.exp(-(((t-.47)/.05)**2)),shake=Math.sin(t*90);
  let rootX=0,rootY=0,lean=0,reach=[0,0];
  if(style==='draw'){const draw=smooth(.05,.36,t)*(1-smooth(.42,.6,t));rootX=-.008*(draw+hold*.5);rootY=.01*hold;lean=-.04*draw+.02*recoil;reach=[.6*draw+.2*hold,1.45*(draw+hold>0?Math.max(draw,hold):0)];}
  else if(style==='push'){rootX=-.006*antic+.006*hold+.0015*shake*hold;rootY=.016*antic+.024*hold;lean=-.025*antic+.05*hold;reach=[-.2*antic+1.3*hold,-.2*antic+1.35*hold];}
  else if(style==='guard'){rootY=.012*antic+.03*hold;lean=.03*hold;reach=[.25*antic+1.2*hold,.5*antic+1.9*hold];}
  else if(style==='slam'){const rise=smooth(.12,.3,t)*(1-smooth(.36,.42,t)),slam=smooth(.38,.44,t)*(1-smooth(.7,.95,t));rootY=.02*antic*(1-rise)-.07*rise+.04*slam;lean=.025*slam;reach=[2.6*rise+.9*slam,2.6*rise+.9*slam];}
  else if(style==='raise'){const up=smooth(.04,.34,t)*(1-smooth(.5,.62,t)),hurl=smooth(.48,.58,t)*(1-smooth(.75,.95,t));rootY=-.016*up+.01*hurl;lean=-.03*up+.04*hurl;reach=[2.7*up+1.2*hurl,2.7*up+1.3*hurl];}
  else if(style==='powerup'){const crouch=smooth(.05,.32,t)*(1-smooth(.36,.44,t));rootY=.035*crouch-.012*hold;rootX=.003*shake*hold;lean=-.02*hold;reach=[-.12*crouch+.7*hold,-.12*crouch+.7*hold];}
  else if(style==='strike'){rootX=-.004*antic+.008*release;rootY=.01*antic;lean=-.03*antic+.05*release;reach=[.2*antic+.3*release,2.9*antic+1.5*release-.1*recoil];}
  else{rootX=-.006*antic+.008*release;rootY=.022*antic-.008*release+.006*recoil;lean=-.035*antic+.06*release-.015*recoil;reach=[.06*antic+.25*release,2.4*antic+1.4*release-.15*recoil];}
  reach=reach.map(v=>v*(layered?Math.min(1,a/.55):a));
  if(!layered)reach=reach.map((v,i)=>Math.max(-.143,Math.min(i?.13:.065,v)));
  return {rootX:rootX*a,rootY:rootY*a,lean:lean*a,reach};
}
// Plays Gemini-designed keyframes (see normalizeMotion in vfx.js) with eased interpolation.
export function motionPose(motion,t,a,layered=false){
  const keys=motion.keys;let i=0;while(i<keys.length-2&&t>keys[i+1].t)i++;
  const k0=keys[i],k1=keys[i+1],u=k1.t>k0.t?smooth(0,1,(t-k0.t)/(k1.t-k0.t)):0,v=f=>mix(k0[f]??0,k1[f]??0,u),rad=Math.PI/180;
  const scale=layered?Math.min(1,a/.55):a;
  let reach=[v('offShoulder')*rad*scale*(v('offShoulder')<100?.45:1),v('leadShoulder')*rad*scale],bend=[v('offElbow')*rad*scale,v('leadElbow')*rad*scale];
  if(!layered){reach=reach.map((r,i)=>Math.max(-.143,Math.min(i?.13:.065,r)));bend=bend.map(b=>Math.min(.1,b));}
  return {rootX:.012*v('step')*a,rootY:.03*v('crouch')*a,lean:v('lean')*rad*.6*a,reach,bend};
}
export function poseMatrices(clip,phase,amount,rig,stride=0.9,{castStyle='throw',layered=false,motion=null}={}){
  const t=Math.max(0,Math.min(1,phase)),s=Math.sin(t*Math.PI*2),c=Math.cos(t*Math.PI*2),a=amount;
  const center={x:.5,y:rig.hip};let rootX=.0015*s*a,rootY=.003*(1-c)*a,lean=.008*s*a,arm=.018*s*a,lift=0,crouch=0;
  let reach=[0,0],bend=[0,0],absolute=false;
  // Angle of the painted arm away from straight down; motion keyframes are absolute, so subtract it.
  const rest=Math.atan2(rig.arms*.65+.04,Math.max(.05,rig.hip-rig.head-.05)),toRotation=th=>th-rest*Math.max(0,Math.min(1,th/(Math.PI/2)));
  if(clip==='walk'){rootX=.005*s*a;rootY=.004*(1-Math.cos(t*Math.PI*4))*a;lean=.008*s*a;arm=.11*s*a;}
  if(clip==='cast'){
    const p=motion?.keys?motionPose(motion,t,a,layered):castPose(castStyle,t,a,layered);rootX=p.rootX;rootY=p.rootY;lean=p.lean;arm=0;reach=p.reach;bend=p.bend||bend;absolute=!!p.bend;
  }
  if(clip==='jump'){
    const ease=x=>x*x*(3-2*x);
    rootX=0;lean=0;
    if(t<.18)crouch=.028*ease(t/.18);
    else if(t<.4)crouch=mix(.028,-.12,ease((t-.18)/.22));
    else if(t<.7)crouch=mix(-.12,-.09,ease((t-.4)/.3));
    else if(t<.88)crouch=mix(-.09,.022,ease((t-.7)/.18));
    else crouch=.022*(1-ease((t-.88)/.12));
    rootY=crouch*a;lift=Math.max(0,-rootY);arm=-.2*Math.sin(Math.PI*t)*a;
  }
  const body=[Math.cos(lean),Math.sin(lean),-Math.sin(lean),Math.cos(lean),0,0];
  body[4]=center.x+rootX-body[0]*center.x-body[2]*center.y;body[5]=center.y+rootY-body[1]*center.x-body[3]*center.y;
  const neck={x:.5,y:rig.head+.03},headEnd={x:.5,y:rig.head-.1},n=apply(body,neck),head=bone(neck,headEnd,n,rotate(apply(body,headEnd),n,-lean*.6));
  const matrices=[head,body],feet=[],hands=[];
  const armAngle=[0,1].map(i=>absolute?reach[i]:reach[i]+rest),armRot=[0,1].map(i=>absolute?toRotation(reach[i]):reach[i]);
  for(const side of [0,1]){
    const mirror=x=>side?1-x:x;
    const shoulder={x:mirror(rig.arms+.04),y:rig.head+.035},elbow={x:mirror(rig.arms*.63),y:(rig.head+rig.hip)/2},wrist={x:mirror(rig.arms*.35),y:rig.hip-.015};
    // The elbow folds toward the body midline: behind the head when the arm is raised, across the waist when low.
    const swing=(side?-1:1)*(arm+armRot[side]),sh=apply(body,shoulder),el=rotate(apply(body,elbow),sh,swing),hand=rotate(rotate(apply(body,wrist),sh,swing),el,(side?1:-1)*(Math.abs(arm)*.18)+(side?-1:1)*bend[side]*Math.max(-1,Math.min(1,(armAngle[side]-Math.PI/2)/.7)));
    matrices.push(bone(shoulder,elbow,sh,el),bone(elbow,wrist,el,hand));
    hands.push(hand);
  }
  for(const side of [0,1]){
    const hip={x:side?.63:.37,y:rig.hip},knee={x:hip.x,y:(1+rig.hip)/2},foot={x:hip.x,y:1},h=apply(body,hip);
    const step=clip==='walk'?walkFoot(side,t,a,stride):{x:0,lift:0};
    const target={x:foot.x+step.x,y:1-step.lift-lift};
    // In a front view the bent knee projects toward the camera, shortening the
    // painted leg. A large lateral IK bend would stretch neighbouring textures.
    // Crouches and landings keep the leg in the picture plane: the knee goes toward the camera, so the
    // painted leg only shortens, with a slight outward bow. A full lateral IK bend bows the legs into an O.
    const reachable=solveTwoBone(h,target,knee.y-hip.y,1-knee.y,side?-1:1),mid={x:mix(h.x,reachable.end.x,.5),y:mix(h.y,reachable.end.y,.5)};
    const ik=clip==='walk'?{joint:{x:mix(h.x,target.x,.5),y:mix(h.y,target.y,.5)},end:target}:{joint:{x:mix(mid.x,reachable.joint.x,.15),y:mid.y},end:reachable.end};
    matrices.push(projectedLeg(hip,knee,h,ik.joint),projectedLeg(knee,foot,ik.joint,ik.end));feet.push(ik.end);
  }
  return {matrices,feet,hands,armsBehind:[0,1].map(i=>clip==='cast'&&absolute&&(armAngle[i]>2.4||(armAngle[i]>2.1&&bend[i]>1.1)))};
}
export function deformPoint(x,y,weights,matrices){let px=0,py=0;for(let i=0;i<weights.length;i++){const m=matrices[i],w=weights[i];px+=w*(m[0]*x+m[2]*y+m[4]);py+=w*(m[1]*x+m[3]*y+m[5]);}return {x:px,y:py};}

// Splits a single painted image into an arm layer and a body layer for casting.
// Arm pixels come from the rig's arm weights. Where an arm covered the cape/torso (opaque pixels
// continue past it), the hole is filled by blending the colours on either side; where the arm
// was the outer edge of the silhouette, the hole stays transparent.
export function splitArmPixels(data,width,height,bounds,rig,threshold=.45){
  const body=new Uint8ClampedArray(data),arm=new Uint8ClampedArray(data.length),isArm=new Uint8Array(width*height);
  const {x:bx,y:by,width:bw,height:bh}=bounds;
  for(let y=Math.max(0,Math.floor(by));y<Math.min(height,Math.ceil(by+bh));y++)for(let x=Math.max(0,Math.floor(bx));x<Math.min(width,Math.ceil(bx+bw));x++){
    const i=y*width+x;if(data[i*4+3]<8)continue;const w=skinWeights((x-bx)/bw,(y-by)/bh,rig);if(w[2]+w[3]+w[4]+w[5]>threshold)isArm[i]=1;}
  // Keep only the largest connected arm region per side: stray cape/hair fragments stay on the body.
  const label=new Int32Array(width*height),sizes=[0],sideOf=[0];let next=1;
  for(let start=0;start<isArm.length;start++){if(!isArm[start]||label[start])continue;const stack=[start];label[start]=next;let n=0,sx=0;
    while(stack.length){const i=stack.pop(),x=i%width,y=(i-x)/width;n++;sx+=x;for(const j of [x>0?i-1:-1,x<width-1?i+1:-1,y>0?i-width:-1,y<height-1?i+width:-1])if(j>=0&&isArm[j]&&!label[j]){label[j]=next;stack.push(j);}}
    sizes.push(n);sideOf.push(sx/n<bx+bw/2?0:1);next++;}
  const keep=[0,0];for(let k=1;k<next;k++){const side=sideOf[k];if(!keep[side]||sizes[k]>sizes[keep[side]])keep[side]=k;}
  for(let i=0;i<isArm.length;i++)if(isArm[i]&&label[i]!==keep[0]&&label[i]!==keep[1])isArm[i]=0;
  for(let i=0;i<isArm.length;i++)if(isArm[i]){arm.set(data.subarray(i*4,i*4+4),i*4);}
  const cx=bx+bw/2;
  for(let y=0;y<height;y++){let x=0;while(x<width){if(!isArm[y*width+x]){x++;continue;}let end=x;while(end+1<width&&isArm[y*width+end+1])end++;
      const left=x-1,right=end+1,innerIsLeft=(x+end)/2>cx,inner=innerIsLeft?left:right,outer=innerIsLeft?right:left,ok=p=>p>=0&&p<width;
      const pi=ok(inner)?(y*width+inner)*4:-1,po=ok(outer)?(y*width+outer)*4:-1,covered=po>=0&&data[po+3]>128&&pi>=0&&data[pi+3]>128;
      for(let k=x;k<=end;k++){const o=(y*width+k)*4;if(covered){const t=(k-x+1)/(end-x+2),a=innerIsLeft?t:1-t;for(let c=0;c<4;c++)body[o+c]=data[pi+c]*(1-a)+data[po+c]*a;}else body[o+3]=0;}
      x=end+1;}}
  return {body,arm};
}
// Arm texels must move rigidly with the arm bones: drop torso/head/leg influence and
// renormalize; vertices without arm weight follow the upper arm on their side.
export function armOnlyWeights(p){
  if(p.armOnly)return p.armOnly;const w=p.w,out=new Array(w.length).fill(0),sum=w[2]+w[3]+w[4]+w[5];
  if(sum<1e-3)out[p.x<.5?2:4]=1;else for(const i of [2,3,4,5])out[i]=w[i]/sum;
  return p.armOnly=out;
}
let renderer;
function createRenderer(){
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
  if(!gl)return null;
  function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error('Animation shader failed');return s;}
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 position; attribute vec2 uv; attribute float arm; varying vec2 tex; varying float m; void main(){gl_Position=vec4(position,0.,1.);tex=uv;m=arm;}'));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float; uniform sampler2D image; uniform float mode; varying vec2 tex; varying float m; void main(){float a=smoothstep(.38,.62,m);float k=mode<.5?1.:(mode<1.5?1.-a:a);gl_FragColor=texture2D(image,tex)*k;}'));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Animation program failed');gl.useProgram(program);
  const pos=gl.createBuffer(),uv=gl.createBuffer(),arm=gl.createBuffer(),index=gl.createBuffer(),texture=gl.createTexture();
  for(const [name,buffer,n] of [['position',pos,2],['uv',uv,2],['arm',arm,1]]){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0);}
  const mode=gl.getUniformLocation(program,'mode');
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.disable(gl.DEPTH_TEST);
  const cols=36,rows=60,indices=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*(cols+1)+x;indices.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1);}
  // Per-side index buffers (columns left/right of the rig midline) let one arm go behind the body.
  const halves=[0,1].map(side=>{const list=[];for(let y=0;y<rows;y++)for(let x=side?cols/2:0;x<(side?cols:cols/2);x++){const i=y*(cols+1)+x;list.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1);}const buf=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buf);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(list),gl.STATIC_DRAW);return {buf,count:list.length};});
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  return {canvas,gl,pos,uv,arm,mode,texture,index,halves,bodyTexture:gl.createTexture(),armTexture:gl.createTexture(),splitKey:null,cols,rows,indexCount:indices.length,image:null,key:null,vertices:null};
}
export function renderMeshFrame(target,image,bounds,settings,clip,phase,{flip=false,pixel=false,guides=false}={}){
  if(renderer===undefined)renderer=createRenderer();
  const size=target.width,ctx=target.getContext('2d');ctx.clearRect(0,0,size,size);
  if(!renderer||renderer.gl.isContextLost()){ctx.drawImage(image,0,0,size,size);target.dataset.renderer='unavailable';return;}
  target.dataset.renderer='mesh';const r=renderer,{gl}=r,rig=settings.rig;
  if(r.image!==image){gl.bindTexture(gl.TEXTURE_2D,r.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);r.image=image;r.key=null;}
  const key=JSON.stringify([bounds,rig]);
  if(r.key!==key){r.key=key;r.vertices=[];const coords=[];for(let y=0;y<=r.rows;y++)for(let x=0;x<=r.cols;x++){const u=x/r.cols,v=y/r.rows;r.vertices.push({x:u,y:v,w:skinWeights(u,v,rig)});coords.push((bounds.x+u*bounds.width)/image.width,(bounds.y+v*bounds.height)/image.height);}gl.bindBuffer(gl.ARRAY_BUFFER,r.uv);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(coords),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,r.arm);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(r.vertices.map(p=>p.w[2]+p.w[3]+p.w[4]+p.w[5])),gl.STATIC_DRAW);}
  const layeredArms=clip==='cast'&&settings.armLayer!==false,opts={castStyle:settings.castStyle,motion:settings.castMotion||null},pose=poseMatrices(clip,phase,settings.amount,rig,settings.stride??0.9,opts),armPose=layeredArms?poseMatrices(clip,phase,settings.amount,rig,settings.stride??0.9,{...opts,layered:true}):null,scale=Math.min(size*.65/bounds.width,size*.72/bounds.height),w=bounds.width*scale,h=bounds.height*scale;
  const place=list=>{const out=new Float32Array(list.length*2);list.forEach((p,i)=>{let x=size*.5+(p.x-.5)*w;const y=size*.84+(p.y-1)*h;if(flip)x=size-x;out[i*2]=x/size*2-1;out[i*2+1]=1-y/size*2;});return out;};
  const points=r.vertices.map(p=>deformPoint(p.x,p.y,p.w,pose.matrices)),positions=place(points);
  if(r.canvas.width!==size){r.canvas.width=r.canvas.height=size;gl.viewport(0,0,size,size);}
  gl.bindTexture(gl.TEXTURE_2D,r.texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pixel?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,pixel?gl.NEAREST:gl.LINEAR);
  if(layeredArms){const splitKey=JSON.stringify([bounds,rig]);if(r.splitImage!==image||r.splitKey!==splitKey){const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0);const src=x.getImageData(0,0,c.width,c.height),parts=splitArmPixels(src.data,c.width,c.height,bounds,rig);
      for(const [tex,pixels] of [[r.bodyTexture,parts.body],[r.armTexture,parts.arm]]){gl.bindTexture(gl.TEXTURE_2D,tex);for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,new ImageData(pixels,c.width,c.height));}
      r.splitImage=image;r.splitKey=splitKey;}
    for(const tex of [r.bodyTexture,r.armTexture]){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pixel?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,pixel?gl.NEAREST:gl.LINEAR);}}
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(r.mode,0);gl.bindBuffer(gl.ARRAY_BUFFER,r.pos);
  const drawBody=()=>{if(layeredArms)gl.bindTexture(gl.TEXTURE_2D,r.bodyTexture);gl.bufferData(gl.ARRAY_BUFFER,positions,gl.DYNAMIC_DRAW);gl.drawElements(gl.TRIANGLES,r.indexCount,gl.UNSIGNED_SHORT,0);};
  const drawArms=half=>{gl.bindTexture(gl.TEXTURE_2D,r.armTexture);gl.bufferData(gl.ARRAY_BUFFER,place(r.vertices.map(p=>deformPoint(p.x,p.y,armOnlyWeights(p),armPose.matrices))),gl.DYNAMIC_DRAW);if(half==null)gl.drawElements(gl.TRIANGLES,r.indexCount,gl.UNSIGNED_SHORT,0);else{gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,r.halves[half].buf);gl.drawElements(gl.TRIANGLES,r.halves[half].count,gl.UNSIGNED_SHORT,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,r.index);}};
  // A wound-up lead arm (hand folded behind the head) is drawn behind the body, like a real 2D cut-out; the other arm stays in front.
  const behind=layeredArms?armPose.armsBehind:[false,false];
  if(behind[0]||behind[1]){for(const i of [0,1])if(behind[i])drawArms(i);drawBody();for(const i of [0,1])if(!behind[i])drawArms(i);}else{drawBody();if(layeredArms)drawArms();}ctx.drawImage(r.canvas,0,0);ctx.imageSmoothingEnabled=!pixel;
  if(guides){ctx.strokeStyle='#caff7970';ctx.lineWidth=.6;ctx.beginPath();for(let y=0;y<=r.rows;y+=4)for(let x=0;x<=r.cols;x++){const i=y*(r.cols+1)+x,p=points[i];let px=size*.5+(p.x-.5)*w;if(flip)px=size-px;const py=size*.84+(p.y-1)*h;if(x===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}for(let x=0;x<=r.cols;x+=3)for(let y=0;y<=r.rows;y++){const p=points[y*(r.cols+1)+x];let px=size*.5+(p.x-.5)*w;if(flip)px=size-px;const py=size*.84+(p.y-1)*h;if(y===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.stroke();}
  return {flip,height:h,hands:(armPose||pose).hands.map((p,side)=>armPose?.armsBehind?.[side]?{...p,y:Math.min(p.y,-.06)}:p).map(p=>({x:flip?size-(size*.5+(p.x-.5)*w):size*.5+(p.x-.5)*w,y:size*.84+(p.y-1)*h}))};
}
