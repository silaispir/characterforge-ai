"""Local foreground mask inference using U2NetP, with no cloud service."""
from pathlib import Path

def cutout(image):
    import numpy as np
    import onnxruntime as ort
    from PIL import Image
    path = Path(__file__).resolve().parent.parent / '.local' / 'models' / 'u2netp.onnx'
    if not path.is_file():
        raise RuntimeError('Arka plan modeli bulunamadı. npm run setup:local komutunu tekrar çalıştır.')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(str(path), sess_options=options, providers=['CPUExecutionProvider'])
    rgb = np.asarray(image.convert('RGB').resize((320,320), Image.Resampling.LANCZOS), dtype=np.float32)
    rgb /= max(float(rgb.max()), 1.0)
    rgb = (rgb - np.array([0.485,0.456,0.406],dtype=np.float32)) / np.array([0.229,0.224,0.225],dtype=np.float32)
    tensor = rgb.transpose(2,0,1)[None].astype(np.float32)
    prediction = session.run(None, {session.get_inputs()[0].name:tensor})[0][0,0]
    low, high = float(prediction.min()), float(prediction.max())
    if high - low < 1e-6:
        raise RuntimeError('Karakter arka plandan ayırt edilemedi. Daha belirgin bir karakter betimle.')
    prediction = (prediction-low)/(high-low)
    mask = Image.fromarray((prediction*255).clip(0,255).astype('uint8')).resize(image.size, Image.Resampling.LANCZOS)
    out = image.convert('RGBA')
    out.putalpha(mask)
    return out

def pixelize(image, grid=64, colors=24):
    from PIL import Image
    small = image.resize((grid,grid), Image.Resampling.LANCZOS)
    mask = small.getchannel('A').point(lambda value:255 if value>=128 else 0)
    backdrop = Image.new('RGB', small.size, 'black')
    backdrop.paste(small.convert('RGB'), mask=mask)
    rgb = backdrop.quantize(colors=colors, method=Image.Quantize.MEDIANCUT).convert('RGBA')
    rgb.putalpha(mask)
    return rgb.resize(image.size, Image.Resampling.NEAREST)
