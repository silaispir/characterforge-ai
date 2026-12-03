import sys,unittest,base64,io
from pathlib import Path
from PIL import Image,ImageChops,ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'local_ai'))
from rigging import prepare_rig,PARTS

class RiggingTests(unittest.TestCase):
    def test_layers_reconstruct_exact_visible_source_without_duplicating_pixels(self):
        im=Image.new('RGBA',(128,192));d=ImageDraw.Draw(im)
        d.rectangle((25,10,105,180),fill=(80,120,160,180))
        kit=prepare_rig(im);out=Image.new('RGBA',im.size);masks=[]
        for layer in kit['layers']:
            tile=Image.open(io.BytesIO(base64.b64decode(layer['image'].split(',')[1])))
            a,b,c,e=layer['rect'];out.alpha_composite(tile,(a,b));masks.append(layer['id'])
            self.assertEqual(tile.size,(c-a,e-b));self.assertEqual(len(layer['pivot']),2)
        self.assertEqual(set(masks),set(PARTS))
        self.assertIsNone(ImageChops.difference(im,out).getbbox())
        self.assertFalse(kit['hiddenSurfacesGenerated']);self.assertFalse(kit['review']['anatomyVerified'])
    def test_empty_output_is_rejected_and_edge_cutoff_is_flagged(self):
        with self.assertRaises(ValueError):prepare_rig(Image.new('RGBA',(64,64)))
        kit=prepare_rig(Image.new('RGBA',(64,64),'red'))
        self.assertIn('frame-edge-contact',kit['review']['warnings'])

if __name__=='__main__':unittest.main()
