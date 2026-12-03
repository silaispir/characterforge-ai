"""Import-check the isolated runtime before advertising it as available."""
import json
from pathlib import Path
import torch
import diffusers
import transformers
from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, EulerDiscreteScheduler
from transformers import MarianMTModel, MarianTokenizer
from PIL import Image
import sentencepiece
import onnxruntime
from accelerate import cpu_offload

data = {'torch': torch.__version__, 'diffusers': diffusers.__version__,
        'transformers': transformers.__version__, 'onnx': onnxruntime.__version__, 'cuda': torch.cuda.is_available()}
if data['cuda']:
    data['gpu'] = torch.cuda.get_device_name(0)
path = Path(__file__).resolve().parent.parent / '.local' / 'runtime-ready.json'
path.write_text(json.dumps(data), encoding='utf-8')
print(json.dumps(data))
