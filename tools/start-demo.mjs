import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const wiki=path.join(root,'.demo/mediawiki-1.43.9');
const children=[
  spawn(path.join(root,'.demo/php/php.exe'),['-S','127.0.0.1:8088','-t',wiki],{cwd:wiki,stdio:'inherit',windowsHide:true}),
  spawn(process.execPath,[path.join(root,'tools/serve-wiki-map.mjs')],{cwd:root,stdio:'inherit',windowsHide:true}),
];
let stopping=false;
function stop(){if(stopping)return;stopping=true;for(const child of children)child.kill();}
for(const child of children){child.on('error',error=>{console.error(error);process.exitCode=1;stop();});child.on('exit',code=>{if(!stopping){process.exitCode=code||0;stop();}});}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
console.log('Demo Wiki: http://127.0.0.1:8088/index.php?title=Main_Page');
