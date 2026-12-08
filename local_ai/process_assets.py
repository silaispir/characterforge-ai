"""Normalize cloud outputs and prepare visible layers, without loading diffusion."""
import base64,io,json,sys
from pathlib import Path
from PIL import Image, ImageChops
from image_utils import remove_edge_background
from rigging import prepare_rig,png_data

def process_images(payload):
    if payload.get('mode')=='sheet':return split_sheet(payload['image'])
    items=payload['views'];production=payload.get('production') is True
    if not isinstance(items,list) or len(items)!=(3 if production else 1):raise ValueError('Invalid view count')
    views=[];methods=[]
    for i,item in enumerate(items):
        expected=['front','side','back'][i] if production else 'front'
        if item['id']!=expected:raise ValueError('Invalid view order')
        raw=base64.b64decode(item['image'].split(',',1)[1],validate=True)
        if len(raw)>8*1024*1024:raise ValueError('Image too large')
        image=Image.open(io.BytesIO(raw))
        if max(image.size)>4096 or min(image.size)<1:raise ValueError('Invalid dimensions')
        image.load();image=image.convert('RGBA')
        # Preserve real alpha. For opaque provider output, remove only the
        # edge-connected white backdrop; white clothes inside remain intact.
        method='source-alpha'
        if image.getchannel('A').getextrema()[0]==255:
            image=remove_edge_background(image);method='edge-white'
        methods.append(method);view={'id':expected,'image':png_data(image)}
        if production:
            view['cutout']=prepare_rig(image,expected)
            view['cutout']['backgroundMethod']=method
        views.append(view)
    kit={'schemaVersion':1,'views':views,'primaryView':'front','model':payload.get('model'),
         'review':{'status':'needs-art-review','identityVerified':False,'unityVerified':False}} if production else None
    return {'image':views[0]['image'],'assetKit':kit,'backgroundMethods':methods}

def _foreground_mask(image):
    """255 where a pixel belongs to a drawing, 0 for transparent or near-white backdrop."""
    r,g,b,a=image.split()
    darkest=ImageChops.darker(ImageChops.darker(r,g),b)
    ink=darkest.point(lambda v:255 if v<230 else 0)
    solid=a.point(lambda v:255 if v>=32 else 0)
    return ImageChops.darker(ink,solid)

def _best_cut(mask,expected,limit,window,vertical):
    """Find the emptiest line near an expected grid line. Models rarely draw a
    perfectly equal grid; cutting through a gutter avoids slicing limbs."""
    best=expected;best_score=None
    lo=max(1,expected-window);hi=min(limit-1,expected+window)
    for pos in range(lo,hi+1):
        strip=mask.crop((pos,0,pos+1,mask.height)) if vertical else mask.crop((0,pos,mask.width,pos+1))
        score=(strip.histogram()[255],abs(pos-expected))
        if best_score is None or score<best_score:best,best_score=pos,score
    return best

def split_sheet(data):
    raw=base64.b64decode(data.split(',',1)[1],validate=True)
    if len(raw)>8*1024*1024:raise ValueError('Image too large')
    image=Image.open(io.BytesIO(raw))
    if max(image.size)>4096 or image.width%4 or image.height%2:raise ValueError('Grid mismatch')
    image.load();image=image.convert('RGBA');w,h=image.width//4,image.height//2
    if min(w,h)<64:raise ValueError('Frames too small')
    mask=_foreground_mask(image)
    xs=[0]+[_best_cut(mask,k*w,image.width,w//6,True) for k in (1,2,3)]+[image.width]
    ys=[0,_best_cut(mask,h,image.height,h//6,False),image.height]
    cells=[];warnings=[]
    for index in range(8):
        col=index%4;row=index//4
        cell=image.crop((xs[col],ys[row],xs[col+1],ys[row+1]))
        if cell.getchannel('A').getextrema()[0]==255:cell=remove_edge_background(cell)
        alpha=cell.getchannel('A').point(lambda a:255 if a>=32 else 0)
        bounds=alpha.getbbox()
        if bounds is None:
            warnings.append({'frame':index,'issue':'empty-frame'});cells.append(None);continue
        if bounds[0]<=1 or bounds[1]<=1 or bounds[2]>=cell.width-1 or bounds[3]>=cell.height-1:warnings.append({'frame':index,'issue':'frame-edge-contact'})
        # Horizontal anchor: alpha centre of mass, steadier than the bbox when arms swing.
        hist=[alpha.crop((x,0,x+1,alpha.height)).histogram()[255] for x in range(bounds[0],bounds[2])]
        total=sum(hist) or 1
        cx=bounds[0]+sum(i*v for i,v in enumerate(hist))/total
        cells.append((cell.crop(bounds),cx-bounds[0],bounds))
    # One shared scale keeps the character the same size in every frame.
    tallest=max((c[0].height for c in cells if c),default=0);widest=max((c[0].width for c in cells if c),default=0)
    scale=min(1.0,(h*0.9)/tallest if tallest else 1.0,(w*0.96)/widest if widest else 1.0)
    baseline=round(h*0.94)
    frames=[];atlas=Image.new('RGBA',(w*4,h*2))
    for index,item in enumerate(cells):
        frame=Image.new('RGBA',(w,h))
        if item:
            sprite,anchor,_=item
            if scale<1.0:
                sprite=sprite.resize((max(1,round(sprite.width*scale)),max(1,round(sprite.height*scale))),Image.LANCZOS);anchor*=scale
            x=round(w/2-anchor);x=max(0,min(w-sprite.width,x))
            y=max(0,baseline-sprite.height)
            frame.alpha_composite(sprite,(x,y))
        frames.append(png_data(frame));atlas.paste(frame,(index%4*w,index//4*h))
    return {'sheet':png_data(atlas),'frames':frames,'columns':4,'rows':2,'frameWidth':w,'frameHeight':h,'warnings':warnings,'aligned':True,'quality':'requires-visual-review'}

if __name__=='__main__':
    sys.stdin.reconfigure(encoding='utf-8');sys.stdout.reconfigure(encoding='utf-8')
    try:
        if '--check' in sys.argv:print(json.dumps({'ready':True}))
        else:print(json.dumps(process_images(json.load(sys.stdin)),ensure_ascii=True))
    except Exception:print(json.dumps({'error':'Image processing failed'}));sys.exit(1)
