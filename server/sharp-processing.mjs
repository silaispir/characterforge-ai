let sharp;
async function loadSharp(){sharp??=(await import('sharp')).default;return sharp;}
import {HttpError} from './domain.mjs';

const pngData=bytes=>'data:image/png;base64,'+bytes.toString('base64');
async function raster(data){
  await loadSharp();
  if(typeof data!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data))throw new HttpError(502,'Görsel biçimi geçersiz.');
  const bytes=Buffer.from(data.split(',')[1],'base64');
  if(bytes.length>8*1024*1024)throw new HttpError(502,'Görsel boyutu sınırı aşıldı.');
  const {data:pixels,info}=await sharp(bytes,{limitInputPixels:4096*4096}).rotate().ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.width>4096||info.height>4096)throw new HttpError(502,'Görsel en fazla 4096 piksel olabilir.');
  return {pixels,width:info.width,height:info.height};
}
export function removeEdgeWhite(pixels,width,height){
  // Retain genuine alpha. Otherwise flood only white connected to an edge.
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<255)return 'source-alpha';
  const seen=new Uint8Array(width*height),queue=new Uint32Array(width*height);let head=0,tail=0;
  function visit(i){if(seen[i])return;seen[i]=1;const p=i*4,r=pixels[p],g=pixels[p+1],b=pixels[p+2];if(Math.min(r,g,b)>=230&&Math.max(r,g,b)-Math.min(r,g,b)<=24)queue[tail++]=i;}
  for(let x=0;x<width;x++){visit(x);visit((height-1)*width+x);}for(let y=0;y<height;y++){visit(y*width);visit(y*width+width-1);}
  while(head<tail){const i=queue[head++],x=i%width,y=Math.floor(i/width);pixels[i*4+3]=0;if(x)visit(i-1);if(x+1<width)visit(i+1);if(y)visit(i-width);if(y+1<height)visit(i+width);}
  return 'edge-white';
}
const encode=(pixels,width,height)=>sharp(pixels,{raw:{width,height,channels:4}}).png().toBuffer();
export async function processVercelImages(payload){
  if(payload.mode!=='sheet'){
    if(payload.production||payload.views?.length!==1)throw new HttpError(400,'Yayın sürümünde proje atölyesinden tek kimlik çizimi üret.');
    const {pixels,width,height}=await raster(payload.views[0].image),method=removeEdgeWhite(pixels,width,height);
    return {image:pngData(await encode(pixels,width,height)),assetKit:null,backgroundMethods:[method]};
  }
  const {pixels,width,height}=await raster(payload.image);
  if(width%4||height%2||width/4<64||height/2<64)throw new HttpError(502,'Animasyon 4 × 2 kare ızgarasına uymuyor.');
  const w=width/4,h=height/2,atlas=Buffer.alloc(pixels.length),frames=[],warnings=[];
  for(let index=0;index<8;index++){
    const cell=Buffer.alloc(w*h*4),x=index%4*w,y=Math.floor(index/4)*h;
    for(let row=0;row<h;row++)pixels.copy(cell,row*w*4,((y+row)*width+x)*4,((y+row)*width+x+w)*4);
    removeEdgeWhite(cell,w,h);let minX=w,minY=h,maxX=-1,maxY=-1;
    for(let py=0;py<h;py++)for(let px=0;px<w;px++)if(cell[(py*w+px)*4+3]>=32){minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);}
    if(maxX<0)warnings.push({frame:index,issue:'empty-frame'});
    else if(minX<=1||minY<=1||maxX>=w-2||maxY>=h-2)warnings.push({frame:index,issue:'frame-edge-contact'});
    frames.push(pngData(await encode(cell,w,h)));
    for(let row=0;row<h;row++)cell.copy(atlas,((y+row)*width+x)*4,row*w*4,(row+1)*w*4);
  }
  return {sheet:pngData(await encode(atlas,width,height)),frames,columns:4,rows:2,frameWidth:w,frameHeight:h,warnings,quality:'requires-visual-review'};
}
