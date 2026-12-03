import sys
from pathlib import Path
import unittest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'local_ai'))
from image_utils import remove_edge_background
from segment import pixelize

class BackgroundTests(unittest.TestCase):
    def test_edge_white_removed_but_enclosed_white_preserved(self):
        image = Image.new('RGB', (7, 7), 'white')
        for y in range(1, 6):
            for x in range(1, 6):
                image.putpixel((x, y), (75, 30, 100))
        image.putpixel((3, 3), (255, 255, 255))
        out = remove_edge_background(image)
        self.assertEqual(out.getpixel((0, 0))[3], 0)
        self.assertEqual(out.getpixel((3, 3))[3], 255)
        self.assertEqual(out.getpixel((2, 2)), (75, 30, 100, 255))
        self.assertEqual(image.mode, 'RGB')

    def test_colored_edge_is_preserved_and_existing_alpha_survives(self):
        image = Image.new('RGBA', (3, 3), (20, 150, 80, 255))
        image.putpixel((1, 1), (255, 255, 255, 128))
        out = remove_edge_background(image)
        self.assertEqual(out.getpixel((0, 0))[3], 255)
        self.assertEqual(out.getpixel((1, 1))[3], 128)

    def test_pixel_output_has_a_fixed_grid_and_binary_alpha(self):
        image = Image.new('RGBA', (16, 16), (100, 50, 170, 255))
        for y in range(8):
            for x in range(8):
                image.putpixel((x,y),(20,150,150,0))
        result = pixelize(image,grid=4,colors=4)
        self.assertEqual(result.size,(16,16))
        self.assertEqual(set(result.getchannel('A').getdata()),{0,255})
        for y in range(0,16,4):
            for x in range(0,16,4):
                self.assertEqual(len(set(result.crop((x,y,x+4,y+4)).getdata())),1)

if __name__ == '__main__':
    unittest.main()
