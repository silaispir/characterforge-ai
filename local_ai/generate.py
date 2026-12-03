"""One local inference job. JSON in on stdin, JSON result on stdout.

Model loading is offline. The subprocess exits after each job, releasing GPU RAM.
"""
import base64
import gc
import io
import json
import os
from pathlib import Path
import secrets
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / '.local' / 'models'
PROGRESS = ROOT / '.local' / 'progress.json'
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'
os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
sys.stdout.reconfigure(encoding='utf-8')
sys.stdin.reconfigure(encoding='utf-8')

def progress(stage, step=None, total=None):
    data = {'stage': stage, 'step': step, 'total': total, 'updatedAt': time.time()}
    temp = PROGRESS.with_suffix('.tmp')
    temp.write_text(json.dumps(data), encoding='utf-8')
    temp.replace(PROGRESS)

def translate(text):
    from transformers import MarianMTModel, MarianTokenizer
    progress('Betimleme İngilizceye çevriliyor')
    path = str(MODELS / 'translator')
    tokenizer = MarianTokenizer.from_pretrained(path, local_files_only=True)
    translator = MarianMTModel.from_pretrained(path, local_files_only=True)
    sentences = [s.strip() for s in text.replace('!', '.').split('.') if s.strip()]
    parts = []
    for sentence in sentences[:8]:
        tokens = tokenizer(sentence, return_tensors='pt', truncation=True, max_length=256)
        result = translator.generate(**tokens, max_new_tokens=128)
        parts.append(tokenizer.decode(result[0], skip_special_tokens=True))
    del translator, tokenizer
    gc.collect()
    return '. '.join(parts)

def main():
    import torch
    from PIL import Image
    from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, EulerDiscreteScheduler
    from segment import cutout, pixelize
    payload = json.load(sys.stdin)
    brief = payload['brief']
    reference = payload.get('reference')
    text = brief['name'] + '. ' + brief['description']
    if brief.get('revision'):
        text = brief['revision'] + '. ' + text
    translated = translate(text)
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    gpu_name = torch.cuda.get_device_name(0) if device == 'cuda' else 'CPU'
    # Some GTX 16xx cards produce invalid half-precision outputs. Full precision
    # with sequential CPU offload trades speed for stable output and low VRAM use.
    conservative = device == 'cpu' or any(s in gpu_name for s in ('1650', '1660'))
    dtype = torch.float32 if conservative else torch.float16
    progress('Yerel model yükleniyor')
    pipeline_type = StableDiffusionImg2ImgPipeline if reference else StableDiffusionPipeline
    pipe = pipeline_type.from_pretrained(str(MODELS / 'sd15'), variant='fp16',
            torch_dtype=dtype, use_safetensors=True, local_files_only=True)
    pipe.scheduler = EulerDiscreteScheduler.from_config(pipe.scheduler.config)
    pipe.enable_vae_slicing()
    if device == 'cuda':
        if conservative:
            pipe.enable_sequential_cpu_offload()
        else:
            pipe.enable_model_cpu_offload()
    else:
        pipe.to('cpu')
    styles = {'pixel': 'cute chibi fantasy illustration, detailed face', 'painted': 'stylized fantasy game illustration', 'ink': 'clean lineart, flat cel shading'}
    views = {'front': 'front view', 'side': 'side view facing right', 'threequarter': 'three quarter view'}
    # CLIP has a short context window; put layout and style before the brief.
    names = {'purple':(145,90,210), 'teal':(50,185,170), 'gold':(225,180,80), 'green':(70,145,75), 'blue':(60,105,195), 'red':(185,60,65), 'pink':(220,135,175), 'black':(30,30,40), 'white':(235,235,240), 'brown':(125,85,50)}
    color_names = []
    for color in brief['palette'][:2]:
        rgb = tuple(int(color[i:i+2], 16) for i in (1,3,5))
        color_names.append(min(names, key=lambda name: sum((a-b)**2 for a,b in zip(rgb,names[name]))))
    prompt = f"full body game character, visible face, isolated on white, {styles[brief['style']]}, {views[brief['view']]}, {' and '.join(color_names)} colors, " + ' '.join(translated.split()[:32])
    negative = 'voxel, minecraft, mosaic, grid, graph paper, checkered background, cropped, out of frame, multiple characters, text, watermark, scenery, landscape, frame, bad anatomy, extra limbs, extra fingers, blurry'
    steps = max(8, min(40, int(os.environ.get('LOCAL_AI_STEPS', '24'))))
    total_steps = max(1, int(steps * 0.48)) if reference else steps
    seed = secrets.randbelow(2**31)
    def callback(pipeline, step, timestep, kwargs):
        progress('Karakter çiziliyor', step + 1, total_steps)
        return kwargs
    args = dict(prompt=prompt, negative_prompt=negative, num_inference_steps=steps,
                guidance_scale=7.0, generator=torch.Generator(device='cpu').manual_seed(seed),
                callback_on_step_end=callback)
    if reference:
        raw = base64.b64decode(reference.split(',', 1)[1], validate=True)
        source = Image.open(io.BytesIO(raw)).convert('RGBA')
        # Composite transparency onto white for image-to-image conditioning.
        rgb = Image.new('RGB', source.size, 'white')
        rgb.paste(source, mask=source.getchannel('A'))
        args.update(image=rgb.resize((512, 512), Image.Resampling.LANCZOS), strength=0.48)
    else:
        args.update(width=512, height=512)
    progress('Karakter çiziliyor', 0, total_steps)
    with torch.inference_mode():
        result = pipe(**args)
    if result.nsfw_content_detected and any(result.nsfw_content_detected):
        raise RuntimeError('Görsel güvenlik filtresinden geçmedi. Betimlemeyi değiştir.')
    image = result.images[0]
    if image.convert('L').getextrema()[1] < 5:
        raise RuntimeError('Model geçerli bir görsel üretemedi. Bellek ve hassasiyet ayarlarını kontrol et.')
    progress('Karakter arka plandan ayrılıyor')
    image = cutout(image)
    if brief['style'] == 'pixel':
        image = pixelize(image)
    buffer = io.BytesIO()
    image.save(buffer, format='PNG')
    progress('Tamamlandı', total_steps, total_steps)
    print(json.dumps({'image': 'data:image/png;base64,' + base64.b64encode(buffer.getvalue()).decode(),
                      'model': 'Stable Diffusion 1.5 · local', 'seed': seed,
                      'device': gpu_name, 'translatedPrompt': translated}, ensure_ascii=True))

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        progress('Üretim tamamlanamadı')
        print(json.dumps({'error': str(error)}, ensure_ascii=True))
        sys.exit(1)
