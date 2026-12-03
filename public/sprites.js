// Procedurally drawn demo assets. These are deliberately not represented as AI outputs.
export const SAMPLES = [
  { id:'witch', name:'Luna — Orman Simyacısı', short:'Luna', role:'Simyacı', palette:['#9369dc','#50d7c1','#e8bc76','#302a4c'], description:'Büyülü bir ormanda yaşayan genç bir simyacı. Gümüş saçları, büyük mor şapkası ve altın detaylı pelerini var. Elinde parlayan turkuaz bir iksir taşıyor. Sevimli ama gizemli, maceraya hazır.' },
  { id:'knight', name:'Atlas — Ay Şövalyesi', short:'Atlas', role:'Şövalye', palette:['#8b9ec0','#e4b97d','#bd687f','#29344c'], description:'Kayıp bir krallığın ay şövalyesi. Gümüş zırh, koyu kırmızı pelerin ve altın süslemeler. Büyük kılıcını yanında tutuyor. Cesur, sakin ve koruyucu bir kahraman.' },
  { id:'ranger', name:'Fern — Orman Koruyucusu', short:'Fern', role:'Koruyucu', palette:['#66a380','#c4dc8d','#dbad78','#263f37'], description:'Kadim ormanı koruyan kızıl saçlı bir izci. Yeşil kapüşon, deri botlar, yaprak süsleri ve ahşap asa. Çevik ve meraklı. Doğayla uyumlu bir macera oyunu karakteri.' },
  { id:'rogue', name:'Nyx — Yıldız Gezgini', short:'Nyx', role:'Gezgin', palette:['#ba80aa','#8bd4de','#e8c38d','#3d294b'], description:'Yıldızlar arasında yolculuk eden gizemli bir gezgin. Pembe-mor pelerin, beyaz saçlar ve ışıldayan bir yıldız asası. Küçük çantasında gök taşları taşıyor. Sakin ve hayalperest.' }
];
export function createSprite(type='witch', colors=SAMPLES[0].palette) {
  const c=document.createElement('canvas'); c.width=64; c.height=64;
  const x=c.getContext('2d'), [main,accent,gold,dark]=colors;
  const rect=(a,b,w,h,color)=>{x.fillStyle=color;x.fillRect(a,b,w,h);};
  const poly=(points,color)=>{x.fillStyle=color;x.beginPath();points.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();};
  const outline='#171824',skin='#f1c3a5',shade='#c78e87',hair=type==='ranger'?'#c37755':'#d9d9e9';
  // Layered cape, boots, tunic, hair and face on an integer pixel grid.
  poly([[23,28],[38,28],[41,39],[44,51],[39,54],[34,51],[30,54],[23,52],[18,53],[20,43]],outline);
  poly([[24,30],[37,30],[39,40],[42,50],[36,49],[32,52],[25,50],[20,51],[23,40]],dark);
  poly([[25,31],[29,34],[25,47],[23,49],[24,40]],main);
  poly([[36,32],[38,39],[40,47],[37,45],[34,35]],main);
  rect(25,48,6,10,outline);rect(33,48,6,10,outline);
  rect(26,49,4,6,dark);rect(34,49,4,6,dark);rect(24,56,7,3,outline);rect(33,56,8,3,outline);
  rect(25,56,5,2,gold);rect(34,56,5,2,gold);
  poly([[26,30],[36,30],[37,42],[35,49],[26,49],[24,43]],outline);
  poly([[27,31],[35,31],[36,41],[34,48],[27,48],[25,42]],main);
  rect(29,33,2,11,gold);rect(31,33,1,11,dark);rect(25,42,12,3,dark);rect(29,42,4,3,gold);rect(30,43,2,1,outline);
  poly([[25,31],[21,33],[20,39],[23,42],[26,38],[28,34]],outline);
  poly([[25,32],[22,34],[21,38],[23,40],[25,37],[27,34]],main);
  poly([[35,31],[39,32],[42,37],[40,41],[37,38],[34,34]],outline);
  poly([[36,32],[38,33],[41,37],[39,39],[37,37],[35,34]],main);
  rect(21,38,4,4,skin);rect(39,37,4,3,skin);rect(22,41,3,1,shade);
  poly([[24,18],[38,18],[40,25],[38,33],[35,34],[24,32],[22,26]],outline);
  poly([[25,19],[37,19],[38,25],[36,32],[25,31],[23,26]],hair);
  rect(25,23,12,6,skin);rect(27,28,8,3,skin);rect(25,25,1,3,shade);rect(34,27,3,2,shade);
  rect(27,24,2,2,outline);rect(34,24,2,2,outline);rect(27,24,1,1,'#fff');rect(34,24,1,1,'#fff');rect(30,28,3,1,shade);
  rect(24,21,4,4,hair);rect(28,20,7,3,hair);rect(36,21,2,6,hair);rect(23,26,2,6,hair);rect(37,27,2,5,hair);
  if(type==='witch'||type==='rogue') {
    poly([[17,20],[22,17],[26,8],[32,5],[36,7],[36,10],[33,10],[35,15],[39,18],[44,20],[44,22],[17,22]],outline);
    poly([[20,19],[24,17],[28,9],[32,7],[34,8],[31,10],[33,16],[39,19],[42,20],[20,20]],main);
    poly([[28,10],[30,9],[28,17],[24,18]],'#c4a4ed');
    poly([[24,17],[35,17],[39,19],[22,19]],dark);rect(30,17,4,3,gold);rect(31,18,2,1,main);
    rect(20,21,22,1,main);rect(22,22,18,1,dark);
  } else if(type==='knight') {
    poly([[24,19],[24,15],[28,12],[35,12],[39,16],[39,25],[36,25],[36,22],[26,22],[26,25],[23,25]],outline);
    poly([[25,18],[26,15],[29,13],[34,13],[37,16],[38,21],[25,21]],main);
    rect(29,14,2,7,'#c9d9e7');rect(24,20,15,2,gold);rect(30,11,4,3,gold);
    rect(27,33,8,6,'#b9c8db');rect(28,34,1,4,'#edf0ef');rect(33,34,1,4,dark);rect(29,46,5,2,'#c9d9e7');
  } else {
    poly([[21,23],[22,17],[27,12],[34,12],[39,17],[41,24],[37,23],[35,19],[27,19],[24,24]],outline);
    poly([[23,21],[24,17],[28,13],[33,13],[37,17],[39,22],[36,21],[34,17],[27,18],[25,22]],main);
    rect(29,14,2,3,accent);rect(31,15,2,2,accent);
  }
  if(type==='knight') {
    rect(43,29,2,26,outline);rect(43,30,1,21,'#c5d6e1');rect(41,28,6,2,gold);rect(43,24,2,5,dark);rect(42,24,4,1,gold);
  } else if(type==='ranger'||type==='rogue') {
    rect(44,22,2,34,outline);rect(44,23,1,32,gold);
    poly([[45,11],[47,16],[52,18],[47,20],[45,25],[43,20],[38,18],[43,16]],outline);
    poly([[45,13],[46,17],[50,18],[46,19],[45,23],[44,19],[40,18],[44,17]],accent);rect(44,17,2,3,'#edf9ed');
  } else {
    rect(42,32,5,2,outline);rect(43,33,3,3,accent);rect(42,36,5,1,outline);rect(40,37,9,7,outline);rect(41,38,7,6,accent);rect(42,38,2,3,'#b7fff0');rect(42,44,5,1,dark);rect(42,31,5,1,gold);
  }
  // Small embroidered accents and floating magic pixels are part of the sample.
  rect(27,39,1,1,gold);rect(34,39,1,1,gold);rect(25,46,1,2,gold);rect(35,46,1,1,gold);
  rect(48,28,1,3,accent);rect(47,29,3,1,accent);rect(16,30,1,1,gold);rect(50,42,1,1,accent);rect(17,44,2,1,main);
  return c;
}
