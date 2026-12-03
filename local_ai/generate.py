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

def translate(texts):
    from transformers import MarianMTModel, MarianTokenizer
    progress('Betimleme İngilizceye çevriliyor')
    path = str(MODELS / 'translator')
    tokenizer = MarianTokenizer.from_pretrained(path, local_files_only=True)
    translator = MarianMTModel.from_pretrained(path, local_files_only=True)
    translations = []
    import torch
    for text in texts:
        sentences = [s.strip() for s in text.replace('!', '.').split('.') if s.strip()]
        parts = []
        for sentence in sentences[:8]:
            tokens = tokenizer(sentence, return_tensors='pt', truncation=True, max_length=256)
            with torch.inference_mode():
                result = translator.generate(**tokens, max_new_tokens=128)
            parts.append(tokenizer.decode(result[0], skip_special_tokens=True))
        translations.append('. '.join(parts))
    del translator, tokenizer
    gc.collect()
    return translations

def main():
    import torch
    from PIL import Image
    from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, DPMSolverMultistepScheduler
    from segment import cutout, pixelize
    from prompting import make_prompt, neutralize_translation
    payload = json.load(sys.stdin)
    brief = payload['brief']
    reference = payload.get('reference')
    generation = payload.get('generation') or {}
    production = payload.get('production') is True
    translated, translated_revision = translate([brief['description'], brief.get('revision','')])
    translated = neutralize_translation(translated, brief['description'])
    translated_revision = neutralize_translation(translated_revision, brief.get('revision',''))
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    gpu_name = torch.cuda.get_device_name(0) if device == 'cuda' else 'CPU'
    # Some GTX 16xx cards produce invalid half-precision outputs. Full precision
    # with sequential CPU offload trades speed for stable output and low VRAM use.
    conservative = device == 'cpu' or any(s in gpu_name for s in ('1650', '1660'))
    dtype = torch.float32 if conservative else torch.float16
    progress('Yerel model yükleniyor')
    manifest = json.loads((MODELS / 'ready.json').read_text(encoding='utf-8'))
    model_folder = manifest.get('folder', 'sd15')
    if model_folder not in ('sd15', 'dreamshaper8'):
        raise RuntimeError('Unknown local model folder.')
    model_label = 'DreamShaper 8' if model_folder == 'dreamshaper8' else 'Stable Diffusion 1.5'
    pipeline_type = StableDiffusionImg2ImgPipeline if reference else StableDiffusionPipeline
    pipe = pipeline_type.from_pretrained(str(MODELS / model_folder), variant='fp16',
            torch_dtype=dtype, use_safetensors=True, local_files_only=True)
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type='dpmsolver++', use_karras_sigmas=True)
    pipe.enable_vae_slicing()
    if device == 'cuda':
        if conservative:
            pipe.enable_sequential_cpu_offload()
        else:
            pipe.enable_model_cpu_offload()
    else:
        pipe.to('cpu')
    prompt_info = make_prompt(translated, translated_revision, brief['style'], 'front' if production else brief['view'], brief['palette'], pipe.tokenizer)
    prompt, negative = prompt_info['prompt'], prompt_info['negative']
    steps = max(8, min(40, int(generation.get('steps') or os.environ.get('LOCAL_AI_STEPS', '24'))))
    strength = max(0.15, min(0.65, float(generation.get('strength',0.35))))
    total_steps = max(1, int(steps * strength)) if reference else steps
    seed = generation.get('seed')
    if seed is None:
        seed = secrets.randbelow(2**31)
    drawing_stage='Ön görünüm çiziliyor' if production else 'Karakter çiziliyor'
    def callback(pipeline, step, timestep, kwargs):
        progress(drawing_stage, step + 1, total_steps)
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
        args.update(image=rgb.resize((512, 512), Image.Resampling.LANCZOS), strength=strength)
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
    asset_kit = None
    if production:
        from rigging import prepare_rig, png_data
        import re
        progress('Ön görünüm katmanları ve iskelet hazırlanıyor')
        views=[{'id':'front','image':png_data(image),'cutout':prepare_rig(image,'front')}]
        # Use the generated front as image conditioning, never bundled concept art.
        # Cross-view identity/anatomy remain unverified candidates with SD 1.5.
        view_pipe = pipe if reference else StableDiffusionImg2ImgPipeline(**pipe.components)
        neutral = re.sub(r'\b(front view|from the front|from behind|rear view|side view|facing right|facing left)\b', '', translated, flags=re.I)
        base_rgb=Image.new('RGB',image.size,'white');base_rgb.paste(image,mask=image.getchannel('A'))
        total_steps=max(1,int(steps*.65))
        for i,view in enumerate(['side','back'],1):
            drawing_stage=('Yan' if view=='side' else 'Arka')+' görünüm adayı çiziliyor'
            progress(drawing_stage,0,total_steps)
            view_info=make_prompt(neutral,'',brief['style'],view,brief['palette'],view_pipe.tokenizer)
            with torch.inference_mode():
                candidate=view_pipe(prompt=view_info['prompt'],negative_prompt=view_info['negative'],image=base_rgb,
                    strength=.65,num_inference_steps=steps,guidance_scale=7.0,
                    generator=torch.Generator(device='cpu').manual_seed((seed+i*101)%2**31),callback_on_step_end=callback)
            if candidate.nsfw_content_detected and any(candidate.nsfw_content_detected):
                raise RuntimeError('Yön adayı güvenlik filtresinden geçmedi. Betimlemeyi değiştir.')
            view_image=cutout(candidate.images[0])
            if brief['style']=='pixel':view_image=pixelize(view_image)
            views.append({'id':view,'image':png_data(view_image),'cutout':prepare_rig(view_image,view)})
        asset_kit={'schemaVersion':1,'views':views,'primaryView':'front',
                   'review':{'status':'needs-art-review','identityVerified':False,'unityVerified':False},
                   'model':model_label,'seed':seed}
    buffer = io.BytesIO()
    image.save(buffer, format='PNG')
    progress('Tamamlandı', total_steps, total_steps)
    print(json.dumps({'image': 'data:image/png;base64,' + base64.b64encode(buffer.getvalue()).decode(),
                      'model': model_label + ' · local', 'seed': seed,
                      'device': gpu_name, 'translatedPrompt': translated, 'usedPrompt':prompt,
                      'promptTruncated':prompt_info['truncated'], 'promptTokens':prompt_info['tokens'],
                      'generation':{'seed':seed,'steps':steps,'strength':strength},'assetKit':asset_kit}, ensure_ascii=True))

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        progress('Üretim tamamlanamadı')
        print(json.dumps({'error': str(error),'errorCode':'content-filter' if 'güvenlik filtre' in str(error).lower() else 'inference-failed'}, ensure_ascii=True))
        sys.exit(1)
