import { spawn } from 'node:child_process';
import { readFile, access, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { HttpError, decodePng } from './domain.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const python = resolve(root, '.local', 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const progressPath = resolve(root, '.local/progress.json');
export async function localStatus() {
  let installed = false, ready = false, progress = null, hasLatest = false, manifest = {};
  try { await access(python); installed = true; } catch {}
  try { manifest=JSON.parse(await readFile(resolve(root, '.local/models/ready.json'),'utf8')); await access(resolve(root, '.local/models/u2netp.onnx')); const runtime=JSON.parse(await readFile(resolve(root, '.local/runtime-ready.json'),'utf8')); ready = installed && Boolean(runtime.onnx); } catch {}
  try { progress = JSON.parse(await readFile(progressPath, 'utf8')); } catch {}
  try { await access(resolve(root, '.local/latest.png')); await access(resolve(root, '.local/latest.json')); hasLatest = true; } catch {}
  return { configured: ready, installed, model: manifest.folder==='dreamshaper8'?'DreamShaper 8 · local':'Stable Diffusion 1.5 · local', artUpgrade:manifest.folder!=='dreamshaper8', progress, hasLatest };
}
export async function readLatestLocal() {
  try {
    const [bytes, metadata] = await Promise.all([readFile(resolve(root, '.local/latest.png')), readFile(resolve(root, '.local/latest.json'), 'utf8')]);
    const result = { ...JSON.parse(metadata), image: 'data:image/png;base64,' + bytes.toString('base64') };
    decodePng(result.image);
    return result;
  } catch { throw new HttpError(404, 'Kaydedilmiş yerel üretim bulunamadı.'); }
}
export async function runLocal(brief, reference, generation = {}, production = false) {
  if (!(await localStatus()).configured) throw new HttpError(503, 'Ücretsiz yerel model henüz kurulmadı. Proje klasöründe npm run setup:local komutunu çalıştır.');
  await writeFile(progressPath, JSON.stringify({stage:'Yerel motor başlatılıyor',updatedAt:Date.now()/1000}));
  return new Promise((resolveResult, reject) => {
    const job = spawn(python, [resolve(root, 'local_ai/generate.py')], {
      cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUTF8: '1', HF_HUB_DISABLE_TELEMETRY: '1' }
    });
    let output = '', diagnostic = '', finished = false;
    const timeout = setTimeout(() => { job.kill(); done(new HttpError(504, 'Yerel üretim 15 dakika içinde tamamlanamadı. Daha kısa bir betimlemeyle tekrar dene.')); }, 900_000);
    function done(error, value) { if (finished) return; finished = true; clearTimeout(timeout); error ? reject(error) : resolveResult(value); }
    job.on('error', () => done(new HttpError(503, 'Yerel Python motoru başlatılamadı. Yerel AI kurulumunu kontrol et.')));
    job.stdout.on('data', data => { output += data.toString('utf8'); if(output.length > 12 * 1024 * 1024) { job.kill(); done(new HttpError(502, 'Yerel motorun çıktısı çok büyük.')); } });
    job.stderr.on('data', data => { diagnostic = (diagnostic + data.toString('utf8')).slice(-6000); });
    job.on('close', async code => {
      try {
        await writeFile(resolve(root, '.local/last-generation.log'), diagnostic);
        const result = JSON.parse(output.trim().split(/\r?\n/).at(-1));
        if (result.error || code !== 0) {
          await writeFile(resolve(root, '.local/last-generation.log'), diagnostic + '\n' + String(result.error || 'Process exited with code ' + code));
          return done(result.errorCode==='content-filter'?new HttpError(422,'Görünüm adaylarından biri modelin güvenlik filtresinden geçmedi. Farklı bir betimleme veya tasarım koduyla tekrar dene.'):new HttpError(502, 'Yerel üretim tamamlanamadı. Ayrıntılar: .local/last-generation.log.'));
        }
        const png = decodePng(result.image);
        const createdAt = new Date().toISOString();
        await writeFile(resolve(root, '.local/latest.png'), png.bytes);
        await writeFile(resolve(root, '.local/latest.json'), JSON.stringify({ brief, model: result.model, seed: result.seed, generation:result.generation, usedPrompt:result.usedPrompt, promptTruncated:result.promptTruncated, assetKit:result.assetKit, createdAt, provider:'local' }));
        done(null, { ...result, createdAt, provider:'local' });
      } catch { done(new HttpError(502, 'Yerel modelden geçerli bir sonuç alınamadı. .local/last-generation.log dosyasını kontrol et.')); }
    });
    job.stdin.on('error', () => {});
    job.stdin.end(JSON.stringify({ brief, reference, generation, production }));
  });
}
