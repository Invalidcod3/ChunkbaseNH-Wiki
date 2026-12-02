import {mergePackRegistries} from './merge-pack-registry.mjs';
import {build} from 'esbuild';
import {readFile,writeFile,readdir,mkdir,mkdtemp,rm,cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'artifacts/huiji-native');
await mkdir(out,{recursive:true});
const stage=await mkdtemp(path.join(out,'stage-'));
try {
  await buildNative();
} finally {
  await rm(stage,{recursive:true,force:true});
}

async function buildNative() {
  await cp(path.join(root,'dist'),stage,{recursive:true});
  await cp(path.join(root,'runtime'),stage,{recursive:true});
  const registry=mergePackRegistries(JSON.parse(await readFile(path.join(stage,'packs/registry.json'),'utf8')),JSON.parse(await readFile(path.join(root,'dist/packs/registry.json'),'utf8')));
  await cp(path.join(root,'dist/packs'),path.join(stage,'packs'),{recursive:true});
  await writeFile(path.join(stage,'packs/registry.json'),JSON.stringify(registry));
  const dispatch='export function importWikiProvider(value){const key=new URL(value).pathname;switch(key){'+registry.packs.map(p=>{
   const relative='packs/'+p.entry.replace(/^\.\//,'');
   return 'case '+JSON.stringify('/'+relative)+': return import('+JSON.stringify('./'+relative)+');';
  }).join('')+'default:return Promise.reject(new Error("Unknown installed function pack: "+key));}}';
  await writeFile(path.join(stage,'wiki-providers.js'),dispatch);
  const virtualOrigin='https://chunkbasenh.invalid'; // Virtual file keys only; never requested over the network.
  const plugin={name:'wiki-native-files',setup(b){b.onLoad({filter:/\.js$/},async(args)=>{
   let text=await readFile(args.path,'utf8');
   const relative=path.relative(stage,args.path).replaceAll('\\','/');
   if(relative==='engine/packs.js')text='import {importWikiProvider} from "../wiki-providers.js";\n'+text.replace('importer=url=>import(url)','importer=importWikiProvider');
   if(relative==='app.js'){
    text=text.replaceAll(/`\.\/assets\/\$\{([^}]+)\}\.png`/g,'globalThis.__cbAsset(`assets/${$1}.png`)');
    text=text.replace('readMapLink(location.href,','readMapLink(globalThis.__cbMapUrl||location.href,');
    text=text.replace('applyLinkedView(view,linkedState,Object.keys(kinds));','const initialFilters=view.filtered;applyLinkedView(view,linkedState,Object.keys(kinds));if(!linkedState.poi)view.filtered=initialFilters;');
   }
   if(relative==='theme-ui.js')text=text.replace('function icon(src, symbolic = false) {','function icon(src, symbolic = false) {\n  src=globalThis.__cbAsset(src);');
   if(relative==='resource-icons.js')text=text.replace('`./assets/resources/${file}.png`','globalThis.__cbAsset(`assets/resources/${file}.png`)');
   text=text.replaceAll('import.meta.url',JSON.stringify(virtualOrigin+'/'+relative));
   return {contents:text,loader:'js',resolveDir:path.dirname(args.path)};
  });}};
  const bundle=async entry=>(await build({entryPoints:[path.join(stage,entry)],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'inline',plugins:[plugin]})).outputFiles[0].text;
  const [main,worker]=await Promise.all([bundle('app.js'),bundle('engine/worker.js')]);
  const files={},assets={};
  const mime={'.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.otf':'font/otf','.woff2':'font/woff2'};
  async function walk(dir,prefix=''){for(const entry of await readdir(dir,{withFileTypes:true})){
   const name=prefix+entry.name,absolute=path.join(dir,entry.name);
   if(entry.isDirectory())await walk(absolute,name+'/');
   else if(name.endsWith('.json'))files[name]=await readFile(absolute,'utf8');
   else if(name.startsWith('assets/')&&mime[path.extname(name)])assets[name]='data:'+mime[path.extname(name)]+';base64,'+(await readFile(absolute)).toString('base64');
  }}
  await walk(stage);
  function asset(name){const key=name.replace(/^\.\//,'');if(!assets[key])throw Error('Missing asset: '+name);return assets[key];}
  let css=(await readFile(path.join(stage,'style.css'),'utf8'))+'\n'+await readFile(path.join(stage,'theme.css'),'utf8')+'\n'+await readFile(path.join(stage,'map-tools.css'),'utf8');
  css=css.replace(/url\(['"]?(\.\/assets\/[^)'"\s]+)['"]?\)/g,(_,name)=>'url("'+asset(name)+'")');
  let html=await readFile(path.join(stage,'index.html'),'utf8');
  html=html.replace(/<link\b[^>]*>/g,'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
  html=html.replace(/src="(\.\/assets\/[^"\s]+)"/g,(_,name)=>'src="'+asset(name)+'"');
  html=html.replace('</head>','<style>'+css+'</style></head>');
  html=html.replace('class="brand" href="./"','class="brand" href="#"');
  html=html.replace('href="./LICENSE.txt"','href="https://www.gnu.org/licenses/gpl-3.0.html"');
  const virtualRuntime=await readFile(path.join(root,'mediawiki/huiji/native-runtime.js'),'utf8');
  const payload={schema:1,html,main,worker,files,assets,runtime:virtualRuntime};
  const json=JSON.stringify(payload),compressed=gzipSync(json,{level:9}),hash=createHash('sha256').update(compressed).digest('hex');
  const packageName='Gadget:ChunkbaseNH.package-'+hash.slice(0,16)+'.js';
  await writeFile(path.join(out,'package.js'),JSON.stringify(compressed.toString('base64'))+'\n');
  const loader=(await readFile(path.join(root,'mediawiki/huiji/native-loader.js'),'utf8')).replace('__PACKAGE_TITLE__',packageName).replace('__PACKAGE_SHA256__',hash);
  await writeFile(path.join(out,'loader.js'),loader);
  const template=await readFile(path.join(root,'mediawiki/huiji/Html-ChunkbaseNH.html'),'utf8');
  const loaderName='Gadget:ChunkbaseNH.native-loader-'+hash.slice(0,16)+'.js';
  await writeFile(path.join(out,'Html-ChunkbaseNH.html'),template.replace('__CHUNKBASE_NATIVE_LOADER_URL__','/index.php?title='+encodeURIComponent(loaderName)+'&amp;action=raw&amp;ctype=text/javascript'));
  await cp(path.join(root,'mediawiki/huiji/Module-ChunkbaseNH.lua'),path.join(out,'Module-ChunkbaseNH.lua'));
  await cp(path.join(root,'mediawiki/huiji/Template-ChunkbaseNH.native.wikitext'),path.join(out,'Template-ChunkbaseNH.wikitext'));
  const report={packageName,loaderName,sha256:hash,compressedBytes:compressed.length,pageBytes:Math.ceil(compressed.length/3)*4+3,uncompressedBytes:Buffer.byteLength(json),mainBytes:Buffer.byteLength(main),workerBytes:Buffer.byteLength(worker),dataFiles:Object.keys(files).length,assets:Object.keys(assets).length};
  await writeFile(path.join(out,'release.json'),JSON.stringify(report,null,2)+'\n');
  console.log(report);
}
