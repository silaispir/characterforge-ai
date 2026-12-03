export function moveActor(position,input,delta,width=900,height=440){
  const length=Math.hypot(input.x,input.y),dt=Math.max(0,Math.min(.05,delta));
  const scale=length?180*dt/Math.max(1,length):0;
  return {x:Math.max(40,Math.min(width-40,position.x+input.x*scale)),y:Math.max(95,Math.min(height-35,position.y+input.y*scale))};
}
export function collectNearby(position,items,radius=34){return items.map(item=>item.collected?item:{...item,collected:Math.hypot(item.x-position.x,item.y-position.y)<=radius});}
export function createTestScene({canvas,settings,drawActor,onStart,toast}){
  const c=canvas.getContext('2d'),cell=document.createElement('canvas');cell.width=cell.height=256;
  const keys=new Set();let position={x:450,y:330},items=[],time=0,last=0,raf=null,running=false,held=null,heldSince=0;
  const status=document.getElementById('demo-status'),startButton=document.getElementById('demo-start');
  const input=()=>held||{x:Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),y:Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))};
  function update(){const n=items.filter(i=>i.collected).length,text=n===3?'3 / 3 anı izi bulundu · Gözlemevinin kapısı açıldı.':`${n} / 3 anı izi · ${running?'WASD / yön tuşlarıyla yürü.':'Denemeyi başlatıp ışıklı izlere yürü.'}`;if(status.textContent!==text)status.textContent=text;}
  function draw(moving=false){
    const {width:w,height:h}=canvas;
    c.clearRect(0,0,w,h);const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#182e36');bg.addColorStop(.55,'#202635');bg.addColorStop(1,'#263542');c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.strokeStyle='#53617155';c.lineWidth=70;c.lineCap='round';c.beginPath();c.moveTo(90,400);c.bezierCurveTo(180,220,440,330,705,110);c.stroke();
    c.strokeStyle='#91a5b80e';c.lineWidth=1;for(let x=0;x<w;x+=45){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let y=0;y<h;y+=45){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
    c.fillStyle='#a4b1c517';for(const [x,y,r] of [[70,100,45],[130,55,35],[830,340,55],[70,310,35]]){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
    c.fillStyle='#111f2b';c.fillRect(680,35,130,65);c.strokeStyle=items.every(i=>i.collected)?'#c9e99b':'#65728f';c.lineWidth=2;c.strokeRect(680,35,130,65);c.fillStyle='#d8d9e5';c.font='14px system-ui';c.textAlign='center';c.fillText('GÖZLEMEVİ',745,25);c.fillStyle=items.every(i=>i.collected)?'#bddd8c':'#8894b0';c.fillText(items.every(i=>i.collected)?'KAPI AÇIK':'3 ANI İZİ GEREKLİ',745,74);
    for(const item of items){if(item.collected)continue;c.save();c.translate(item.x,item.y);c.rotate(Math.PI/4);c.fillStyle='#bbd2fa';c.shadowColor='#b8c8ff';c.shadowBlur=16;c.fillRect(-7,-7,14,14);c.restore();}
    const v=settings(),index=Math.floor(time*v.fps)%v.count;
    drawActor(cell,moving?'walk':'idle',index);const size=190;
    c.fillStyle='#090f2340';c.beginPath();c.ellipse(position.x,position.y,21,7,0,0,Math.PI*2);c.fill();
    c.drawImage(cell,position.x-size*.5,position.y-size*.84,size,size);
    c.fillStyle='#d2dbe8';c.font='12px system-ui';c.textAlign='left';c.fillText('UNUTAN KÖY · HAREKET TESTİ',20,h-18);
  }
  function pause(){running=false;keys.clear();held=null;if(raf!==null)cancelAnimationFrame(raf);raf=null;startButton.textContent='Denemeyi başlat';update();}
  function tick(now){if(!running)return;const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;time+=dt;const vector=input(),moving=Boolean(vector.x||vector.y);position=moveActor(position,vector,dt,canvas.width,canvas.height);items=collectNearby(position,items);try{draw(moving);}catch(error){pause();toast(error.message||'Karakter önizlenemedi.',true);return;}update();raf=requestAnimationFrame(tick);}
  function start(){onStart();canvas.focus();if(running)return;running=true;last=performance.now();startButton.textContent='Denemeyi duraklat';raf=requestAnimationFrame(tick);update();}
  function reset(){position={x:450,y:330};items=[{x:220,y:170},{x:690,y:200},{x:500,y:340}].map(i=>({...i,collected:false}));time=0;draw();update();}
  canvas.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();keys.add(key);if(!running)start();}});
  canvas.addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());});canvas.addEventListener('blur',()=>{keys.clear();held=null;});
  startButton.addEventListener('click',()=>{if(running){pause();draw();}else start();});
  document.getElementById('demo-reset').addEventListener('click',()=>{pause();reset();});
  for(const button of document.querySelectorAll('[data-move]')){
    const [x,y]=button.dataset.move.split(',').map(Number);
    button.addEventListener('pointerdown',()=>{start();held={x,y};heldSince=performance.now();});
    button.addEventListener('click',()=>{start();if(performance.now()-heldSince<180){for(let i=0;i<5;i++)position=moveActor(position,{x,y},.05,canvas.width,canvas.height);items=collectNearby(position,items);draw(true);update();}});
  }
  window.addEventListener('pointerup',()=>{held=null;});window.addEventListener('pointercancel',()=>{held=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {open(){pause();reset();},pause,refresh(){if(!running)draw();}};
}
