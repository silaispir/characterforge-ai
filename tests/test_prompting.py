import re
import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'local_ai'))
from prompting import make_prompt,neutralize_translation

class Tokenizer:
    model_max_length=77
    def encode(self,text,add_special_tokens=False,**kwargs):
        return re.findall(r'\w+|[^\w\s]',text)

class PromptTests(unittest.TestCase):
    def test_long_brief_stays_inside_budget_and_prioritizes_requested_change(self):
        tokenizer=Tokenizer()
        result=make_prompt('silver hair purple hat ' + 'detailed clothing '*200,'green cape','painted','front',['#9369dc','#50d7c1'],tokenizer)
        self.assertTrue(result['prompt'].startswith('full body, front view'))
        self.assertIn('green cape, silver hair',result['prompt'])
        self.assertLessEqual(result['tokens'],77)
        self.assertLessEqual(len(tokenizer.encode(result['negative'])),75)
        self.assertTrue(result['truncated'])
        self.assertIn('full body',result['prompt'])

    def test_short_visual_brief_is_preserved(self):
        result=make_prompt('silver hair, purple hat','','pixel','front',['#9369dc','#50d7c1'],Tokenizer())
        self.assertFalse(result['truncated'])
        self.assertTrue(result['prompt'].startswith('full body, front view'))
        self.assertIn('silver hair, purple hat',result['prompt'])
        self.assertIn('watermark',result['negative'])
        self.assertIn('circle',result['negative'])

    def test_requested_direction_survives_a_long_description(self):
        for view,expected in [('side','strict profile side view facing right'),('back','rear view from behind')]:
            result=make_prompt('detailed clothing '*200,'','painted',view,['#315b48','#bb7549'],Tokenizer())
            self.assertTrue(result['prompt'].startswith('full body, '+expected))
            self.assertLessEqual(result['tokens'],77)

    def test_translation_does_not_add_unrequested_gender(self):
        text="He's got silver hair. He's carrying a potion."
        self.assertEqual(neutralize_translation(text,'Gümüş saçlı bir simyacı.'),'silver hair. holding a potion.')
        self.assertEqual(neutralize_translation(text,'Gümüş saçlı bir erkek simyacı.'),text)

if __name__=='__main__':
    unittest.main()
