import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = resolve(root, '.local');
const python = resolve(local, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
mkdirSync(local, { recursive: true });
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', windowsHide: true });
  if (result.error || result.status !== 0) {
    console.error('Setup stopped. Check the message above and run npm run setup:local again to resume.');
    process.exit(result.status || 1);
  }
}
console.log('CharacterForge free local AI setup. Downloads several GB; no paid API or account needed.');
if (!existsSync(python)) run(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'venv', resolve(local, 'venv')]);
run(python, ['-m', 'pip', 'install', '--no-cache-dir', 'torch==2.7.1', '--index-url', 'https://download.pytorch.org/whl/cu126']);
run(python, ['-m', 'pip', 'install', '--no-cache-dir', '-r', 'local_ai/requirements.txt']);
run(python, ['local_ai/check_runtime.py']);
run(python, ['-u', 'local_ai/prepare.py']);
console.log('Local AI is ready. Start npm start and select the free local engine.');
