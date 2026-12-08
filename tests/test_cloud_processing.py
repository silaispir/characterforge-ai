import sys,unittest,base64,io
from pathlib import Path
from PIL import Image,ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'local_ai'))
from process_assets import process_images,split_sheet
from rigging import png_data

class CloudProcessingTests(unittest.TestCase):
    def test_opaque_cloud_image_becomes_png_alpha_without_loading_diffusion(self):
        image=Image.new('RGB',(100,150),'white');d=ImageDraw.Draw(image);d.rectangle((30,20,70,135),fill='blue')
        result=process_images({'views':[{'id':'front','image':png_data(image)}]})
        out=Image.open(io.BytesIO(base64.b64decode(result['image'].split(',')[1])))
        self.assertEqual(out.mode,'RGBA');self.assertEqual(out.getpixel((0,0))[3],0);self.assertEqual(out.getpixel((50,80))[3],255);self.assertIsNone(result['assetKit'])
    def test_sprite_sheet_frames_keep_grid_order_geometry_and_transparency(self):
        sheet=Image.new('RGB',(256,256),'white');d=ImageDraw.Draw(sheet)
        colors=[(i*30,80,160) for i in range(8)]
        for i,color in enumerate(colors):
            x=i%4*64;y=i//4*128;d.rectangle((x+20,y+10,x+40,y+115),fill=color)
        result=split_sheet(png_data(sheet));self.assertEqual(len(result['frames']),8);self.assertEqual((result['frameWidth'],result['frameHeight']),(64,128));self.assertEqual(result['warnings'],[])
        for i,data in enumerate(result['frames']):
            f=Image.open(io.BytesIO(base64.b64decode(data.split(',')[1])));self.assertEqual(f.getpixel((30,50))[:3],colors[i]);self.assertEqual(f.getpixel((0,0))[3],0)
    def test_uneven_model_grid_is_cut_at_gutters_and_feet_share_a_baseline(self):
        sheet=Image.new('RGB',(256,256),'white');d=ImageDraw.Draw(sheet)
        # Poses drift across the equal 64px grid lines and stand at different heights.
        for i in range(8):
            x=i%4*64+(6 if i%2 else -6)+24;y=i//4*128+(5 if i%2 else 20)
            d.rectangle((max(0,x),y,max(0,x)+16,y+90),fill=(200,40,40))
        result=split_sheet(png_data(sheet));bottoms=[]
        for data in result['frames']:
            f=Image.open(io.BytesIO(base64.b64decode(data.split(',')[1])));box=f.getchannel('A').getbbox()
            self.assertIsNotNone(box);self.assertEqual(box[2]-box[0],17);bottoms.append(box[3])
        self.assertEqual(len(set(bottoms)),1)
    def test_bad_grid_and_empty_frames_are_not_accepted_as_valid_animation(self):
        with self.assertRaises(ValueError):split_sheet(png_data(Image.new('RGB',(255,256),'white')))
        out=split_sheet(png_data(Image.new('RGB',(256,256),'white')));self.assertEqual(len(out['warnings']),8);self.assertEqual(out['warnings'][0]['issue'],'empty-frame')

if __name__=='__main__':unittest.main()
