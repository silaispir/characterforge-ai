import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {HttpError} from './domain.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const venv=resolve(root,'.local','venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
// Prefer the isolated venv, then any system Python that already has Pillow.
// Without this, a missing `npm run setup:images` silently blocked every
// animation sheet, so no clip was ever produced or played.
const candidates=[
  ...(process.env.CF_PYTHON?[[process.env.CF_PYTHON]]:[]),
  ...(existsSync(venv)?[[venv]]:[]),
  ...(process.platform==='win32'?[['python'],['py','-3']]:[['python3'],['python']])
];
let python=null;
function run(command,payload,check=false){return new Promise((ok,fail)=>{
  const [exe,...prefix]=command;
  const job=spawn(exe,[...prefix,resolve(root,'local_ai/process_assets.py'),...(check?['--check']:[])],{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,PYTHONUTF8:'1'}});
  let output='',settled=false;const timeout=setTimeout(()=>{job.kill();done(new HttpError(504,'Görsel işleme zaman aşımına uğradı. Gemini isteği ücretlenmiş olabilir; yeniden üretmeden önce kullanımını kontrol et.'));},check?20_000:120_000);
  function done(error,value){if(settled)return;settled=true;clearTimeout(timeout);error?fail(error):ok(value);}
  job.on('error',()=>done(new HttpError(503,'Görsel işleme bileşeni kurulu değil. Python ve Pillow gerekli (npm run setup:images).')));
  job.stdout.on('data',data=>{output+=data.toString('utf8');if(output.length>32*1024*1024){job.kill();done(new HttpError(502,'Görsel işleme çıktısı çok büyük.'));}});
  job.stderr.on('data',()=>{}); // Do not log request contents or provider credentials.
  job.on('close',code=>{try{const value=JSON.parse(output.trim());if(code!==0||value.error)throw Error();done(null,value);}catch{done(new HttpError(502,'Görsel işlenemedi. Önceki Gemini isteği ücretlenmiş olabilir; kullanımını kontrol et.'));}});
  job.stdin.on('error',()=>{});job.stdin.end(check?'':JSON.stringify(payload));
});}
let ready=false,checked=0;
export async function assetProcessingReady(){
  if(Date.now()-checked<30_000)return ready;
  ready=false;python=null;
  for(const command of candidates){try{if((await run(command,null,true)).ready){python=command;ready=true;break;}}catch{}}
  checked=Date.now();return ready;
}
export async function processCloudImages(payload){
  if(!python&&!(await assetProcessingReady()))throw new HttpError(503,'Görsel işleme bileşeni kurulu değil. Python ve Pillow gerekli (npm run setup:images).');
  return run(python,payload);
}
