"""Normalize cloud outputs and prepare visible layers, without loading diffusion."""
import base64,io,json,sys
from pathlib import Path
from PIL import Image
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

def split_sheet(data):
    raw=base64.b64decode(data.split(',',1)[1],validate=True)
    if len(raw)>8*1024*1024:raise ValueError('Image too large')
    image=Image.open(io.BytesIO(raw))
    if max(image.size)>4096 or image.width%4 or image.height%2:raise ValueError('Grid mismatch')
    image.load();image=image.convert('RGBA');w,h=image.width//4,image.height//2
    if min(w,h)<64:raise ValueError('Frames too small')
    frames=[];warnings=[];atlas=Image.new('RGBA',image.size)
    for index in range(8):
        x=index%4*w;y=index//4*h;cell=image.crop((x,y,x+w,y+h))
        if cell.getchannel('A').getextrema()[0]==255:cell=remove_edge_background(cell)
        bounds=cell.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox()
        if bounds is None:warnings.append({'frame':index,'issue':'empty-frame'})
        elif bounds[0]<=1 or bounds[1]<=1 or bounds[2]>=w-1 or bounds[3]>=h-1:warnings.append({'frame':index,'issue':'frame-edge-contact'})
        frames.append(png_data(cell));atlas.paste(cell,(x,y))
    return {'sheet':png_data(atlas),'frames':frames,'columns':4,'rows':2,'frameWidth':w,'frameHeight':h,'warnings':warnings,'quality':'requires-visual-review'}

if __name__=='__main__':
    sys.stdin.reconfigure(encoding='utf-8');sys.stdout.reconfigure(encoding='utf-8')
    try:
        if '--check' in sys.argv:print(json.dumps({'ready':True}))
        else:print(json.dumps(process_images(json.load(sys.stdin)),ensure_ascii=True))
    except Exception:print(json.dumps({'error':'Image processing failed'}));sys.exit(1)
