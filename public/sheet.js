export function sheetRect(width,height,columns,rows,row,frame){
  if(!Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1||!Number.isInteger(columns)||![4,6,8,12,16].includes(columns)||!Number.isInteger(rows)||rows<1||rows>16||width%columns||height%rows||!Number.isInteger(row)||row<0||row>=rows||!Number.isInteger(frame)||frame<0||frame>=columns)throw new Error('Görsel boyutları kare ızgarasına tam bölünmeli; satır ve sütunları kontrol et.');
  return {x:frame*width/columns,y:row*height/rows,width:width/columns,height:height/rows};
}
export function sheetFrameRect(width,height,columns,rows,row,frame,count=columns){
  if(!Number.isInteger(frame)||frame<0||frame>=count)throw new Error('Geçersiz kare sırası.');
  return sheetRect(width,height,columns,rows,row+Math.floor(frame/columns),frame%columns);
}
export function drawSheetFrame(canvas,image,columns,rows,row,frame,flip=false,count=columns){
  const rect=sheetFrameRect(image.width,image.height,columns,rows,row,frame,count),size=canvas.width,c=canvas.getContext('2d'),scale=Math.min(size/rect.width,size/rect.height),w=rect.width*scale,h=rect.height*scale;
  c.clearRect(0,0,size,size);c.imageSmoothingEnabled=false;c.save();if(flip){c.translate(size,0);c.scale(-1,1);}c.drawImage(image,rect.x,rect.y,rect.width,rect.height,(size-w)/2,(size-h)/2,w,h);c.restore();
}
