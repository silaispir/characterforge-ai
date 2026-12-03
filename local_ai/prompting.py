"""Keep the user's visual description inside CLIP's actual token budget."""
import re

STYLES = {
    'pixel': 'professional pixel game character, clear silhouette',
    'painted': 'professional game concept art, polished cel shading',
    'ink': 'professional ink illustration, precise lineart, cel shading',
}
VIEWS = {'front': 'front view', 'side': 'strict profile side view facing right', 'back':'rear view from behind, face not visible', 'threequarter': 'three quarter view'}
COLORS = {'purple':(145,90,210), 'teal':(50,185,170), 'gold':(225,180,80),
          'green':(70,145,75), 'blue':(60,105,195), 'red':(185,60,65),
          'pink':(220,135,175), 'black':(30,30,40), 'white':(235,235,240), 'brown':(125,85,50)}
NEGATIVE = 'worst quality, low quality, bad anatomy, deformed, extra limbs, extra fingers, missing fingers, fused fingers, text, watermark, signature, logo, cropped, out of frame, duplicate, multiple views, background, scenery, circle, halo, blurry, childish, clipart'

def neutralize_translation(text, source):
    # Turkish does not encode gender in third-person pronouns. Do not introduce a
    # male/female design choice when the translator adds one to a neutral brief.
    if re.search(r'\b(kadın|kadin|kız|kiz|erkek|adam|woman|girl|man|boy|female|male)\b', source, re.I):
        return text
    text = re.sub(r"\b(?:he|she)(?:'s got| has| is wearing)\s+", '', text, flags=re.I)
    text = re.sub(r"\b(?:he|she)(?:'s carrying| is carrying)\s+", 'holding ', text, flags=re.I)
    return text.strip()

def make_prompt(description, revision, style, view, palette, tokenizer):
    limit = min(int(tokenizer.model_max_length), 77) - 2
    def count(text):
        return len(tokenizer.encode(text, add_special_tokens=False, verbose=False))
    def fit(text, budget):
        words = text.strip().split()
        while words and count(' '.join(words)) > max(0, budget):
            words.pop()
        return ' '.join(words)
    names = []
    for color in palette[:2]:
        rgb = tuple(int(color[i:i+2], 16) for i in (1,3,5))
        names.append(min(COLORS, key=lambda name:sum((a-b)**2 for a,b in zip(rgb,COLORS[name]))))
    composition = f"full body, {VIEWS[view]}, solo, neutral standing pose, arms apart, feet visible, plain white backdrop"
    suffix = f"{STYLES[style]}, {' and '.join(names)}"
    available = max(0, limit-count(composition)-count(suffix)-6)
    change = fit(revision, min(24, available)) if revision else ''
    visual = fit(description, available-count(change)-(2 if change else 0))
    def join():
        return ', '.join(part for part in (composition, change, visual, suffix) if part)
    while count(join()) > limit and visual:
        visual = ' '.join(visual.split()[:-1])
    while count(join()) > limit and change:
        change = ' '.join(change.split()[:-1])
    prompt = join()
    if count(prompt) > limit:
        raise ValueError('The model token budget is smaller than the art-direction prompt.')
    return {'prompt':prompt, 'negative':fit(NEGATIVE,limit), 'tokens':count(prompt)+2,
            'truncated':visual != ' '.join(description.split()) or change != ' '.join(revision.split())}
