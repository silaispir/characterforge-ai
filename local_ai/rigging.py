"""Visible-pixel cutout preparation. Heuristic geometry, not learned pose inference.

No hidden body surfaces are invented. Original pixels are partitioned exactly;
an artist can replace masks/pivots in the exported kit before release.
"""
import base64
import io
from PIL import Image

PARTS = ['head','body','leftUpperArm','leftForearm','rightUpperArm','rightForearm',
         'leftThigh','leftShin','rightThigh','rightShin']

def png_data(image):
    b=io.BytesIO();image.save(b,format='PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()

def prepare_rig(image, direction='front'):
    image=image.convert('RGBA');alpha=image.getchannel('A')
    bounds=alpha.point(lambda a:255 if a>=32 else 0).getbbox()
    if not bounds:raise ValueError('Üretilen karakterin görünür pikseli yok.')
    x0,y0,x1,y1=bounds;w,h=x1-x0,y1-y0
    # Generic humanoid proportions in the detected foreground bounds. These are
    # explicit estimates, editable in the JSON/Unity hierarchy; never AI landmarks.
    head,hip,arms=.22,.51,.24
    skeleton={'head':head,'hip':hip,'arms':arms}
    anchors=[(.5,.19),(.5,hip),(.28,.24),(.17,.365),(.72,.24),(.83,.365),(.38,hip),(.38,.755),(.62,hip),(.62,.755)]
    parents=[1,-1,1,2,1,4,1,6,1,8]
    masks=[Image.new('L',image.size,0) for _ in PARTS]
    mp=[m.load() for m in masks];ap=alpha.load()
    for y in range(y0,y1):
        v=(y-y0)/max(1,h)
        # Arm boundary tapers toward the hands; pelvis never belongs to an arm.
        edge=.32-.12*min(1,max(0,(v-head)/(hip-head)))
        for x in range(x0,x1):
            a=ap[x,y]
            if not a:continue
            u=(x-x0)/max(1,w)
            if v<head:i=0
            elif v<hip and (u<edge or u>1-edge):i=(2 if u<.5 else 4)+(1 if v>.365 else 0)
            elif v<hip+.10:i=1
            else:i=(6 if u<.5 else 8)+(1 if v>.755 else 0)
            mp[i][x,y]=a
    layers=[]
    for i,(name,mask) in enumerate(zip(PARTS,masks)):
        rect=mask.getbbox()
        if not rect:continue
        layer=image.copy();layer.putalpha(mask);a,b,c,d=rect
        px=x0+anchors[i][0]*w;py=y0+anchors[i][1]*h
        layers.append({'id':name,'bone':i,'parent':parents[i],'rect':list(rect),
                       'pivot':[px,py],'image':png_data(layer.crop(rect))})
    foreground=sum(1 for a in alpha.getdata() if a>=32)
    warnings=[]
    if x0<=2 or y0<=2 or x1>=image.width-2 or y1>=image.height-2:warnings.append('frame-edge-contact')
    if foreground/(image.width*image.height)<.08:warnings.append('small-foreground')
    if len(layers)<10:warnings.append('missing-visible-parts')
    if w/h>.85:warnings.append('wide-silhouette-check-anatomy')
    return {'schemaVersion':1,'direction':direction,'width':image.width,'height':image.height,
            'bounds':list(bounds),'rig':skeleton,'layers':layers,
            'provenance':'visible-pixel-heuristic','hiddenSurfacesGenerated':False,
            'review':{'status':'needs-art-review','warnings':warnings,'anatomyVerified':False,
                      'directionVerified':False,'unityVerified':False}}
