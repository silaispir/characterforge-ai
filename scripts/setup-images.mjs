import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.cwd(),folder=resolve(root,'.local','venv'),python=resolve(folder,process.platform==='win32'?'Scripts/python.exe':'bin/python');
mkdirSync(resolve(root,'.local'),{recursive:true});
if(!existsSync(python)){const result=spawnSync(process.platform==='win32'?'py':'python3',['-m','venv',folder],{stdio:'inherit',windowsHide:true});if(result.status!==0)process.exit(result.status||1);}
const install=spawnSync(python,['-m','pip','install','Pillow>=11.1,<12'],{stdio:'inherit',windowsHide:true});
if(install.status!==0)process.exit(install.status||1);
console.log('Cloud image processing is ready. No diffusion model was downloaded.');
