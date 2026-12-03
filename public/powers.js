const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const POWER_NAMES={luna:'Anı Damlası',sera:'Yankı Oku',aras:'Zaman Kalkanı',veyra:'Tutulma'};
export const POWER_COLORS={luna:'#71e1d2',sera:'#9be38c',aras:'#e8bd74',veyra:'#b49aef'};
export function powerTiming(phase){const p=Math.max(0,Math.min(1,phase));return {charge:smooth(.06,.32,p)*(1-smooth(.72,.96,p)),release:smooth(.38,.46,p)*(1-smooth(.78,.94,p)),travel:smooth(.42,.82,p)};}
export function renderPower(canvas,profile,phase,anchors){
  if(profile?.enabled===false)return;
  const c=canvas.getContext('2d'),size=canvas.width,{charge,release,travel}=powerTiming(phase);if(charge<=0)return;
  const color=/^#[0-9a-f]{6}$/i.test(profile?.color||'')?profile.color:'#73d9c5';
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)),rgba=a=>`rgba(${rgb.join(',')},${a})`;
  const hands=anchors?.hands?anchors.hands.map(h=>({x:anchors.flip?size-h.x:h.x,y:h.y})):[{x:size*.35,y:size*.43},{x:size*.65,y:size*.43}];
  function glow(x,y,r,strength=1){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(.75*strength));g.addColorStop(.25,rgba(.4*strength));g.addColorStop(1,rgba(0));c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
  c.save();if(anchors?.flip){c.translate(size,0);c.scale(-1,1);}c.globalAlpha=charge;c.lineWidth=Math.max(1,size*.003);c.strokeStyle=rgba(.8);c.fillStyle=rgba(.9);
  for(const h of hands){glow(h.x,h.y,size*.045*charge);c.beginPath();c.arc(h.x,h.y,size*.014*charge,0,Math.PI*2);c.stroke();}
  const palm=hands[1],x=palm.x+size*.18*travel,y=palm.y-size*.035*Math.sin(travel*Math.PI),r=size*.024;
  if(profile?.type==='aras'){
    const cx=size*.5,cy=size*.48,rad=size*.16*charge;c.save();c.translate(cx,cy);c.rotate(phase*Math.PI*.7);c.beginPath();c.arc(0,0,rad,0,Math.PI*2);c.stroke();c.beginPath();c.arc(0,0,rad*.83,0,Math.PI*2);c.stroke();for(let i=0;i<12;i++){c.save();c.rotate(i*Math.PI/6);c.fillRect(rad-2,-size*.006,size*.018,size*.012);c.restore();}c.beginPath();c.moveTo(0,-rad*.65);c.lineTo(0,0);c.lineTo(rad*.42,0);c.stroke();c.restore();glow(cx,cy,rad*.8,.16);
  }else if(profile?.type==='veyra'){
    const cx=palm.x+size*.12,cy=palm.y-size*.05,rad=size*.065*charge;glow(cx,cy,rad*2,.65);c.fillStyle='#111426';c.beginPath();c.arc(cx,cy,rad,0,Math.PI*2);c.fill();c.strokeStyle=rgba(.95);c.stroke();c.beginPath();c.ellipse(cx,cy,rad*1.4,rad*.45,-phase*2,0,Math.PI*2);c.stroke();
  }else if(profile?.type==='sera'){
    c.globalAlpha=release;c.strokeStyle=rgba(.9);c.lineWidth=size*.005;c.beginPath();c.moveTo(palm.x,palm.y);c.lineTo(x,y);c.stroke();c.beginPath();c.moveTo(x-size*.018,y-size*.012);c.lineTo(x,y);c.lineTo(x-size*.018,y+size*.012);c.stroke();for(let i=0;i<5;i++){const px=palm.x+(x-palm.x)*i/5,py=palm.y+(y-palm.y)*i/5+Math.sin(i+phase*9)*size*.012;c.save();c.translate(px,py);c.rotate(i*.8+phase);c.fillStyle=rgba(.8);c.beginPath();c.ellipse(0,0,size*.012,size*.005,0,0,Math.PI*2);c.fill();c.restore();}glow(x,y,r*2,.8);
  }else{
    c.globalAlpha=release;glow(x,y,r*2.5);c.fillStyle='#e5fff8';c.beginPath();c.arc(x,y,r*.45,0,Math.PI*2);c.fill();for(let i=1;i<6;i++){c.fillStyle=rgba((1-i/6)*.75);c.beginPath();c.arc(x-size*.016*i,y+Math.sin(i+phase*14)*size*.009,r*(.4-i*.045),0,Math.PI*2);c.fill();}
  }
  c.restore();
}
