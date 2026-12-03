"""Resumable download of selected model files, using only Python's standard library."""
import hashlib
import json
import os
from pathlib import Path
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / '.local' / 'models'
SD_MODEL = 'Lykon/dreamshaper-8'
SD_FOLDER = 'dreamshaper8'
TRANSLATOR = 'Helsinki-NLP/opus-mt-tr-en'

def info(repo):
    with urlopen('https://huggingface.co/api/models/' + repo + '?blobs=true', timeout=30) as response:
        return json.load(response)

def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as source:
        for data in iter(lambda: source.read(1024 * 1024), b''):
            value.update(data)
    return value.hexdigest()

def download_cutout():
    path = MODELS / 'u2netp.onnx'
    expected = '8e83ca70e441ab06c318d82300c84806'
    if path.is_file() and hashlib.md5(path.read_bytes()).hexdigest() == expected:
        return
    print('Downloading local foreground mask model (U2NetP)...', flush=True)
    url = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx'
    with urlopen(url, timeout=60) as response:
        data = response.read()
    if hashlib.md5(data).hexdigest() != expected:
        raise RuntimeError('Foreground model checksum does not match its published checksum.')
    MODELS.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)

def download(repo, revision, entry, destination):
    path = destination / entry['rfilename']
    path.parent.mkdir(parents=True, exist_ok=True)
    size = entry.get('size')
    expected_hash = (entry.get('lfs') or {}).get('sha256')
    # Reuse identical base-model components, without modifying the old model.
    previous = MODELS / 'sd15' / entry['rfilename']
    if not path.exists() and destination.name == SD_FOLDER and expected_hash and previous.is_file() and previous.stat().st_size == size and digest(previous) == expected_hash:
        try:
            os.link(previous, path)
            return
        except OSError:
            pass
    if path.is_file() and (size is None or path.stat().st_size == size):
        if not expected_hash or digest(path) == expected_hash:
            return
    partial = path.with_name(path.name + '.part')
    url = f"https://huggingface.co/{repo}/resolve/{revision}/{entry['rfilename']}"
    for attempt in range(3):
        offset = partial.stat().st_size if partial.is_file() else 0
        headers = {'User-Agent': 'CharacterForge/0.2'}
        if offset:
            headers['Range'] = f'bytes={offset}-'
        try:
            with urlopen(Request(url, headers=headers), timeout=60) as response:
                append = offset > 0 and response.status == 206
                if not append:
                    offset = 0
                total = offset
                reported = total
                with partial.open('ab' if append else 'wb') as output:
                    while True:
                        data = response.read(1024 * 1024)
                        if not data:
                            break
                        output.write(data)
                        total += len(data)
                        if total - reported >= 64 * 1024 * 1024:
                            print(f"{entry['rfilename']}: {total // 1024**2} MB", flush=True)
                            reported = total
            if size is not None and partial.stat().st_size != size:
                raise RuntimeError('Incomplete file: ' + entry['rfilename'])
            if expected_hash and digest(partial) != expected_hash:
                partial.write_bytes(b'')
                raise RuntimeError('Checksum mismatch: ' + entry['rfilename'])
            partial.replace(path)
            return
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2)

def main():
    MODELS.mkdir(parents=True, exist_ok=True)
    revisions = {}
    for repo, folder in ((SD_MODEL, SD_FOLDER), (TRANSLATOR, 'translator')):
        metadata = info(repo)
        revision = metadata['sha']
        revisions[folder] = revision
        selected_files = []
        for entry in metadata['siblings']:
            name = entry['rfilename']
            if folder == SD_FOLDER:
                selected = name in ('README.md', 'model_index.json') or name.endswith('.fp16.safetensors') or name.endswith('/config.json') or name.startswith(('tokenizer/', 'feature_extractor/', 'scheduler/'))
            else:
                selected = name.endswith(('.json', '.spm', '.safetensors')) or name in ('pytorch_model.bin', 'README.md')
            if selected:
                selected_files.append(entry)
        def fetch_entry(entry):
            print('Downloading ' + folder + '/' + entry['rfilename'], flush=True)
            download(repo, revision, entry, MODELS / folder)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(fetch_entry, selected_files))
    required = [MODELS / SD_FOLDER / 'unet' / 'diffusion_pytorch_model.fp16.safetensors',
                MODELS / SD_FOLDER / 'vae' / 'diffusion_pytorch_model.fp16.safetensors',
                MODELS / 'translator' / 'config.json']
    if not all(p.is_file() for p in required):
        raise RuntimeError('Model download is incomplete; run setup again.')
    download_cutout()
    manifest = MODELS / 'ready.tmp'
    manifest.write_text(json.dumps({'model': SD_MODEL, 'folder':SD_FOLDER, 'label':'DreamShaper 8', 'translator': TRANSLATOR, 'revisions': revisions, 'foreground':'U2NetP'}), encoding='utf-8')
    manifest.replace(MODELS / 'ready.json')
    print('Local AI model files are ready. No API key is needed.', flush=True)

if __name__ == '__main__':
    main()
