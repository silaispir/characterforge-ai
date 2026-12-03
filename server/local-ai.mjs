import { spawn } from 'node:child_process';
import { readFile, access, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { HttpError, decodePng } from './domain.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const python = resolve(root, '.local', 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const progressPath = resolve(root, '.local/progress.json');
export async function localStatus() {
  let installed = false, ready = false, progress = null;
  try { await access(python); installed = true; } catch {}
  try { await access(resolve(root, '.local/models/ready.json')); await access(resolve(root, '.local/runtime-ready.json')); ready = installed; } catch {}
  try { progress = JSON.parse(await readFile(progressPath, 'utf8')); } catch {}
  return { configured: ready, installed, model: 'Stable Diffusion 1.5 · local', progress };
}
export async function runLocal(brief, reference) {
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
          return done(new HttpError(502, 'Yerel üretim tamamlanamadı. Ayrıntılar: .local/last-generation.log.'));
        }
        decodePng(result.image);
        done(null, { ...result, createdAt: new Date().toISOString(), provider:'local' });
      } catch { done(new HttpError(502, 'Yerel modelden geçerli bir sonuç alınamadı. .local/last-generation.log dosyasını kontrol et.')); }
    });
    job.stdin.on('error', () => {});
    job.stdin.end(JSON.stringify({ brief, reference }));
  });
}
