// Pure geometry shared by preview and export. Coordinates use the canvas origin.
export function alphaBounds(data, width, height, threshold=16) {
  let left=width, top=height, right=-1, bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(data[(y*width+x)*4+3]>threshold){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  }
  return right<0 ? null : {x:left,y:top,width:right-left+1,height:bottom-top+1};
}
export function placement(width,height,bounds,size,framing='original',flip=false) {
  const visible=bounds||{x:0,y:0,width,height};
  const source=framing==='tight'?visible:{x:0,y:0,width,height};
  const padding=framing==='tight'?Math.round(size*0.04):0;
  const scale=Math.min((size-padding*2)/source.width,(size-padding*2)/source.height);
  const w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));
  const x=Math.round((size-w)/2),y=Math.round((size-h)/2);
  const visibleX=x+(visible.x-source.x)*w/source.width;
  const visibleY=y+(visible.y-source.y)*h/source.height;
  const visibleW=visible.width*w/source.width,visibleH=visible.height*h/source.height;
  return {source,x,y,width:w,height:h,pivotX:Math.max(0,Math.min(1,flip?1-(visibleX+visibleW/2)/size:(visibleX+visibleW/2)/size)),pivotY:Math.max(0,Math.min(1,1-(visibleY+visibleH)/size))};
}
