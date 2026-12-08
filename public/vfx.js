// Layered, deterministic power VFX. The same spec drives the atelier preview,
// the project previews, exported frames and the separate transparent VFX layer.
// Pure helpers (normalizeVfx, vfxTimeline, castAnchorFromMask) run in Node too.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const HEX=/^#[0-9a-f]{6}$/i;
export const ARCHETYPES=['projectile','arrow','beam','shield','nova','orb','aura'];
export const PARTICLES=['motes','sparks','embers','shards','petals'];
export const ARCHETYPE_LABELS={projectile:'Mermi / küre',arrow:'Enerji oku',beam:'Işın',shield:'Kalkan',nova:'Patlama dalgası',orb:'Yörüngeli küre',aura:'Aura'};
export const PRESETS={
  luna:{archetype:'projectile',particles:'motes',core:'#f4fffd',glow:'#71e1d2',accent:'#c9d6ff',intensity:1},
  sera:{archetype:'arrow',particles:'petals',core:'#fbfff2',glow:'#9be38c',accent:'#d99a5b',intensity:1.1},
  aras:{archetype:'shield',particles:'embers',core:'#fff6df',glow:'#e8bd74',accent:'#ff9a3c',intensity:1},
  veyra:{archetype:'orb',particles:'shards',core:'#eef0ff',glow:'#b49aef',accent:'#4b5cff',intensity:1.15}
};
export function normalizeVfx(input,fallbackGlow='#73d9c5'){
  const v=input&&typeof input==='object'?input:{},color=c=>typeof c==='string'&&HEX.test(c)?c.toLowerCase():null;
  const glow=color(v.glow)||color(fallbackGlow)||'#73d9c5',intensity=Number(v.intensity);
  return {archetype:ARCHETYPES.includes(v.archetype)?v.archetype:'projectile',particles:PARTICLES.includes(v.particles)?v.particles:'motes',core:color(v.core)||'#ffffff',glow,accent:color(v.accent)||glow,intensity:Number.isFinite(intensity)?clamp(intensity,.5,1.5):1};
}
// Anticipation gathers energy, a short flash releases it, the effect sustains, then dissipates.
export function vfxTimeline(phase){
  const p=clamp(phase,0,1);
  return {gather:smooth(.02,.34,p)*(1-smooth(.38,.46,p)),charge:smooth(.04,.38,p)*(1-smooth(.44,.52,p)),flash:Math.exp(-(((p-.42)/.04)**2)),travel:smooth(.40,.74,p),sustain:smooth(.38,.46,p)*(1-smooth(.74,.92,p)),impact:smooth(.70,.78,p)*(1-smooth(.80,.98,p)),dissipate:smooth(.72,1,p),fade:1-smooth(.86,1,p)};
}
// Finds the outstretched casting hand (or staff tip) in an alpha mask: the silhouette
// point that reaches farthest from the body centre inside the arm band.
export function castAnchorFromMask(mask,width,height,threshold=24){
  let top=height,bottom=-1,left=width,right=-1,sum=0,mass=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x]>threshold){top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x);sum+=x;mass++;}
  if(!mass)return null;
  const h=bottom-top+1,cx=sum/mass,band=[Math.round(top+h*.14),Math.round(top+h*.62)];
  let best={reach:-1,x:cx,y:top+h*.38,facing:1};const sides={'1':{reach:-1,x:cx,y:top+h*.38},'-1':{reach:-1,x:cx,y:top+h*.38}};
  for(let y=band[0];y<=band[1];y++){
    let l=-1,r=-1;for(let x=0;x<width;x++)if(mask[y*width+x]>threshold){if(l<0)l=x;r=x;}
    if(l<0)continue;
    if(r-cx>sides[1].reach)sides[1]={reach:r-cx,x:r,y};
    if(cx-l>sides[-1].reach)sides[-1]={reach:cx-l,x:l,y};
  }
  for(const facing of [1,-1])if(sides[facing].reach>best.reach)best={...sides[facing],facing};
  return {sides,hand:{x:best.x-best.facing*h*.015,y:best.y},facing:best.facing,body:{x:cx,y:top+h*.45},ground:bottom,height:h,extended:best.reach>h*.2};
}
function mulberry(seed){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function paint(spec){const g=rgb(spec.glow),a=rgb(spec.accent),c=rgb(spec.core);return {glow:x=>`rgba(${g},${clamp(x,0,1)})`,accent:x=>`rgba(${a},${clamp(x,0,1)})`,core:x=>`rgba(${c},${clamp(x,0,1)})`};}
function blob(c,x,y,r,stops){if(r<=.5)return;const g=c.createRadialGradient(x,y,0,x,y,r);for(const [at,color] of stops)g.addColorStop(at,color);c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function glowBall(c,col,x,y,r,k=1){blob(c,x,y,r*3.2,[[0,col.glow(.55*k)],[.35,col.glow(.22*k)],[1,col.glow(0)]]);blob(c,x,y,r,[[0,col.core(k)],[.55,col.core(.85*k)],[1,col.glow(0)]]);}
function particle(c,kind,col,x,y,size,angle,alpha,stretch=1){
  if(alpha<=.01)return;c.save();c.translate(x,y);c.rotate(angle);
  if(kind==='sparks'){c.strokeStyle=col.core(alpha);c.lineWidth=Math.max(1,size*.35);c.beginPath();c.moveTo(-size*2.6*stretch,0);c.lineTo(size*.6,0);c.stroke();c.strokeStyle=col.glow(alpha*.6);c.lineWidth=size;c.stroke();}
  else if(kind==='shards'){c.fillStyle=col.accent(alpha);c.beginPath();c.moveTo(size*1.6,0);c.lineTo(0,size*.55);c.lineTo(-size*1.1,0);c.lineTo(0,-size*.55);c.closePath();c.fill();c.fillStyle=col.core(alpha*.8);c.fillRect(-size*.2,-size*.12,size*.6,size*.24);}
  else if(kind==='petals'){c.fillStyle=col.glow(alpha);c.beginPath();c.ellipse(0,0,size*1.3,size*.48,0,0,Math.PI*2);c.fill();c.fillStyle=col.accent(alpha*.7);c.beginPath();c.ellipse(size*.2,0,size*.55,size*.2,0,0,Math.PI*2);c.fill();}
  else if(kind==='embers'){blob(c,0,0,size*1.8,[[0,col.core(alpha)],[.3,col.accent(alpha*.85)],[1,col.accent(0)]]);}
  else{blob(c,0,0,size*2,[[0,col.core(alpha)],[.4,col.glow(alpha*.7)],[1,col.glow(0)]]);}
  c.restore();
}
function rune(c,col,x,y,r,spin,alpha){
  if(alpha<=.01||r<1)return;c.save();c.translate(x,y);c.rotate(spin);c.lineWidth=Math.max(1,r*.06);c.strokeStyle=col.glow(alpha*.9);
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.strokeStyle=col.accent(alpha*.7);c.setLineDash([r*.28,r*.16]);c.beginPath();c.arc(0,0,r*.78,0,Math.PI*2);c.stroke();c.setLineDash([]);
  c.strokeStyle=col.core(alpha*.8);for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.moveTo(Math.cos(a)*r*.78,Math.sin(a)*r*.78);c.lineTo(Math.cos(a+Math.PI/3*2)*r*.78,Math.sin(a+Math.PI/3*2)*r*.78);c.stroke();}
  c.restore();
}
// Tints only already-painted pixels (the character): a coloured rim/key light during the cast.
export function tintCharacter(c,spec,amount){if(amount<=.01)return;c.save();c.globalCompositeOperation='source-atop';c.fillStyle=paint(spec).glow(.2*amount);c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();}
/**
 * anchors: {hand:{x,y}, facing:+1|-1, body:{x,y}, ground:y, height}
 * opts: {seed, tint:boolean}
 */
export function renderVfx(c,spec,phase,anchors,opts={}){
  const s=normalizeVfx(spec),W=c.canvas.width,H=c.canvas.height,height=anchors?.height||Math.min(W,H)*.7,u=height/100*s.intensity;
  const t=vfxTimeline(phase),col=paint(s),R=k=>mulberry((opts.seed??1337)+k*7919),dir=anchors?.facing||1;
  const hand=anchors?.hand||{x:W*.62,y:H*.45},body=anchors?.body||{x:W*.5,y:H*.5},ground=anchors?.ground??H*.86;
  if(opts.tint!==false)tintCharacter(c,s,Math.max(t.charge*.6,t.flash,t.sustain*.55)*(s.archetype==='aura'?1.4:1));
  c.save();c.globalCompositeOperation='lighter';
  // 1. Energy gathers: particles spiral into the casting hand.
  const n=30,rand=R(1);for(let i=0;i<n;i++){
    const a0=rand()*Math.PI*2,r0=(18+rand()*22)*u,delay=rand()*.35,local=clamp((t.gather*(1+delay)-delay)/(1-delay*.3),0,1),k=1-local;
    if(t.gather<=0)continue;const a=a0+(1-k)*2.4*(i%2?1:-1),r=r0*Math.pow(k,1.4)+3*u,x=hand.x+Math.cos(a)*r,y=hand.y+Math.sin(a)*r*.8;
    particle(c,s.particles,col,x,y,(.9+rand()*.8)*u,a+Math.PI/2,t.gather*Math.min(1,local*3)*(.4+.6*(1-k)),1.2);
  }
  // 2. Charge core and rune circle in the hand.
  if(t.charge>0){glowBall(c,col,hand.x,hand.y,(2+4.5*t.charge)*u,t.charge);rune(c,col,hand.x,hand.y,(7+6*t.charge)*u,phase*6,t.charge*.85);}
  // 3. Release flash and shockwave.
  if(t.flash>.02){blob(c,hand.x,hand.y,26*u*t.flash,[[0,col.core(.9*t.flash)],[.2,col.glow(.6*t.flash)],[1,col.glow(0)]]);}
  const wave=smooth(.40,.62,phase);if(wave>0&&wave<1){c.lineWidth=Math.max(1,3*u*(1-wave));c.strokeStyle=col.glow(.8*(1-wave));c.beginPath();c.ellipse(hand.x,hand.y,(6+30*wave)*u,(6+24*wave)*u,0,0,Math.PI*2);c.stroke();}
  const reach=Math.min(Math.max(hand.x,W-hand.x)*.8,height*.75),end={x:clamp(hand.x+dir*reach,W*.14,W*.86),y:hand.y};
  if(s.archetype==='projectile'||s.archetype==='arrow'){
    const fast=s.archetype==='arrow',tr=fast?smooth(.40,.60,phase):t.travel,x=hand.x+(end.x-hand.x)*tr,y=hand.y-Math.sin(tr*Math.PI)*(fast?2:9)*u,alive=t.sustain*(1-t.impact*.95);
    if(alive>.02&&tr>0){
      const rand=R(2),steps=14;for(let i=steps;i>0;i--){const q=Math.max(0,tr-i*.022),tx=hand.x+(end.x-hand.x)*q,ty=hand.y-Math.sin(q*Math.PI)*(fast?2:9)*u,f=1-i/steps;blob(c,tx,ty,(fast?2.6:4.8)*u*f,[[0,col.glow(.5*f*alive)],[1,col.glow(0)]]);if(i%3===0)particle(c,s.particles,col,tx+(rand()-.5)*4*u,ty+(rand()-.5)*5*u,.8*u,rand()*6,alive*f);}
      if(fast){c.save();c.translate(x,y);c.scale(dir,1);c.fillStyle=col.core(alive);c.beginPath();c.moveTo(7*u,0);c.lineTo(-3*u,2.6*u);c.lineTo(-1.5*u,0);c.lineTo(-3*u,-2.6*u);c.closePath();c.fill();c.restore();blob(c,x,y,9*u,[[0,col.glow(.7*alive)],[1,col.glow(0)]]);}
      else glowBall(c,col,x,y,5*u,alive);
    }
    if(t.impact>0){const k=smooth(.70,.95,phase);blob(c,end.x,end.y,(10+22*k)*u,[[0,col.core(.85*t.impact)],[.3,col.glow(.6*t.impact)],[1,col.glow(0)]]);c.lineWidth=2*u*(1-k);c.strokeStyle=col.accent(t.impact);c.beginPath();c.arc(end.x,end.y,(6+26*k)*u,0,Math.PI*2);c.stroke();}
  }else if(s.archetype==='beam'){
    const w=t.sustain,rand=R(3);if(w>.02){const x0=hand.x,x1=end.x,len=Math.abs(x1-x0),wob=Math.sin(phase*60)*.12+1;
      c.save();c.translate(x0,hand.y);c.scale(dir,1);const g=c.createLinearGradient(0,0,len,0);g.addColorStop(0,col.glow(.9*w));g.addColorStop(.85,col.glow(.6*w));g.addColorStop(1,col.glow(0));
      c.fillStyle=g;c.beginPath();c.moveTo(0,-5*u*w*wob);c.lineTo(len,-9*u*w);c.lineTo(len,9*u*w);c.lineTo(0,5*u*w*wob);c.closePath();c.fill();
      c.fillStyle=col.core(.95*w);c.fillRect(0,-1.4*u*w,len*.96,2.8*u*w);
      for(let i=0;i<16;i++){const q=(rand()+phase*3)%1;particle(c,s.particles,col,q*len,(rand()-.5)*14*u*w,.8*u,0,w*(1-q*.6),1.5);}c.restore();glowBall(c,col,hand.x,hand.y,6*u*w,w);}
  }else if(s.archetype==='shield'){
    const rand=R(4),w=t.sustain+t.flash*.3,cx=body.x+dir*height*.18,cy=body.y,r=height*.46;
    if(w>.02){c.save();c.translate(cx,cy);c.scale(dir,1);c.lineWidth=Math.max(1.5,2.2*u);
      for(let k=0;k<3;k++){const rr=r*(1-k*.08),a=w*(1-k*.25);c.strokeStyle=k?col.accent(a*.6):col.core(a*.95);c.beginPath();c.arc(-r*.55,0,rr,-.95,.95);c.stroke();}
      const g=c.createRadialGradient(-r*.55,0,r*.6,-r*.55,0,r*1.05);g.addColorStop(0,col.glow(0));g.addColorStop(.85,col.glow(.35*w));g.addColorStop(1,col.glow(0));c.fillStyle=g;c.beginPath();c.arc(-r*.55,0,r*1.05,-1,1);c.lineTo(-r*.55,0);c.fill();
      c.strokeStyle=col.glow(.55*w);c.lineWidth=1;for(let i=-3;i<=3;i++){const a=i*.26+Math.sin(phase*8)*.03,x=-r*.55+Math.cos(a)*r,y=Math.sin(a)*r;c.beginPath();c.moveTo(x-6*u,y);c.lineTo(x,y-5*u);c.lineTo(x+1*u,y+5*u);c.closePath();c.stroke();}
      c.restore();}
    if(t.dissipate>0&&t.fade>0)for(let i=0;i<18;i++){const a=(rand()-.5)*1.9,d=t.dissipate*(10+rand()*25)*u,x=cx-dir*r*.55+dir*Math.cos(a)*(r+d),y=cy+Math.sin(a)*(r+d)+t.dissipate*10*u;particle(c,'shards',col,x,y,1.4*u,a*dir,t.fade*(1-t.dissipate*.4));}
  }else if(s.archetype==='nova'){
    const rand=R(5),k=smooth(.40,.80,phase),a=t.sustain+t.flash*.4;
    if(a>.02){for(const [rx,ry,alpha] of [[1,.28,1],[.75,.2,.6]]){c.lineWidth=3*u*(1-k)+1;c.strokeStyle=col.glow(a*alpha*(1-k*.6));c.beginPath();c.ellipse(body.x,ground,(10+70*k)*u*rx,(3+20*k)*u*ry*3.4,0,0,Math.PI*2);c.stroke();}
      blob(c,body.x,body.y,(12+50*k)*u,[[0,col.core(.35*a*(1-k))],[.5,col.glow(.3*a)],[1,col.glow(0)]]);
      for(let i=0;i<22;i++){const ang=rand()*Math.PI*2,d=(8+rand()*55)*u*k;particle(c,s.particles,col,body.x+Math.cos(ang)*d,body.y+Math.sin(ang)*d*.7,1.1*u,ang,a*(1-k*.7),1.6);}}
  }else if(s.archetype==='orb'){
    const grow=smooth(.30,.55,phase),a=t.sustain+t.charge*.4,ox=hand.x+dir*(9+10*grow)*u,oy=hand.y-24*u*grow,R=(4+10*grow)*u*(1+.15*Math.sin(phase*30)*t.sustain);
    if(a>.02){blob(c,ox,oy,R*3.2,[[0,col.glow(.6*a)],[.4,col.accent(.3*a)],[1,col.glow(0)]]);
      c.save();c.globalCompositeOperation='source-over';c.fillStyle=`rgba(14,14,30,${.92*a})`;c.beginPath();c.arc(ox,oy,R,0,Math.PI*2);c.fill();c.restore();
      c.lineWidth=Math.max(1,1.6*u);c.strokeStyle=col.core(.95*a);c.beginPath();c.arc(ox,oy,R,0,Math.PI*2);c.stroke();
      for(let k=0;k<2;k++){c.strokeStyle=col.accent(.75*a);c.beginPath();c.ellipse(ox,oy,R*(1.7+k*.5),R*(.45+k*.15),phase*(k?-4:3)+k,0,Math.PI*2);c.stroke();}
      for(let i=0;i<10;i++){const ang=phase*8+i*Math.PI/5,rr=R*(1.9+.4*Math.sin(i));particle(c,s.particles,col,ox+Math.cos(ang)*rr,oy+Math.sin(ang)*rr*.4,1*u,ang,a*.9);}}
    if(t.dissipate>0&&t.fade>0){const k=t.dissipate;blob(c,ox,oy,(10+40*k)*u,[[0,col.core(.5*t.fade*(1-k))],[.5,col.glow(.35*t.fade)],[1,col.glow(0)]]);}
  }else if(s.archetype==='aura'){
    const rand=R(6),a=Math.max(t.charge*.7,t.sustain);
    if(a>.02){blob(c,body.x,ground,height*.4,[[0,col.glow(.4*a)],[1,col.glow(0)]]);
      for(let i=0;i<40;i++){const x=body.x+(rand()-.5)*height*.42,life=(rand()+phase*2.2)%1,y=ground-life*height*(.6+rand()*.5);particle(c,s.particles==='motes'?'embers':s.particles,col,x+Math.sin(life*9+i)*3*u,y,(1.1+rand())*u,-Math.PI/2,a*Math.sin(life*Math.PI),1.4);}
      c.lineWidth=Math.max(1,1.2*u);for(let i=0;i<7;i++){const x=body.x+(i-3)*height*.06,life=(phase*1.7+i*.17)%1;c.strokeStyle=col.glow(a*.5*Math.sin(life*Math.PI));c.beginPath();c.moveTo(x,ground);c.bezierCurveTo(x+8*u,ground-height*.3*life,x-8*u,ground-height*.5*life,x,ground-height*.8*life);c.stroke();}}
  }
  // 4. Ground bounce light and drifting remnants.
  const bounce=Math.max(t.flash,t.sustain*.6);if(bounce>.02)blob(c,(hand.x+body.x)/2,ground,height*.22,[[0,col.glow(.28*bounce)],[1,col.glow(0)]]);
  {const rand=R(7);if(t.dissipate>0&&t.fade>0)for(let i=0;i<20;i++){const x=hand.x+(rand()-.5)*40*u+dir*rand()*30*u*t.dissipate,y=hand.y+(rand()-.5)*30*u-t.dissipate*(10+rand()*25)*u;particle(c,s.particles,col,x,y,(.6+rand()*.6)*u,rand()*6,t.fade*.7*(1-t.dissipate*.5));}}
  c.restore();
}
