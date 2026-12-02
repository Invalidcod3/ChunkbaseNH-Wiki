import http from 'node:http';
import {readFile} from 'node:fs/promises';
const root=new URL('../artifacts/huiji-native/',import.meta.url);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 res.setHeader('Cache-Control','no-store');
 if(url.pathname==='/index.php'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL(url.searchParams.get('title')?.includes('native-loader')?'loader.js':'package.js',root)));return;}
 if(url.pathname==='/install'){
  const files=['package.js','loader.js','Html-ChunkbaseNH.html','Module-ChunkbaseNH.lua','Template-ChunkbaseNH.wikitext'];
  res.setHeader('Content-Type','text/html;charset=utf-8');
  let html='<h1>Wiki native installation</h1>';
  for(const file of files) {try{html+='<h2>'+file+'</h2><textarea id="'+file.split('.')[0]+'">'+escape(await readFile(new URL(file,root),'utf8'))+'</textarea>';}catch{}}
  res.end(html);return;
 }
 let html=await readFile(new URL('Html-ChunkbaseNH.html',root),'utf8');
 html=html.replace(/{{(\w+)}}/g,(_,key)=>({seed:'0',dim:'0',layer:'structure'})[key]||'');
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"><title>Wiki native map preview</title></head><body>'+html+'</body></html>');
}catch(e){res.statusCode=500;res.end(e.message);}}).listen(4179,'127.0.0.1',()=>console.log('Native preview http://127.0.0.1:4179/'));
