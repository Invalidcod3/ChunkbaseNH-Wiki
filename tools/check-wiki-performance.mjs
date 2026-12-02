import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
export async function moduleGraph(entry){
  const files=new Map();
  async function visit(file){
    if(files.has(file))return;
    const source=await readFile(path.join(root,file),'utf8');files.set(file,Buffer.byteLength(source));
    for(const match of source.matchAll(/(?:import\s+(?:[^;]*?\s+from\s+)?|export\s+[^;]*?\s+from\s+)['"]([^'"]+)['"]/g)){
      if(match[1].startsWith('.'))await visit(path.posix.normalize(path.posix.join(path.posix.dirname(file),match[1])));
    }
  }
  await visit(entry);return {files:[...files.keys()],bytes:[...files.values()].reduce((a,b)=>a+b,0)};
}
export async function checkWikiPerformance(){
  const worker=await moduleGraph('dist/engine/worker.js');
  if(worker.files.some(f=>/\/(native|gpu-compute|gpu-compute-plans)\.js$/.test(f)))throw Error('Optional engine leaked into Worker startup graph');
  if(worker.bytes>55000)throw Error('Worker startup source budget exceeded (55 KB)');
  const extension=JSON.parse(await readFile(path.join(root,'mediawiki/ChunkbaseNH/extension.json'),'utf8'));
  if(extension.ResourceModules['ext.chunkbasenh'].dependencies?.some(d=>d.startsWith('oojs-ui')))throw Error('OOUI blocks map bootstrap');
  const bootstrap=await readFile(path.join(root,'mediawiki/ChunkbaseNH/resources/bootstrap.js'));
  if(bootstrap.length>10000)throw Error('Wiki bootstrap source budget exceeded (10 KB)');
  return {workerStartup:worker,bootstrapBytes:bootstrap.length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await checkWikiPerformance(),null,2));
