import sys
from pathlib import Path
import unittest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'local_ai'))
from image_utils import remove_edge_background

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

if __name__ == '__main__':
    unittest.main()
