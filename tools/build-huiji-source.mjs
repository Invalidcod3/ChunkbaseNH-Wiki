import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';
import {build} from 'esbuild';
import {collectWikiSources,rewriteWikiModule,wikiSourceVariant} from './huiji-source-graph.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'artifacts/huiji-source');
const graph=await collectWikiSources(root);
// Keep the production namespace stable between releases. The version query
// identifies the build without creating another set of editable Wiki pages.
const prefix='Gadget:ChunkbaseNH/wiki-source-v2/';
const sourceVersion='20261201-point-verification';
const rawUrl=key=>'/index.php?title='+encodeURIComponent(prefix+key)+'&action=raw&ctype='+encodeURIComponent(key.endsWith('.js')?'text/javascript':key.endsWith('.json')?'application/json':key.endsWith('.css')?'text/css':'text/plain')+'&version='+sourceVersion;
const candidates=JSON.parse(await readFile(path.join(out,'texture-candidates.json')));
const wikiTextures=JSON.parse(await readFile(path.join(root,'mediawiki/huiji/wiki-textures.json')));
const pages=[],manifest={schema:1,files:{},assets:{},atlas:{url:'',rects:{}}};
const pagesDir=path.join(out,'pages');
await mkdir(pagesDir,{recursive:true});
async function page(key,source) {
  await mkdir(path.dirname(path.join(pagesDir,key)),{recursive:true});
  await writeFile(path.join(pagesDir,key),source);
  manifest.files[key]=rawUrl(key);
  pages.push({title:prefix+key,path:key,bytes:Buffer.byteLength(source),sha256:createHash('sha256').update(source).digest('hex')});
}
const missing=[];
for(const key of graph.included.filter(k=>k.endsWith('.png'))) {
  if(key==='assets/rwg2_twilight_dandelion.png'){
    const bytes=await readFile(graph.files.get(key));
    const {width,height}=PNG.sync.read(bytes);
    manifest.assets[key]={url:'data:image/png;base64,'+bytes.toString('base64'),size:[width,height]};
    continue;
  }
  const name=candidates[key]?.slice(5,-4),directory=wikiTextures.files[name];
  if(directory){
    const original=PNG.sync.read(await readFile(graph.files.get(key)));
    manifest.assets[key]={url:wikiTextures.uploadRoot+directory+'/'+encodeURIComponent(wikiTextures.fileNames?.[name]||name+'.png'),file:'File:'+name+'.png',size:[original.width,original.height]};
  }
  else missing.push(key);
}
// Pack only missing images. This is a PNG transport atlas, not a code/data bundle.
const decoded=await Promise.all(missing.map(async key=>[key,PNG.sync.read(await readFile(graph.files.get(key)))]));
let x=0,y=0,rowHeight=0;const width=1024;
for(const [key,png] of decoded) {
  if(png.width>width)throw Error('Unexpected oversized icon: '+key);
  if(x+png.width>width){x=0;y+=rowHeight;rowHeight=0;}
  manifest.atlas.rects[key]=[x,y,png.width,png.height];x+=png.width+2;rowHeight=Math.max(rowHeight,png.height+2);
}
const atlas=new PNG({width,height:Math.max(1,y+rowHeight)});
for(const [key,png] of decoded){const [px,py]=manifest.atlas.rects[key];PNG.bitblt(png,atlas,0,0,png.width,png.height,px,py);}
const atlasData=PNG.sync.write(atlas),atlasHash=createHash('sha256').update(atlasData).digest('hex').slice(0,12);
const atlasName='ChunkbaseNH-supplement-'+atlasHash+'.png';
await writeFile(path.join(out,atlasName),atlasData);
let atlasLocation;
try{atlasLocation=JSON.parse(await readFile(path.join(out,'atlas-upload.json')));}catch{}
manifest.atlas.url=atlasLocation?.file===atlasName?atlasLocation.url:'/wiki/Special:FilePath/'+atlasName;

for(const key of graph.included) {
  if(/\.(?:png|ttf|otf)$/.test(key))continue;
  let source=key==='packs/registry.json'?JSON.stringify(graph.registry):await readFile(graph.files.get(key),'utf8');
  if(key.endsWith('.js')) {
    if(key==='packs/rwg2/selection.js'||key==='packs/rwg2/provider.js'){
      const modern=key.endsWith('/provider.js');
      const dir=path.join(root,'dist/packs',modern?'rwg2-209':'rwg2');
      let wrapper=wikiSourceVariant(await readFile(path.join(dir,'provider.js'),'utf8'),'packs/rwg2/provider.js');
      const profile=await readFile(path.join(dir,'profile.json'),'utf8');
      wrapper=wrapper.replace(/const response = await fetch\([\s\S]*?const profile = await response\.json\(\);/,
        ()=> 'const profile='+JSON.stringify(JSON.parse(profile))+';');
      wrapper=wrapper.replaceAll('./selection.js?instance=', './'+path.basename(key)+'?instance=');
      if(modern){
        // Older cached registries still route explicit 2.9.0 requests here.
        wrapper=wrapper.replace('export const provider = ','const modernProvider = ');
        wrapper+=`
export const provider = {apiVersion:1};
for(const method of ['sampleBiomes','predictSpawn','predictStructures','verifyStructurePoint']){
  provider[method]=async(query,options)=>{
    const selected=query.config?.overworldGenerator==='rwg2-smooth'
      ? (await import(new URL('./selection.js',import.meta.url))).provider : modernProvider;
    return selected[method](query,options);
  };
}
`;
      }
      const bundled=await build({stdin:{contents:wrapper+"\nexport * from './selection.js';",resolveDir:dir},
        bundle:true,external:['../../engine/*','./'+path.basename(key)+'?instance=*'],format:'esm',target:'es2022',write:false,logLevel:'silent'});
      source=bundled.outputFiles[0].text;
    }
    source=wikiSourceVariant(source,key);
    if(key==='embed.js') {
      source=source.replaceAll(/`\.\/assets\/\$\{([^}]+)\}\.png`/g,'globalThis.__cbAsset(`assets/${$1}.png`)');
      source=source.replace('new URLSearchParams(location.search)','new URLSearchParams(globalThis.__cbEmbedSearch||location.search)');
      source=source.replace("mapLink(new URL('./index.html',import.meta.url),current)","undefined");
    }
    if(key==='lazy-marker-images.js')source=source.replace('new URL(`./assets/${name}.png`,import.meta.url).href','globalThis.__cbAsset(`assets/${name}.png`)').replace('image.onload=onLoad;',`image.onload=()=>{fitMarkerImage(image,globalThis.__cbAssetSize('assets/'+name+'.png'));onLoad();};`);
    if(['lazy-marker-images.js','resource-view.js'].includes(key))source=source.replace(/(image\.src\s*=)/g,"image.crossOrigin='anonymous';$1");
    if(key==='assets/resources/catalog.js')source=source.replace(/,?"cube":"[^"]+"/g,'');
    if(key==='resource-icons.js')source=source.replace('`./assets/resources/${file}.png`','globalThis.__cbAsset(`assets/resources/${file}.png`)').replace("if(deposit.icon)return 'data:image/png;base64,'+deposit.icon;","// Wiki uses shared File images through the icon catalog.");
    if(key==='dimension-icons.js')source=source.replace('new URL(`./assets/ui/${file}.png`,import.meta.url).href','globalThis.__cbAsset(`assets/ui/${file}.png`)');
    source=await rewriteWikiModule(source,key,{rawUrl,environmentUrl:rawUrl('wiki-environment.js')});
  }else if(key.endsWith('.json')) {
    const value=JSON.parse(source);
    // Remove duplicated display-only PNGs, never modify generation values/tables.
    const removeIcons=obj=>{if(!obj||typeof obj!=='object')return;for(const k of Object.keys(obj)){if(k==='icon'&&typeof obj[k]==='string'&&obj[k].startsWith('iVBOR'))delete obj[k];else removeIcons(obj[k]);}};
    removeIcons(value);source=JSON.stringify(value,null,2)+'\n';
  }else if(key.endsWith('.css')) {
    source=source.replace(/url\(['"]?(\.\/assets\/[^)'"\s]+)['"]?\)/g,(_,asset)=>{
      const key=asset.slice(2);
      return 'url("'+(/\.(?:ttf|otf)$/.test(key)?'__FONT('+key+')__':'__WIKI_ASSET('+key+')__')+'")';
    });
    for(const font of graph.included.filter(k=>/\.(?:ttf|otf)$/.test(k)))source=source.replaceAll('__FONT('+font+')__','data:font/'+(font.endsWith('.ttf')?'ttf':'otf')+';base64,'+(await readFile(graph.files.get(font))).toString('base64'));
    if(key==='embed.css'||key==='map-tools.css')source='@layer chunkbasenh-map {\n'+source+'\n}';
  }else if(key==='embed.html') {
    source=source.replace(/<link\b[^>]*>/g,'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
    source=source.replace(/src="\.\/(assets\/[^"\s]+)"/g,'data-wiki-asset="$1"');
    source=source.replace('class="brand" href="./"','class="brand" href="#"').replace('href="./LICENSE.txt"','href="https://gtnh.huijiwiki.com/wiki/'+encodeURIComponent(prefix+'LICENSE.txt')+'"');
  }else if(key.endsWith('.svg'))manifest.assets[key]={svg:true};
  await page(key,source);
}
for(const key of ['LICENSE.txt','NOTICE.md','i18n/Translation-of-GTNH-LICENSE.txt','i18n/Translation-of-GTNH-NOTICE.txt'])await page(key,await readFile(graph.files.get(key),'utf8'));
await page('wiki-environment.js',(await readFile(path.join(root,'mediawiki/huiji/source-environment.js'),'utf8')).replace('__MANIFEST_URL__',rawUrl('wiki-manifest.json')));
const controlFiles=['integration.js','controls.js','source-frame.js'];
for(const name of controlFiles) {
  let source=await readFile(path.join(root,'mediawiki/huiji',name),'utf8');
  if(name==='integration.js')source=source.replace("'__CHUNKBASENH_EMBED_URL__'",'new URL('+JSON.stringify(rawUrl('embed.html'))+',location.origin).href');
  if(name==='source-frame.js')source=source.replace('__EMBED_MODULE_URL__',rawUrl('embed.js')).replace('__FRAME_UI_MODULE_URL__',rawUrl('wiki/frame-ui.js'));
  source=source.replaceAll('mw.chunkbaseNH','mw.chunkbaseNHSource').replaceAll('chunkbasenh.mount','chunkbasenh.source.mount').replaceAll('chunkbasenh.update','chunkbasenh.source.update').replaceAll('chunkbasenh.oreui','chunkbasenh.source.oreui').replaceAll('.chunkbasenh-huiji','.chunkbasenh-wiki-source');
  source=source.replaceAll('mw.', 'window.chunkbaseNHWikiRuntime.');
  await page('wiki/'+name,source);
}
let bootstrap=await readFile(path.join(root,'mediawiki/ChunkbaseNH/resources/bootstrap.js'),'utf8');
bootstrap=bootstrap.replace('item.frame.src=url.href;','integration.loadFrame(item.frame,url).catch(function(error){if(item.frame)publish(item,{type:"status",message:error.message,error:true});});');
bootstrap=bootstrap.replaceAll('mw.chunkbaseNH','mw.chunkbaseNHSource').replaceAll('chunkbasenh.mount','chunkbasenh.source.mount').replaceAll('chunkbasenh.update','chunkbasenh.source.update');
bootstrap=bootstrap.replace("$content.find(selector).addBack(selector).each(function(){register(this);});", "if($content.matches&&$content.matches(selector))register($content);$content.querySelectorAll(selector).forEach(register);");
bootstrap=bootstrap.replace('new MutationObserver(function(records){', `new MutationObserver(function(records){
    records.forEach(function(record){record.addedNodes.forEach(function(node){
      if(node.nodeType!==1)return;
      if(node.matches(selector))register(node);
      node.querySelectorAll(selector).forEach(register);
    });});`);
// The Wiki build always supplies inline controls. Remove the unreachable OOUI path.
bootstrap=bootstrap.replace(/      mw\.loader\.using\('ext\.chunkbasenh\.controls'\)[\s\S]*?error:true\}\);\}\);/, '');
bootstrap=bootstrap.replaceAll('mw.', 'window.chunkbaseNHWikiRuntime.');
await page('wiki/bootstrap.js',bootstrap);
let controlsCss=(await readFile(path.join(root,'mediawiki/huiji/ChunkbaseNH.css'),'utf8')).replaceAll('.chunkbasenh-huiji','.chunkbasenh-wiki-source');
for(const [name,file] of Object.entries({DICE:'mediawiki/ChunkbaseNH/resources/icons/dice-5.svg',COPY:'mediawiki/ChunkbaseNH/resources/icons/copy.svg',GRID:'mediawiki/ChunkbaseNH/resources/icons/grid-4x4.svg',REFRESH:'mediawiki/ChunkbaseNH/resources/icons/refresh.svg',MAP_PIN:'dist/assets/ui/map-pin.svg',BOX:'dist/assets/ui/box.svg',DROPLET:'dist/assets/ui/droplet.svg',BIOME:'dist/assets/ui/trees.svg'})) {
  const svg=await readFile(path.join(root,file),'utf8');
  controlsCss=controlsCss.replaceAll('__CHUNKBASENH_'+name+'__','data:image/svg+xml,'+encodeURIComponent(svg).replaceAll("'",'%27'));
}
await page('wiki/controls.css',controlsCss);
await page('wiki/frame-ui.js',(await readFile(path.join(root,'mediawiki/huiji/frame-ui.js'),'utf8')).replace('__FRAME_UI_CSS__',rawUrl('wiki/frame-ui.css')));
await page('wiki/frame-ui.css',(await readFile(path.join(root,'mediawiki/huiji/frame-ui.css'),'utf8'))+'\n:root{--chunkbasenh-copy-icon:url("data:image/svg+xml;base64,'+(await readFile(path.join(root,'mediawiki/ChunkbaseNH/resources/icons/copy.svg'))).toString('base64')+'");}\n');
const controlsVersion=sourceVersion;
let loader=(await readFile(path.join(root,'mediawiki/huiji/source-loader.js'),'utf8')).replace('__CONTROLS_CSS__',rawUrl('wiki/controls.css')).replace('__SCRIPTS__',JSON.stringify([...controlFiles,'bootstrap.js'].map(name=>rawUrl('wiki/'+name)+'&v='+controlsVersion)));
await page('loader.js',loader);await writeFile(path.join(out,'loader.js'),loader);
await page('wiki-manifest.json',JSON.stringify(manifest,null,2)+'\n');
const html=(await readFile(path.join(root,'mediawiki/huiji/Html-ChunkbaseNH.source.html'),'utf8')).replace('__CHUNKBASE_SOURCE_LOADER_URL__',(rawUrl('loader.js')+'&v='+controlsVersion).replaceAll('&','&amp;'));
await writeFile(path.join(out,'Html-ChunkbaseNH.html'),html);
await writeFile(path.join(out,'Module-ChunkbaseNH.lua'),await readFile(path.join(root,'mediawiki/huiji/Module-ChunkbaseNH.lua')));
await writeFile(path.join(out,'Template-ChunkbaseNH.wikitext'),await readFile(path.join(root,'mediawiki/huiji/Template-ChunkbaseNH.source.wikitext')));
const xmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const timestamp=new Date().toISOString().replace(/\.\d+Z$/,'Z');
let xml='<?xml version="1.0" encoding="UTF-8"?>\n<mediawiki xmlns="http://www.mediawiki.org/xml/export-0.11/" version="0.11" xml:lang="zh"><siteinfo><sitename>GTNH中文维基</sitename><dbname>gtnh</dbname><base>https://gtnh.huijiwiki.com/wiki/首页</base><generator>MediaWiki</generator><case>first-letter</case><namespaces><namespace key="2300" case="first-letter">Gadget</namespace></namespaces></siteinfo>\n';
for(const item of pages) {
  const ext=path.extname(item.path),model=({'.js':'javascript','.css':'css','.json':'json'})[ext]||'text';
  const format=({javascript:'text/javascript',css:'text/css',json:'application/json',text:'text/plain'})[model];
  const text=await readFile(path.join(pagesDir,item.path),'utf8');
  xml+='<page><title>'+xmlEscape(item.title)+'</title><ns>2300</ns><revision><timestamp>'+timestamp+'</timestamp><contributor><username>Youkoaona</username></contributor><comment>ChunkbaseNH：按依赖分别部署源码；复用 Wiki 图片</comment><model>'+model+'</model><format>'+format+'</format><text xml:space="preserve" bytes="'+Buffer.byteLength(text)+'">'+xmlEscape(text)+'</text></revision></page>\n';
}
xml+='</mediawiki>';await writeFile(path.join(out,'source-pages.xml'),xml);
const report={prefix,pages,externalLibraries:['ext.gadget.OreUI','ext.gadget.OreUICSS'],included:graph.included.map(key=>({path:key,reasons:graph.reasons.get(key)})),excluded:graph.excluded.filter(k=>!pages.some(p=>p.path===k)),atlasName,atlasBytes:atlasData.length,atlasIcons:missing.length,reusedPaths:Object.values(manifest.assets).filter(a=>a.url).length,reusedFiles:[...new Set(Object.values(manifest.assets).map(a=>a.file).filter(Boolean))],readyToPublish:manifest.atlas.url.startsWith('https://')};
await writeFile(path.join(out,'release.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({pages:pages.length,js:pages.filter(p=>p.path.endsWith('.js')).length,json:pages.filter(p=>p.path.endsWith('.json')).length,reusedPaths:report.reusedPaths,reusedFiles:report.reusedFiles.length,atlasName,atlasIcons:missing.length,excluded:report.excluded,readyToPublish:report.readyToPublish},null,2));

