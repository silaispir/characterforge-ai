import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
await cp('unity/Editor/CharacterForgeProject.cs','dist/CharacterForgeProject.cs');
const project=await readFile('public/project.html','utf8');
await writeFile('dist/index.html',project);
await writeFile('dist/studio.html',await readFile('public/index.html','utf8'));
console.log('Vercel static studio and Unity importer prepared.');
