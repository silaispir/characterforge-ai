// Layered, deterministic power VFX. The same spec drives the atelier preview,
// the project previews, exported frames and the separate transparent VFX layer.
// Pure helpers (normalizeVfx, vfxTimeline, castAnchorFromMask) run in Node too.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const HEX=/^#[0-9a-f]{6}$/i;
export const ARCHETYPES=['projectile','arrow','beam','lightning','shield','nova','orb','aura'];
export const PARTICLES=['motes','sparks','embers','shards','petals'];
export const BUILDUPS=['none','aura'];
export const ARCHETYPE_LABELS={projectile:'Mermi / küre',arrow:'Enerji oku',beam:'Işın',lightning:'Yıldırım',shield:'Kalkan',nova:'Patlama dalgası',orb:'Yörüngeli küre',aura:'Aura'};
// Preset motions were designed by Gemini (power-design endpoint) from each power's description
// and baked in, so the presets animate the same way without an API key.
// Row: t, leadShoulder, leadElbow, offShoulder, offElbow, lean, crouch, step (see normalizeMotion).
const keyframes=(...rows)=>({keys:rows.map(([t,leadShoulder,leadElbow,offShoulder,offElbow,lean,crouch,step=0])=>({t,leadShoulder,leadElbow,offShoulder,offElbow,lean,crouch,step}))});
const REST_ROW=t=>[t,0,0,0,0,0,0];
// Combat gestures designed by Gemini from each character and ability (v0.25): energy rises around the caster (buildup), then the power strikes the enemy in front. Sera's trace beam is from v0.24.
export const PRESETS={
  luna:{archetype:'projectile',particles:'motes',core:'#f4fffd',glow:'#71e1d2',accent:'#c9d6ff',intensity:1,buildup:'aura',motion:keyframes(REST_ROW(0),[.15,160,100,150,110,-10,.5,-.5],[.35,170,120,160,130,-15,.8,-.8],[.42,100,10,90,80,15,-.5,.8],[.5,90,0,80,70,5,0,.5],[.8,40,20,30,30,0,0,.2],REST_ROW(1))},
  sera:{archetype:'beam',particles:'motes',core:'#fbfff2',glow:'#9be38c',accent:'#d99a5b',intensity:1.1,motion:keyframes(REST_ROW(0),[.15,80,90,40,40,-10,.3,-.5],[.3,90,110,50,60,5,.6,-.2],[.42,90,10,90,90,15,.8,.5],[.55,95,20,85,90,12,.7,.4],[.75,80,10,70,80,5,.2,.1],REST_ROW(1))},
  aras:{archetype:'nova',particles:'embers',core:'#fff6df',glow:'#e8bd74',accent:'#ff9a3c',intensity:1,buildup:'aura',motion:keyframes(REST_ROW(0),[.15,160,80,160,80,-10,-.5,-.5],[.35,175,30,175,30,5,.5,0],[.42,20,0,20,0,15,1,1],[.5,30,10,30,10,10,.8,.8],[.8,10,5,10,5,0,0,0],REST_ROW(1))},
  veyra:{archetype:'orb',particles:'shards',core:'#eef0ff',glow:'#b49aef',accent:'#4b5cff',intensity:1.15,buildup:'aura',motion:keyframes(REST_ROW(0),[.15,165,30,160,35,-10,.5,-.5],[.35,170,40,165,45,-5,.8,-.8],[.42,90,0,90,0,15,-.5,.8],[.55,85,10,85,10,10,0,.5],[.75,95,5,95,5,5,0,.2],REST_ROW(1))}
};
// Gemini-designed body motion for the cast clip: keyframes of arm angles in degrees.
// shoulder: 0 = arm relaxed as painted, 90 = straight out to the side, 180 = straight up.
// elbow: 0 = straight, 150 = fully folded (hand toward the head). lean: degrees, + toward the throw.
// crouch: -1 rise on toes … +1 deep crouch. lead = the throwing arm.
export const MOTION_FIELDS=['leadShoulder','leadElbow','offShoulder','offElbow','lean','crouch','step'];
const MOTION_RANGE={leadShoulder:[-30,200],leadElbow:[0,150],offShoulder:[-30,200],offElbow:[0,150],lean:[-20,20],crouch:[-1,1],step:[-1,1]};
const REST={leadShoulder:0,leadElbow:0,offShoulder:0,offElbow:0,lean:0,crouch:0,step:0};
export function normalizeMotion(m){
  if(!m||!Array.isArray(m.keys))return null;
  const keys=m.keys.filter(k=>k&&Number.isFinite(Number(k.t))).map(k=>{const out={t:clamp(Number(k.t),0,1)};for(const f of MOTION_FIELDS){const n=Number(k[f]);out[f]=Number.isFinite(n)?clamp(n,...MOTION_RANGE[f]):0;}return out;}).sort((a,b)=>a.t-b.t);
  if(keys.length<3||keys.length>12)return null;
  if(keys[0].t>0)keys.unshift({t:0,...REST});if(keys.at(-1).t<1)keys.push({t:1,...REST});
  return {keys};
}
export function normalizeVfx(input,fallbackGlow='#73d9c5'){
  const v=input&&typeof input==='object'?input:{},color=c=>typeof c==='string'&&HEX.test(c)?c.toLowerCase():null;
  const glow=color(v.glow)||color(fallbackGlow)||'#73d9c5',intensity=Number(v.intensity);
  return {archetype:ARCHETYPES.includes(v.archetype)?v.archetype:'projectile',particles:PARTICLES.includes(v.particles)?v.particles:'motes',core:color(v.core)||'#ffffff',glow,accent:color(v.accent)||glow,intensity:Number.isFinite(intensity)?clamp(intensity,.5,1.5):1,...(v.buildup==='aura'&&v.archetype!=='aura'?{buildup:'aura'}:{}),...(normalizeMotion(v.motion)?{motion:normalizeMotion(v.motion)}:{})};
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
  // Hand tip per side: the silhouette point reaching most UP and OUT from that shoulder above
  // the waist (catches a hand raised overhead as well as one thrust forward).
  for(const f of [1,-1]){const sx=cx+f*h*.08,sy=top+h*.2;let tip={x:sx,y:sy},far=-Infinity;
    for(let y=top;y<=top+h*.62;y++)for(let x=0;x<width;x++)if(mask[y*width+x]>threshold&&(x-cx)*f>h*.04){const d=(x-sx)*f-(y-sy);if(d>far){far=d;tip={x,y};}}
    sides[f].tip=tip;}
  return {sides,hand:{x:best.x-best.facing*h*.015,y:best.y},facing:best.facing,body:{x:cx,y:top+h*.45},ground:bottom,height:h,extended:best.reach>h*.2};
}
// The moving hand: pixels present in this frame but absent (with a small tolerance) from the
// rest frame. Static hats, capes and weapons cannot win. Returns null when nothing moved.
export function motionTip(mask,base,width,height,anchor,threshold=24){
  const {body,height:h,facing:f}=anchor,sx=body.x+f*h*.08,sy=body.y-h*.25,r=Math.max(1,Math.round(h*.01));let best=null,score=-Infinity,count=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(mask[y*width+x]<=threshold||(x-body.x)*f<-h*.02||y>body.y+h*.15)continue;
    let near=false;for(let dy=-r;dy<=r&&!near;dy++)for(let dx=-r;dx<=r;dx++){const yy=y+dy,xx=x+dx;if(yy>=0&&yy<height&&xx>=0&&xx<width&&base[yy*width+xx]>threshold){near=true;break;}}
    if(near)continue;count++;const s=(x-sx)*f-(y-sy);if(s>score){score=s;best={x,y};}
  }
  return count>=Math.max(4,h*h*.0004)?best:null;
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
// A jagged lightning bolt from a to b. The jag pattern re-rolls every `seed` step so the bolt flickers;
// offsets are largest mid-bolt and pinned at both ends. Branches fork off and fade.
function bolt(c,col,a,b,u,alpha,rand,width=1,branches=3){
  if(alpha<=.02)return;const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,n=Math.max(4,Math.min(9,Math.round(len/14))),nx=-dy/len,ny=dx/len,pts=[];
  for(let i=0;i<=n;i++){const q=i/n,off=i===0||i===n?0:(i%2?1:-1)*(.4+.6*rand())*Math.min(len*.14,22)*Math.sqrt(Math.sin(q*Math.PI));pts.push({x:a.x+dx*q+nx*off,y:a.y+dy*q+ny*off});}
  const stroke=(w,color)=>{c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))c.lineTo(p.x,p.y);c.stroke();};
  c.lineJoin='miter';c.lineCap='round';stroke(7*u*width,col.glow(.35*alpha));stroke(3*u*width,col.glow(.8*alpha));stroke(1.2*u*width,col.core(alpha));
  for(let k=0;k<branches;k++){const from=pts[2+Math.floor(rand()*(n-4))],ang=Math.atan2(dy,dx)+(rand()-.5)*1.6,l=len*(.12+rand()*.18);bolt(c,col,from,{x:from.x+Math.cos(ang)*l,y:from.y+Math.sin(ang)*l},u,alpha*.6,rand,width*.5,0);}
}
// Rising energy around the whole body: the aura archetype, and the optional buildup of any power.
function drawAura(c,s,col,body,ground,height,u,phase,a,rand){
  if(a>.02){blob(c,body.x,ground,height*.4,[[0,col.glow(.4*a)],[1,col.glow(0)]]);
    for(let i=0;i<40;i++){const x=body.x+(rand()-.5)*height*.42,life=(rand()+phase*2.2)%1,y=ground-life*height*(.6+rand()*.5);particle(c,s.particles==='motes'?'embers':s.particles,col,x+Math.sin(life*9+i)*3*u,y,(1.1+rand())*u,-Math.PI/2,a*Math.sin(life*Math.PI),1.4);}
    c.lineWidth=Math.max(1,1.2*u);for(let i=0;i<7;i++){const x=body.x+(i-3)*height*.06,life=(phase*1.7+i*.17)%1;c.strokeStyle=col.glow(a*.5*Math.sin(life*Math.PI));c.beginPath();c.moveTo(x,ground);c.bezierCurveTo(x+8*u,ground-height*.3*life,x-8*u,ground-height*.5*life,x,ground-height*.8*life);c.stroke();}}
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
  const launch=anchors?.hand||{x:W*.62,y:H*.45},hold=anchors?.chargeHand,carry=hold?smooth(.34,.44,phase):1,hand=hold?{x:hold.x+(launch.x-hold.x)*carry,y:hold.y+(launch.y-hold.y)*carry}:launch,body=anchors?.body||{x:W*.5,y:H*.5},ground=anchors?.ground??H*.86;
  if(opts.tint!==false)tintCharacter(c,s,Math.max(t.charge*.6,t.flash,t.sustain*.55)*(s.archetype==='aura'?1.4:1));
  c.save();c.globalCompositeOperation='lighter';
  const A=s.archetype,TAU=Math.PI*2;
  const shieldC={x:body.x+dir*height*.18,y:body.y},novaC={x:body.x,y:ground-height*.12};
  // Where energy collects and where the release flash happens differs per archetype.
  const focus=A==='shield'?{x:shieldC.x+dir*height*.1,y:shieldC.y}:A==='nova'?novaC:A==='aura'?{x:body.x,y:body.y}:A==='orb'?{x:hand.x,y:hand.y-14*u}:hand;
  // 1. Energy gathers, with a motion signature per archetype.
  {const rand=R(1),n=A==='aura'||A==='nova'?40:30;if(t.gather>0)for(let i=0;i<n;i++){
    const a0=rand()*TAU,r0=(18+rand()*22)*u,delay=rand()*.35,local=clamp((t.gather*(1+delay)-delay)/(1-delay*.3),0,1),k=1-local,alpha=t.gather*Math.min(1,local*3)*(.4+.6*(1-k)),size=(.9+rand()*.8)*u,side=rand()-.5;
    let x,y,ang;
    if(A==='arrow'){x=focus.x-dir*r0*1.4*Math.pow(k,1.2);y=focus.y+side*6*u*k;ang=dir>0?0:Math.PI;}
    else if(A==='beam'||A==='lightning'){const spread=side*1.1;x=focus.x+dir*Math.cos(spread)*r0*1.3*k;y=focus.y+Math.sin(spread)*r0*k;ang=Math.atan2(focus.y-y,focus.x-x);}
    else if(A==='shield'){const r=height*.5*(.5+.5*k);x=focus.x+Math.cos(a0)*r*.6;y=focus.y+Math.sin(a0)*r;ang=a0+Math.PI;}
    else if(A==='nova'||A==='aura'){const sx=body.x+side*height*(A==='aura'?.45:.9);x=sx+(focus.x-sx)*(A==='aura'?.3:1)*(1-k);y=ground-(ground-focus.y)*(1-k)*(A==='aura'?1.2:1);ang=-Math.PI/2;}
    else{const a=a0+(1-k)*2.4*(i%2?1:-1),r=r0*Math.pow(k,1.4)+3*u;x=focus.x+Math.cos(a)*r;y=focus.y+Math.sin(a)*r*.8;ang=a+Math.PI/2;}
    particle(c,s.particles,col,x,y,size,ang,alpha,A==='arrow'||A==='beam'||A==='lightning'?2:1.2);
  }}
  // 2. Charge: each archetype winds up differently.
  if(t.charge>0){const q=t.charge;
    if(A==='projectile'){glowBall(c,col,hand.x,hand.y,(2+4.5*q)*u,q);rune(c,col,hand.x,hand.y,(7+6*q)*u,phase*6,q*.85);}
    else if(A==='arrow'){c.lineCap='round';c.strokeStyle=col.core(.9*q);c.lineWidth=Math.max(1,1.2*u);c.beginPath();c.moveTo(hand.x,hand.y);c.lineTo(hand.x-dir*24*u*q,hand.y);c.stroke();c.strokeStyle=col.glow(.5*q);c.lineWidth=4*u;c.stroke();glowBall(c,col,hand.x,hand.y,2.4*u*q,q);}
    else if(A==='beam'){glowBall(c,col,hand.x,hand.y,(3+4*q)*u,q);for(let k=0;k<3;k++){c.strokeStyle=k===1?col.accent(.8*q):col.glow(.8*q);c.lineWidth=Math.max(1,1.2*u);c.beginPath();c.ellipse(hand.x+dir*(6+k*7)*u*q,hand.y,(2.4+k)*u*q,(9-k*1.5)*u*q,0,0,TAU);c.stroke();}}
    else if(A==='shield'){c.lineWidth=Math.max(1,1.4*u);for(let k=0;k<2;k++){c.strokeStyle=k?col.accent(.7*q):col.glow(.85*q);c.beginPath();c.ellipse(body.x,ground,(26-k*7)*u*q+4*u,(6-k*1.6)*u*q+1,0,0,TAU);c.stroke();}glowBall(c,col,hand.x,hand.y,2.5*u*q,q*.8);for(let i=0;i<6;i++){const ang=i*TAU/6+phase*5;particle(c,'shards',col,shieldC.x+Math.cos(ang)*18*u*q,shieldC.y+Math.sin(ang)*28*u*q,1.2*u,ang,q*.7);}}
    else if(A==='nova'){glowBall(c,col,novaC.x,novaC.y,(3+6*q)*u,q);c.lineWidth=Math.max(1,2*u);c.strokeStyle=col.glow(.8*q);c.beginPath();c.ellipse(body.x,ground,(46-30*q)*u,(12-8*q)*u,0,0,TAU);c.stroke();}
    else if(A==='orb'){glowBall(c,col,hand.x,hand.y,2.5*u*q,q*.7);}
    else if(A==='lightning'){glowBall(c,col,hand.x,hand.y,(2+3*q)*u,q);const rand=R(9+Math.floor(phase*40));for(let k=0;k<3;k++){const ang=rand()*TAU,r=(6+10*q)*u;bolt(c,col,{x:hand.x+Math.cos(ang)*r,y:hand.y+Math.sin(ang)*r},hand,u,q*.9,rand,.45,0);}}
    else if(A==='aura'){blob(c,body.x,ground,height*.3*q,[[0,col.glow(.35*q)],[1,col.glow(0)]]);}
  }
  // 2b. Optional buildup: energy rises around the body before the strike, gone soon after release.
  if(s.buildup==='aura'&&A!=='aura')drawAura(c,s,col,body,ground,height,u,phase,Math.max(t.gather,t.charge)*(1-smooth(.42,.56,phase)),R(8));
  // 3. Release flash and shockwave at the archetype's focus.
  if(t.flash>.02){const big=A==='nova'||A==='aura'?1.6:1;blob(c,focus.x,focus.y,26*u*t.flash*big,[[0,col.core(.9*t.flash)],[.2,col.glow(.6*t.flash)],[1,col.glow(0)]]);}
  const wave=smooth(.40,.62,phase);if(wave>0&&wave<1&&A!=='aura'&&A!=='nova'&&A!=='lightning'){c.lineWidth=Math.max(1,3*u*(1-wave));c.strokeStyle=col.glow(.8*(1-wave));c.beginPath();if(A==='arrow'||A==='beam'||A==='lightning')c.ellipse(focus.x,focus.y,(3+8*wave)*u,(6+24*wave)*u,0,0,TAU);else c.ellipse(focus.x,focus.y,(6+30*wave)*u,(6+24*wave)*u,0,0,TAU);c.stroke();}
  const reach=Math.min(Math.max(launch.x,W-launch.x)*.8,height*.75),end={x:clamp(launch.x+dir*reach,W*.14,W*.86),y:launch.y};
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
  }else if(s.archetype==='lightning'){
    // The bolt strikes instantly, flickers (jag pattern re-rolls ~30x per clip) and pulses while it holds.
    const w=t.sustain,flick=.75+.25*Math.sin(phase*90);
    const far={x:clamp(hand.x+dir*Math.max(reach,W*.42),W*.06,W*.94),y:end.y+4*u};
    if(w>.02){bolt(c,col,hand,far,u,w*flick,R(20+Math.floor(phase*30)),1.1,3);glowBall(c,col,hand.x,hand.y,5*u*w,w);
      const rand=R(21);for(let i=0;i<14;i++){const ang=rand()*TAU,d=(4+rand()*18)*u*(.6+.4*flick);particle(c,'sparks',col,far.x+Math.cos(ang)*d,far.y+Math.sin(ang)*d,1*u,ang,w*(.5+.5*rand()),1.6);}
      blob(c,far.x,far.y,16*u*w,[[0,col.core(.8*w)],[.35,col.glow(.5*w)],[1,col.glow(0)]]);}
    if(t.impact>0){const k=smooth(.70,.95,phase);c.lineWidth=2*u*(1-k);c.strokeStyle=col.accent(t.impact);c.beginPath();c.arc(far.x,far.y,(6+24*k)*u,0,TAU);c.stroke();}
  }else if(s.archetype==='shield'){
    const rand=R(4),w=t.sustain+t.flash*.3,cx=shieldC.x,cy=shieldC.y,r=height*.46;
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
    const grow=smooth(.18,.5,phase),fly=smooth(.5,.76,phase),hx=hand.x+dir*(4+6*grow)*u,hy=hand.y-(10+14*grow)*u,ox=hx+(end.x-hx)*fly,oy=Math.max(H*.14,hy+(end.y-hy)*fly-Math.sin(fly*Math.PI)*10*u),a=(t.sustain+t.charge*.6)*(1-smooth(.74,.8,phase)),R=(4+10*grow)*u*(1+.15*Math.sin(phase*30)*t.sustain);
    if(a>.02){blob(c,ox,oy,R*3.2,[[0,col.glow(.6*a)],[.4,col.accent(.3*a)],[1,col.glow(0)]]);
      c.save();c.globalCompositeOperation='source-over';c.fillStyle=`rgba(14,14,30,${.92*a})`;c.beginPath();c.arc(ox,oy,R,0,Math.PI*2);c.fill();c.restore();
      c.lineWidth=Math.max(1,1.6*u);c.strokeStyle=col.core(.95*a);c.beginPath();c.arc(ox,oy,R,0,Math.PI*2);c.stroke();
      for(let k=0;k<2;k++){c.strokeStyle=col.accent(.75*a);c.beginPath();c.ellipse(ox,oy,R*(1.7+k*.5),R*(.45+k*.15),phase*(k?-4:3)+k,0,Math.PI*2);c.stroke();}
      for(let i=0;i<10;i++){const ang=phase*8+i*Math.PI/5,rr=R*(1.9+.4*Math.sin(i));particle(c,s.particles,col,ox+Math.cos(ang)*rr,oy+Math.sin(ang)*rr*.4,1*u,ang,a*.9);}}
    if(t.dissipate>0&&t.fade>0){const k=t.dissipate;c.lineWidth=Math.max(1,2*u*(1-k));c.strokeStyle=col.accent(t.fade*(1-k));c.beginPath();c.arc(ox,oy,(8+40*k)*u,0,TAU);c.stroke();blob(c,ox,oy,(10+40*k)*u,[[0,col.core(.5*t.fade*(1-k))],[.5,col.glow(.35*t.fade)],[1,col.glow(0)]]);}
  }else if(s.archetype==='aura'){
    drawAura(c,s,col,body,ground,height,u,phase,Math.max(t.charge*.7,t.sustain),R(6));
  }
  // 4. Ground bounce light and drifting remnants.
  const bounce=Math.max(t.flash,t.sustain*.6);if(bounce>.02)blob(c,(hand.x+body.x)/2,ground,height*.22,[[0,col.glow(.28*bounce)],[1,col.glow(0)]]);
  {const rand=R(7);if(t.dissipate>0&&t.fade>0)for(let i=0;i<20;i++){const x=hand.x+(rand()-.5)*40*u+dir*rand()*30*u*t.dissipate,y=hand.y+(rand()-.5)*30*u-t.dissipate*(10+rand()*25)*u;particle(c,s.particles,col,x,y,(.6+rand()*.6)*u,rand()*6,t.fade*.7*(1-t.dissipate*.5));}}
  c.restore();
}
// Body choreography per archetype: drives the atelier rig and the Gemini pose sheet prompt.
export const CHOREOGRAPHY={
  projectile:{pose:'throw',label:'Elini kaldırıp fırlatır',prompt:'OVERHAND THROW: frames 1-2 the casting arm swings back and UP until the open palm is above the head, the other arm points at the target; frame 3 arm cocked high behind the head, torso twisted back, weight on the back foot; frame 4 whipping overhand throw, arm coming over the shoulder; frames 5-6 follow-through with the throwing arm fully extended forward at shoulder height, palm open toward the target, weight on the front foot; frames 7-8 recover to neutral.'},
  arrow:{pose:'draw',label:'Ok çeker ve bırakır',prompt:'DRAW AND LOOSE: frames 1-2 raise the bow arm (or a pointing casting arm) straight toward the target at shoulder height, the other hand pulls back to the cheek; frame 3 full draw, rear elbow high, torso side-on; frame 4 release, the drawing hand snaps backward past the ear; frames 5-6 hold the follow-through with the front arm still extended; frames 7-8 lower the arms and recover.'},
  beam:{pose:'push',label:'İki eliyle ışın iter',prompt:'TWO-HANDED BEAM PUSH: frames 1-2 both hands pulled back to one hip and cupped together, knees bent; frame 3 deeper wind-up, torso twisted away from the target; frame 4 thrust BOTH arms straight forward, palms out, wrists together; frames 5-6 hold both arms locked forward in a wide braced stance, leaning into the recoil; frames 7-8 relax.'},
  lightning:{pose:'strike',label:'Yıldırım çağırıp savurur',prompt:'CALL AND HURL LIGHTNING: frames 1-2 the casting arm rises straight up toward the sky, palm open, the other arm low for balance; frame 3 arm high overhead, body stretched tall, weight back; frame 4 the arm whips down and forward, pointing two fingers or an open palm at the target; frames 5-6 hold the arm fully extended at shoulder height toward the target, body leaning in; frames 7-8 recover to neutral.'},
  shield:{pose:'guard',label:'Kalkanı kaldırır',prompt:'RAISE A BARRIER: frames 1-2 plant the feet wide and raise the guarding forearm across the chest; frame 3 both arms rise up in front of the body; frame 4 slam the forearm and open palm forward to project a barrier; frames 5-6 braced guard with the arm raised in front of the face and chest, knees bent, leaning forward; frames 7-8 lower the arms and recover.'},
  nova:{pose:'slam',label:'Zıplayıp yere vurur',prompt:'GROUND SLAM: frames 1-2 crouch and draw both fists to the chest; frame 3 leap upward with both fists raised high overhead; frame 4 smash both fists down to the ground in a low crouch; frames 5-6 hold the low crouch with arms spread wide; frames 7-8 stand back up.'},
  orb:{pose:'raise',label:'Küreyi başının üstünde büyütüp atar',prompt:'OVERHEAD SPHERE: frames 1-2 both arms sweep upward; frame 3 both hands raised high above the head, palms up and apart as if holding a large sphere; frame 4 lean back with the arms still high; frames 5-6 hurl both hands forward and down from above the head toward the target; frames 7-8 arms lower, recovery.'},
  aura:{pose:'powerup',label:'Güç toplayıp patlatır',prompt:'POWER-UP: frames 1-2 feet apart, fists clenched at the sides; frame 3 deep crouch, arms bent, head down, gathering power; frame 4 explode upward: chest out, head up, arms flung wide and down with clenched fists; frames 5-6 hold the powered-up stance, hair and loose clothing lifted by an upward wind; frames 7-8 relax back to neutral.'}
};
export function choreographyFor(spec){return CHOREOGRAPHY[normalizeVfx(spec).archetype];}
