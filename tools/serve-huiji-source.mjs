import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const root=new URL('../artifacts/huiji-source/',import.meta.url);
const port=Number(process.argv.find(arg=>arg.startsWith('--port='))?.split('=')[1]||4180);
const oreCache=new URL('../.test-work/oreui-preview/',import.meta.url);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export async function serveHuijiSource(req,res,{offlineAssets=false,orePreview=false}={}){try{
  const url=new URL(req.url,'http://127.0.0.1:4180');
  res.setHeader('Cache-Control','no-store');
  if(orePreview && url.pathname==='/load.php' && url.searchParams.get('modules')==='ext.gadget.OreUICSS') {
    res.setHeader('Content-Type','text/css;charset=utf-8');
    res.end((await Promise.all(['OreUI.css','OreUITheme.css'].map(name=>readFile(new URL(name,oreCache),'utf8')))).join('\n'));return;
  }
  if(orePreview && url.pathname==='/oreui.js') {
    res.setHeader('Content-Type','text/javascript;charset=utf-8');res.end(await readFile(new URL('OreUI.js',oreCache)));return;
  }
  if(orePreview && url.pathname==='/preview.css') {
    res.setHeader('Content-Type','text/css;charset=utf-8');res.end(await readFile(new URL('./oreui-preview.css',import.meta.url)));return;
  }
  if(url.pathname==='/index.php') {
    const manifest=JSON.parse(await readFile(new URL('release.json',root)));
    const file=manifest.pages.find(p=>p.title===url.searchParams.get('title'));
    if(!file){res.statusCode=404;res.end('Missing source');return;}
    res.setHeader('Content-Type',(url.searchParams.get('ctype')||'text/plain')+';charset=utf-8');
    let content=await readFile(new URL('pages/'+file.path,root));
    if(offlineAssets&&file.path==='wiki-manifest.json'){
      const data=JSON.parse(content);
      data.atlas.url='/'+manifest.atlasName;
      for(const [key,entry] of Object.entries(data.assets))if(entry.url)entry.url='/fixture-assets/'+key;
      content=JSON.stringify(data);
    }
    res.end(content);return;
  }
  if(url.pathname==='/install') {
    const manifest=JSON.parse(await readFile(new URL('release.json',root)));
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end('<h1>Wiki source deployment</h1>'+await Promise.all(['Html-ChunkbaseNH.html','loader.js'].map(async name=>'<h2>'+name+'</h2><textarea id="'+name.split('.')[0]+'">'+escape(await readFile(new URL(name,root),'utf8'))+'</textarea>')).then(x=>x.join('')));return;
  }
  if(url.pathname!=='/') {
    const file=decodeURIComponent(url.pathname.slice(1));
    if(file.includes('..')||!/^[-\w./]+$/.test(file))throw Error('Invalid path');
    res.setHeader('Content-Type',file.endsWith('.png')?'image/png':file.endsWith('.json')?'application/json;charset=utf-8':'text/plain;charset=utf-8');
    res.end(await readFile(file.startsWith('fixture-assets/')&&offlineAssets?new URL('../dist/'+file.slice('fixture-assets/'.length),import.meta.url):new URL(file,root)));return;
  }
  let html=await readFile(new URL('Html-ChunkbaseNH.html',root),'utf8');
  html=html.replace(/{{(\w+)}}/g,(_,key)=>escape(url.searchParams.get(key)??({seed:orePreview?'':'0',filter:'true'})[key]??''));
  if(orePreview) {
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(`<!doctype html><html lang="zh-CN" data-gtnh-color-scheme="light"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ChunkbaseNH · OreUI 本地预览</title>
<link rel="stylesheet" href="/load.php?modules=ext.gadget.OreUICSS&only=styles"><link rel="stylesheet" href="/preview.css">
<script>window.mw={hook:function(){return {add:function(){}};}};</script><script src="/oreui.js"></script></head>
<body><main class="preview-page"><div class="preview-map" style="${['320','390'].includes(url.searchParams.get('previewWidth'))?'width:'+url.searchParams.get('previewWidth')+'px':''}">${html}</div></main></body></html>`);return;
  }
  // Exercise the guest shell: no MediaWiki runtime or jQuery is available.
  res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"><title>Wiki calling layer preview</title></head><body>'+html+'</body></html>');
}catch(error){res.statusCode=500;res.end(error.message);}}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const options={offlineAssets:process.argv.includes('--offline-assets'),orePreview:process.argv.includes('--oreui')};
  http.createServer((req,res)=>serveHuijiSource(req,res,options)).listen(port,'127.0.0.1',()=>console.log('Source preview http://127.0.0.1:'+port+'/ (offline assets: '+options.offlineAssets+')'));
}
