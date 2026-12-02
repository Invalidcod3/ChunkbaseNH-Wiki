import {mergePackRegistries} from './merge-pack-registry.mjs';
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {staticResponse} from './static-response.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const metadata=new Set(['environment.json','build-info.json','display-revision.json','cpu-optimization.json']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    let relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/, '');
    if(!relative)relative='embed.html';
    if(relative.includes('\\')||relative.split('/').some(p=>p==='..'||p.startsWith('.')))throw Error('Invalid path');
    if(relative==='packs/registry.json'){
      const read=async area=>JSON.parse(await readFile(path.join(root,area,relative),'utf8'));
      const bytes=Buffer.from(JSON.stringify(mergePackRegistries(await read('runtime'),await read('dist'))));
      const reply=staticResponse(bytes,'application/json',req.headers);
      res.writeHead(reply.status,reply.headers);res.end(req.method==='HEAD'?undefined:reply.body);return;
    }
    const bundled=relative.startsWith('packs/')&&await stat(path.join(root,'dist',relative)).then(s=>s.isFile(),()=>false);
    const base=path.join(root,bundled?'dist':relative.startsWith('packs/')||metadata.has(relative)?'runtime':'dist');
    const target=path.resolve(base,relative);
    if(!target.startsWith(base+path.sep)||!(await stat(target)).isFile())throw Error('Not found');
    const bytes=await readFile(target);
    const reply=staticResponse(bytes,types[path.extname(target)]||'application/octet-stream',req.headers);
    res.writeHead(reply.status,reply.headers);
    res.end(req.method==='HEAD'?undefined:reply.body);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.CHUNKBASENH_MAP_PORT||4174),'127.0.0.1',()=>console.log('Map: http://127.0.0.1:'+server.address().port+'/embed.html'));
