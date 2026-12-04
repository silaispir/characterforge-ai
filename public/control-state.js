import {characterProductionPlan} from './production.js';

export function characterControlState({project,characterId,busy,processingState,planChanged}){
  if(busy)return {disabled:true,label:'Üretim sürüyor',reason:'Devam eden işlem tamamlanınca bu düğme yeniden açılır.'};
  if(!project)return {disabled:true,label:'AI hareketlerini üret',reason:'Önce bir proje planı oluştur veya kayıtlı projeyi aç.'};
  if(processingState==='loading')return {disabled:true,label:'Bağlantı kontrol ediliyor…',reason:'Görsel işleme bağlantısı denetleniyor.'};
  if(processingState!=='ready')return {disabled:true,label:'Bağlantı bekleniyor',reason:'Bağlantıyı yeniden dene düğmesini kullan. Anahtarını tekrar girmen gerekmez.'};
  if(planChanged)return {disabled:true,label:'Planı güncelle',reason:'Proje ayarları değişti. Önce üretim planını yeniden hazırla.'};
  const plan=characterProductionPlan(project,characterId);
  if(!plan.imageRequests)return {disabled:true,label:'Hareketler hazır',reason:'Hazır hareketi seçebilir veya Düzenle penceresinden tek klibi yenileyebilirsin.'};
  return {disabled:false,label:'AI hareketlerini üret',reason:`${plan.imageRequests} eksik görsel isteği var. İstek sayısını sonraki pencerede onaylayacaksın.`};
}

export function syncCharacterControls(container,state){
  for(const button of container.querySelectorAll('[data-character-action]')){
    const next=characterControlState({...state,characterId:button.dataset.characterAction});
    button.disabled=next.disabled;button.textContent=next.label;button.title=next.reason;
    const note=container.querySelector('[data-control-reason="'+button.dataset.characterAction+'"]');if(note)note.textContent=next.reason;
  }
}
