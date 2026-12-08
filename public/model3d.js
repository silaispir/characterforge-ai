// 3D model atölyesi: Tripo (kendi anahtarınla) ile görsel -> dokulu GLB -> otomatik iskelet -> hazır animasyonlar.
// Anahtar yalnızca bu sekmenin belleğinde tutulur. Görev kimlikleri localStorage'da saklanır; böylece ödenen iş kaybolmaz.
const STORE='characterforge.tripo.tasks.v1';
const PRICES={model:.4,rig:.25,animation:.1};
const LABELS={idle:'Bekleme',walk:'Yürüme',run:'Koşu',jump:'Zıplama',slash:'Kılıç savurma',shoot:'Atış',hurt:'Hasar alma',fall:'Düşme',turn:'Dönüş',climb:'Tırmanma',dive:'Dalış'};
const STEP_NAMES={model:'3D model',rig:'İskelet',anim:'Animasyonlu model'};

export function loadTasks(storage=globalThis.localStorage){
  try{const v=JSON.parse(storage?.getItem(STORE)||'{}');return v&&typeof v==='object'?v:{};}catch{return {};}
}
function saveTasks(tasks,storage=globalThis.localStorage){try{storage?.setItem(STORE,JSON.stringify(tasks));}catch{}}

export function createModel3d({root,image,toast,download,filename,fetchImpl=(...a)=>fetch(...a)}){
  const $=id=>root.querySelector('#'+id);
  let key='',tasks=loadTasks(),busy=false;const timers={};
  const els={key:$('tripo-key'),balance:$('tripo-balance'),quality:$('tripo-quality'),modelConsent:$('tripo-model-consent'),model:$('tripo-model'),rigConsent:$('tripo-rig-consent'),rig:$('tripo-rig'),anims:$('tripo-animations'),animConsent:$('tripo-anim-consent'),animConsentLabel:$('tripo-anim-consent-label'),animate:$('tripo-animate'),status:$('tripo-status'),preview:$('tripo-preview'),downloads:$('tripo-downloads'),reset:$('tripo-reset')};
  els.anims.innerHTML=Object.entries(LABELS).map(([id,label])=>`<label class="set-choice"><input type="checkbox" value="${id}"${id==='idle'||id==='walk'?' checked':''}>${label}</label>`).join('');

  async function api(route,payload={}){
    const response=await fetchImpl('/api/3d/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-Tripo-Api-Key':key},body:JSON.stringify(payload)});
    if(route==='download'){if(!response.ok){let m='Model indirilemedi.';try{m=(await response.json()).error||m;}catch{}throw new Error(m);}return response.blob();}
    let data={};try{data=await response.json();}catch{}
    if(!response.ok)throw new Error(data.error||'3D isteği tamamlanamadı.');
    return data;
  }
  const selected=()=>[...els.anims.querySelectorAll('input:checked')].map(i=>i.value);
  const status=text=>{els.status.textContent=text;};
  function sync(){
    const has=!!key,count=selected().length,done=s=>tasks[s]?.status==='success';
    els.animConsentLabel.textContent=`${count} animasyon için ~$${(PRICES.animation*count).toFixed(2)} ücretli Tripo isteğini kendi anahtarımla onaylıyorum`;
    els.balance.disabled=!has||busy;
    els.model.disabled=!has||busy||!els.modelConsent.checked||!image()||['queued','running'].includes(tasks.model?.status);
    els.rig.disabled=!has||busy||!els.rigConsent.checked||!done('model')||['queued','running'].includes(tasks.rig?.status);
    els.animate.disabled=!has||busy||!els.animConsent.checked||!done('rig')||count<1||count>5||['queued','running'].includes(tasks.anim?.status);
    els.reset.hidden=!Object.keys(tasks).length;
    els.downloads.innerHTML='';
    for(const step of ['model','rig','anim'])if(done(step)){const b=document.createElement('button');b.type='button';b.className='button plain-button';b.textContent=`⇩ ${STEP_NAMES[step]} (GLB)`;b.addEventListener('click',()=>save(step));els.downloads.append(b);}
  }
  function remember(step,patch){tasks={...tasks,[step]:{...tasks[step],...patch}};saveTasks(tasks);sync();}
  async function poll(step){
    clearTimeout(timers[step]);const task=tasks[step];if(!task||!key)return;
    try{
      const s=await api('task',{taskId:task.id});
      remember(step,{status:s.status,progress:s.progress,cost:s.cost});
      if(s.status==='success'){status(`${STEP_NAMES[step]} hazır.${s.cost?` Tripo ücreti: ${s.cost}.`:''}`);if(s.preview)showPreview(task.id);toast?.(`${STEP_NAMES[step]} hazır`);return;}
      if(s.status==='failed'||s.status==='expired'){status(s.status==='expired'?`${STEP_NAMES[step]} dosyalarının süresi doldu.`:s.error||'Tripo görevi başarısız oldu.');return;}
      status(`${STEP_NAMES[step]} hazırlanıyor… %${s.progress}`);
    }catch(error){status(error.message+' Durum 10 saniye sonra yeniden sorgulanacak (ücretsiz).');timers[step]=setTimeout(()=>poll(step),10000);return;}
    timers[step]=setTimeout(()=>poll(step),4000);
  }
  async function showPreview(id){
    try{const {image:src}=await api('preview',{taskId:id});if(src){els.preview.src=src;els.preview.hidden=false;}}catch{}
  }
  async function start(step,route,payload){
    if(busy)return;busy=true;sync();status(`${STEP_NAMES[step]} isteği gönderiliyor…`);
    try{const {taskId,estimatedCost}=await api(route,{...payload,billingConsent:true});remember(step,{id:taskId,status:'queued',progress:0,estimate:estimatedCost});status(`${STEP_NAMES[step]} sıraya alındı (tahmini ~$${estimatedCost}).`);poll(step);}
    catch(error){status(error.message+' İstek otomatik tekrarlanmadı.');}
    finally{busy=false;for(const c of [els.modelConsent,els.rigConsent,els.animConsent])c.checked=false;sync();}
  }
  async function save(step){
    try{status('GLB indiriliyor…');const blob=await api('download',{taskId:tasks[step].id});download(blob,`${filename?.()||'character'}-${step}.glb`);status('GLB indirildi. Unity, Blender veya Windows 3D Görüntüleyici ile açabilirsin.');}
    catch(error){status(error.message);}
  }
  els.key.addEventListener('input',()=>{key=els.key.value.trim();sync();if(key)for(const step of Object.keys(tasks))if(['queued','running'].includes(tasks[step].status))poll(step);});
  for(const el of [els.modelConsent,els.rigConsent,els.animConsent])el.addEventListener('change',sync);
  els.anims.addEventListener('change',event=>{if(selected().length>5){event.target.checked=false;toast?.('En fazla 5 animasyon seçebilirsin');}els.animConsent.checked=false;sync();});
  els.balance.addEventListener('click',async()=>{try{const b=await api('balance');status(`Tripo bakiyen: ${b.credits} kredi${b.amount?` (${b.amount} ${b.currency})`:''}.`);}catch(error){status(error.message);}});
  els.model.addEventListener('click',()=>{const src=image();if(!src)return status('Önce bir karakter oluştur veya PNG yükle.');tasks={};saveTasks(tasks);els.preview.hidden=true;start('model','model',{image:src,quality:els.quality.value});});
  els.rig.addEventListener('click',()=>start('rig','rig',{modelTask:tasks.model.id}));
  els.animate.addEventListener('click',()=>{const list=selected();start('anim','animate',{rigTask:tasks.rig.id,animations:list,approvedAnimations:list.length});});
  els.reset.addEventListener('click',()=>{for(const t of Object.values(timers))clearTimeout(t);tasks={};saveTasks(tasks);els.preview.hidden=true;status('3D görevleri temizlendi.');sync();});
  window.addEventListener('pagehide',()=>{key='';els.key.value='';});
  if(tasks.model?.status==='success')status('Önceki 3D modelin kayıtlı. İndirmek veya devam etmek için Tripo anahtarını gir.');
  sync();
  return {sync,tasks:()=>tasks};
}
