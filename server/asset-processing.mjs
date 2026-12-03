import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {HttpError} from './domain.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const python=resolve(root,'.local','venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
function run(payload,check=false){return new Promise((ok,fail)=>{
  const job=spawn(python,[resolve(root,'local_ai/process_assets.py'),...(check?['--check']:[])],{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,PYTHONUTF8:'1'}});
  let output='',settled=false;const timeout=setTimeout(()=>{job.kill();done(new HttpError(504,'Görsel işleme zaman aşımına uğradı. Gemini isteği ücretlenmiş olabilir; yeniden üretmeden önce kullanımını kontrol et.'));},120_000);
  function done(error,value){if(settled)return;settled=true;clearTimeout(timeout);error?fail(error):ok(value);}
  job.on('error',()=>done(new HttpError(503,'Görsel işleme bileşeni kurulu değil. npm run setup:images komutunu çalıştır.')));
  job.stdout.on('data',data=>{output+=data.toString('utf8');if(output.length>32*1024*1024){job.kill();done(new HttpError(502,'Görsel işleme çıktısı çok büyük.'));}});
  job.stderr.on('data',()=>{}); // Do not log request contents or provider credentials.
  job.on('close',code=>{try{const value=JSON.parse(output.trim());if(code!==0||value.error)throw Error();done(null,value);}catch{done(new HttpError(502,'Görsel işlenemedi. Önceki Gemini isteği ücretlenmiş olabilir; kullanımını kontrol et.'));}});
  job.stdin.on('error',()=>{});job.stdin.end(check?'':JSON.stringify(payload));
});}
let ready=false,checked=0;
export async function assetProcessingReady(){if(Date.now()-checked<30_000)return ready;try{ready=Boolean((await run(null,true)).ready);}catch{ready=false;}checked=Date.now();return ready;}
export function processCloudImages(payload){return run(payload);}
