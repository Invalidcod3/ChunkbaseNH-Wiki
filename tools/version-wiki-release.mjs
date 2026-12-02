import {readdir,readFile,writeFile,mkdir,rename,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
// Called only on the freshly built release staging directory.
export async function versionWikiRelease(directory){
  const root=path.resolve(directory),files=[];
  async function visit(dir,prefix=''){for(const e of await readdir(dir,{withFileTypes:true})){
    if(e.isSymbolicLink())throw Error('Unexpected symlink in release');
    if(e.isDirectory())await visit(path.join(dir,e.name),prefix+e.name+'/');else files.push(prefix+e.name);
  }}
  await visit(root);files.sort();
  const hash=createHash('sha256');for(const file of files)hash.update(file+'\0').update(await readFile(path.join(root,file)));
  const version=hash.digest('hex').slice(0,20),prefix=`v/${version}/`,target=path.resolve(root,prefix);
  if(!target.startsWith(root+path.sep))throw Error('Release path escaped staging');
  for(const file of files){const destination=path.resolve(target,file);if(!destination.startsWith(target+path.sep))throw Error('Invalid release asset');
    await mkdir(path.dirname(destination),{recursive:true});await rename(path.join(root,file),destination);
  }
  for(const file of ['_headers','404.html','LICENSE.txt','NOTICE.md'])await copyFile(path.join(target,file),path.join(root,file));
  await writeFile(path.join(root,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/\n  Cache-Control: public, max-age=0, must-revalidate\n/index.html\n  Cache-Control: public, max-age=0, must-revalidate\n/embed.html\n  Cache-Control: public, max-age=0, must-revalidate\n/wiki-release.json\n  Cache-Control: public, max-age=0, must-revalidate\n/v/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
  for(const file of ['index.html','embed.html'])await writeFile(path.join(root,file),`<!doctype html><meta charset="utf-8"><title>ChunkbaseNH</title><script>location.replace(${JSON.stringify('./'+prefix+file)}+location.search+location.hash);</script><a href="./${prefix+file}">打开地图</a>`);
  const manifest={version,embed:prefix+'embed.html',index:prefix+'index.html'};
  await writeFile(path.join(root,'wiki-release.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
