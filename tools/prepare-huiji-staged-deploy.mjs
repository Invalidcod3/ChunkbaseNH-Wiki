// Prepare an isolated release using a browser-exported backup. No network writes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';

const root=process.cwd();
const out=path.join(root,'artifacts/huiji-deploy-20261117');
const built=path.join(root,'artifacts/huiji-source');
const prefix='Gadget:ChunkbaseNH/wiki-source-v2/';
const version='20261117-oreui-v1';
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const report=await json(path.join(built,'release.json'));
if(report.prefix!=='Gadget:ChunkbaseNH/wiki-source-v1/')throw Error('This historical v2 migration requires the original v1 build.');
const manifest=await json(path.join(built,'pages/wiki-manifest.json'));
const previous=await json(path.join(out,'backup/wiki-manifest.json'));
const comparison=await json(path.join(out,'comparison.json'));
const sources=new Map(await Promise.all(report.pages.map(async p=>[p.path,await readFile(path.join(built,'pages',p.path),'utf8')])));
const reusable=new Set();
for(const key of comparison.same){
  const text=sources.get(key);
  // JS modules import the environment adapter: never mix the old and new graphs.
  if(text&&!text.includes('wiki-source-v1')&&previous.files[key])reusable.add(key);
}
const rawUrl=key=>reusable.has(key)?previous.files[key]:
  '/index.php?title='+encodeURIComponent(prefix+key)+'&action=raw&ctype='+encodeURIComponent(key.endsWith('.js')?'text/javascript':key.endsWith('.json')?'application/json':key.endsWith('.css')?'text/css':'text/plain')+'&version='+version;
function rewrite(text){
  return text.replace(/\/index\.php\?title=Gadget%3AChunkbaseNH%2Fwiki-source-v1%2F([^&\s"'<>]+)&action=raw&ctype=[^&\s"'<>]+&version=[^&\s"'<>]+/g,(_,key)=>rawUrl(decodeURIComponent(key)))
    .replaceAll('&v=20261116-oreui-layout-draft-v8','&v='+version);
}

// Reuse the deployed atlas wherever pixels still match. Only new small icons
// travel with the project manifest; the OreUI library is never included.
const oldAtlas=PNG.sync.read(await readFile(path.join(built,'ChunkbaseNH-supplement-5f6edc4437a4.png')));
const rects={};let reusedAtlas=0,inlineIcons=0;
for(const [key,currentRect] of Object.entries(manifest.atlas.rects)){
  const data=await readFile(path.join(root,'dist',key));
  const current=PNG.sync.read(data),oldRect=previous.atlas.rects[key];
  let same=false;
  if(oldRect&&oldRect[2]===current.width&&oldRect[3]===current.height){
    const crop=new PNG({width:current.width,height:current.height});
    PNG.bitblt(oldAtlas,crop,oldRect[0],oldRect[1],oldRect[2],oldRect[3],0,0);
    same=crop.data.equals(current.data);
  }
  if(same){rects[key]=oldRect;reusedAtlas++;}
  else if(key==='assets/rwg2_twilight_poppy.png'){
    // Verified via the Wiki imageinfo response in Chrome, 2026-11-17.
    manifest.assets[key]={url:'https://huiji-public.huijistatic.com/gtnh/uploads/0/0a/Icon_minecraft_red_flower.png',file:'File:Icon minecraft red flower.png',size:currentRect.slice(2)};
  }else{
    manifest.assets[key]={url:'data:image/png;base64,'+data.toString('base64'),size:currentRect.slice(2)};
    inlineIcons++;
  }
}
manifest.atlas={url:previous.atlas.url,rects};
for(const key of Object.keys(manifest.files))manifest.files[key]=rawUrl(key);
manifest.files['wiki-manifest.json']=rawUrl('wiki-manifest.json');
sources.set('wiki-manifest.json',JSON.stringify(manifest,null,2)+'\n');

const pages=[];
for(const [key,value] of sources){
  if(reusable.has(key))continue;
  const content=rewrite(value),file=path.join(out,'pages',key);
  await mkdir(path.dirname(file),{recursive:true});await writeFile(file,content);
  pages.push({title:prefix+key,path:key,bytes:Buffer.byteLength(content),sha256:createHash('sha256').update(content).digest('hex')});
}
let html=await readFile(path.join(built,'Html-ChunkbaseNH.html'),'utf8');
html=rewrite(html.replaceAll('&amp;','&')).replaceAll('&','&amp;');
await writeFile(path.join(out,'Html-ChunkbaseNH.html'),html);
await writeFile(path.join(out,'Module-ChunkbaseNH.lua'),await readFile(path.join(built,'Module-ChunkbaseNH.lua')));
await writeFile(path.join(out,'Template-ChunkbaseNH.wikitext'),await readFile(path.join(built,'Template-ChunkbaseNH.wikitext')));
const result={prefix,version,pages,reused:[...reusable],reusedAtlas,inlineIcons,plantIcon:'File:Icon minecraft red flower.png',externalLibraries:report.externalLibraries};
if(pages.some(p=>/OreUI/.test(p.title)))throw Error('Public OreUI pages must not be deployed');
await writeFile(path.join(out,'release.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({pages:pages.length,reused:reusable.size,reusedAtlas,inlineIcons,plantIcon:result.plantIcon},null,2));
