// Local-only integration fixture; never included in the hosted static bundle.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {buildHuiji} from './build-huiji.mjs';
await buildHuiji('http://127.0.0.1:4174/embed.html',{local:true,out:fileURLToPath(new URL('../.demo/huiji-preview',import.meta.url))});
const page=`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>灰机地图适配预览</title>
<link rel="stylesheet" href="/common.css"><link rel="stylesheet" href="/gadget.css">
<style>body{margin:0;background:#f5f6f7;color:#333;font:16px/1.5 system-ui,"Microsoft YaHei",sans-serif}main{max-width:1080px;margin:24px auto;padding:20px;background:white}h1{font-size:24px;margin:0 0 8px}p{color:#666}a{color:#2a4b8d}</style>
<main><h1>GTNH 文章内地图</h1><p>本地兼容预览 · 原项目布局</p><label>地图宽度 <select id="preview-width"><option value="100%">随文章宽度</option value="390px">390 像素</option><option value="320px">320 像素</option></select></label>
<div class="chunkbasenh-huiji" data-dim="0" data-layer="structure" data-poi="AE2_METEORITE,VILLAGE" data-filter="true">地图即将加载。</div>
<h2>自由探索</h2><div class="chunkbasenh-huiji" data-seed="0">地图即将加载。</div></main>
<script>
document.getElementById('preview-width').onchange=function(){var width=this.value;document.querySelectorAll('.chunkbasenh-huiji').forEach(function(node){node.style.width=width;});};
var hooks={};window.mw={hook:function(name){if(!hooks[name]){var fns=[],last;hooks[name]={add:function(fn){fns.push(fn);if(last)fn.apply(null,last);},fire:function(){last=Array.from(arguments);fns.slice().forEach(function(fn){fn.apply(null,last);});}};}return hooks[name];},loader:{using:function(){throw Error('Unexpected ResourceLoader dependency in local fixture');}}};
window.$=function(value){if(typeof value==='function'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',value);else value();return;}var roots=value&&value.nodes?value.nodes:[value];return {nodes:roots,find:function(selector){var found=roots.flatMap(function(n){return Array.from(n.querySelectorAll(selector));});var result=$(null);result.nodes=found;result.addBack=function(sel){result.nodes=Array.from(new Set(found.concat(roots.filter(function(n){return n.matches&&n.matches(sel);})))) ;return result;};result.each=function(fn){result.nodes.forEach(function(n){fn.call(n);});};return result;}};};
</script><script src="/gadget.js"></script></html>`;
const files={'/gadget.js':['../.demo/huiji-preview/Gadget-ChunkbaseNH.js','text/javascript'],'/gadget.css':['../.demo/huiji-preview/Gadget-ChunkbaseNH.css','text/css'],'/common.css':['../.demo/huiji-common.css','text/css']};
const install=['Gadget-ChunkbaseNH.js','Gadget-ChunkbaseNH.css','Gadget_definition-ChunkbaseNH.json','Template-ChunkbaseNH.wikitext','Test.wikitext'];
http.createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(page);return;}
    if(pathname==='/install'){
      const sections=await Promise.all(install.map(async name=>'<h2>'+name+'</h2><textarea aria-label="'+name+'" rows="8" style="width:95%">'+(await readFile(new URL('../artifacts/huiji/'+name,import.meta.url),'utf8')).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</textarea>'));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end('<!doctype html><meta charset="utf-8"><title>灰机零件安装内容</title><h1>已构建的灰机零件</h1>'+sections.join(''));return;
    }
    const spec=files[pathname];if(!spec)throw Error('not found');
    const bytes=await readFile(new URL(spec[0],import.meta.url));res.writeHead(200,{'Content-Type':spec[1]+'; charset=utf-8','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(4176,'127.0.0.1',()=>console.log('Huiji preview: http://127.0.0.1:4176/'));
