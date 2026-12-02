import {mergePackRegistries} from './merge-pack-registry.mjs';
import {init, parse} from 'es-module-lexer';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export function enrichFluidColors(registry,profile){
  for(const pack of registry.packs)for(const dimension of pack.dimensions||[]){
    const rules=profile.dimensions.find(d=>d.id===dimension.id);
    const colors=new Map((rules?.fluids||[]).filter(f=>f.display).map(f=>[f.display.id,f.display.color]));
    for(const option of dimension.resourceOptions?.FLUID||[]){
      const color=colors.get(option.id);
      if(/^#[0-9a-f]{6}$/i.test(color||''))option.color=color;
    }
  }
}

export function wikiSourceVariant(source,key) {
  if(key==='packs/rwg2/provider.js')return source
    .replace("import {gpuCompute} from '../../engine/gpu-compute.js';", "import {predictStructures} from '../../engine/native.js';")
    .replace("import {createRwg2GpuSampler} from '../../engine/rwg2-gpu-blend.js';", '')
    .replace('  prepareSamples: createRwg2GpuSampler(engine,gpuCompute),\n', '')
    .replace('gpuCompute.structures(query,options)', 'predictStructures(query)');
  if(key==='engine/prospecting.js'||key==='engine/ore-verification.js')return source.replaceAll('../packs/rwg2-209/selection.js','../packs/rwg2/provider.js');
  if(key==='engine/lazy-native.js')return source.replace("loadGpu=()=>import('./gpu-compute.js')","loadGpu=()=>Promise.reject(new Error('GPU compute is not exposed by the Wiki interface'))");
  if(key==='engine/rwg-structures.js')return source.replace("import { gpuCompute } from './gpu-compute.js';","import { predictStructures } from './native.js';").replace('gpuCompute.structures(q,{signal})','predictStructures(q)');
  return source;
}

export async function collectWikiSources(root) {
  await init;
  const files=new Map(), reasons=new Map();
  async function walk(dir,prefix='') {
    for(const entry of await readdir(dir,{withFileTypes:true})) {
      const key=prefix+entry.name, absolute=path.join(dir,entry.name);
      if(entry.isDirectory())await walk(absolute,key+'/');
      else files.set(key,absolute);
    }
  }
  await walk(path.join(root,'dist'));await walk(path.join(root,'runtime'));
  const pending=[];
  function include(key,reason) {
    if(!files.has(key))throw Error('Missing Wiki dependency: '+key+' ('+reason+')');
    if(!reasons.has(key)){reasons.set(key,[reason]);pending.push(key);}
    else if(!reasons.get(key).includes(reason))reasons.get(key).push(reason);
  }
  const relative=(from,specifier)=>path.posix.normalize(path.posix.join(path.posix.dirname(from),specifier));
  for(const entry of ['embed.html','embed.css','map-tools.css','embed.js','engine/worker.js'])include(entry,'Wiki controls calling layer');
  const registry=mergePackRegistries(JSON.parse(await readFile(path.join(root,'runtime/packs/registry.json'),'utf8')),JSON.parse(await readFile(path.join(root,'dist/packs/registry.json'),'utf8')));
  // Older runtime descriptors omit colors. Reuse the prediction profile's exact palette.
  if(files.has('packs/resources/profile.json'))enrichFluidColors(registry,JSON.parse(await readFile(files.get('packs/resources/profile.json'),'utf8')));
  for(const key of files.keys())if(key.startsWith('packs/rwg2/'))files.set(key,path.join(root,'dist',key));
  // Both Smooth engines fit the two existing JS page titles. The build puts
  // each provider beside its engine, so selecting one downloads only that version.
  for(const pack of registry.packs){
    if(pack.overworldGenerators?.includes('rwg2-smooth'))pack.entry='./rwg2/selection.js';
    if(pack.overworldGenerators?.includes('rwg2-smooth-291'))pack.entry='./rwg2/provider.js';
    include(relative('packs/registry.json',pack.entry),'selectable function pack: '+pack.id);
  }
  while(pending.length) {
    const key=pending.shift();
    if(!/\.(?:js|css|html)$/.test(key))continue;
    const source=wikiSourceVariant(await readFile(files.get(key),'utf8'),key);
    if(key.endsWith('.js')) {
      for(const imp of parse(source)[0]) {
        if(imp.specifier?.startsWith('.'))include(relative(key,imp.specifier.split('?')[0]),key+' import');
        else if(imp.type==='dynamic'&&!imp.specifier&&key!=='engine/packs.js')throw Error('Unclassified dynamic import in '+key);
      }
      for(const match of source.matchAll(/new URL\(\s*['"]([^'"]+\.json)['"]\s*,\s*import\.meta\.url/g))include(relative(key,match[1]),key+' data');
    }
    if(key==='packs/resources/lazy-provider.js') {
      for(const file of files.keys())if(file.startsWith('packs/resources/shards/')&&file.endsWith('.json'))include(file,'dimension/layer lazy resource profile');
    }
    for(const match of source.matchAll(/(?:['"(])(?:\.\/)?(assets\/[^'"\s)$`]+\.(?:svg|png|ttf|otf))/g))include(match[1],key+' asset');
  }
  // The renderer and selectors construct these paths; resolve the actual catalog values.
  const {markerAssets}=await import(pathToFileURL(files.get('marker-assets.js')));
  for(const name of new Set(Object.values(markerAssets)))include('assets/'+name+'.png','marker-assets.js catalog');
  const {dimensionIcons}=await import(pathToFileURL(files.get('dimension-icons.js')));
  for(const name of [...Object.values(dimensionIcons).map(value=>'dimension-'+value),'stone'])include('assets/ui/'+name+'.png','dimension-icons.js catalog');
  const {resourceIconCatalog}=await import(pathToFileURL(files.get('assets/resources/catalog.js')));
  for(const modes of Object.values(resourceIconCatalog))for(const entries of Object.values(modes))for(const shapes of Object.values(entries))if(shapes.flat)include('assets/resources/'+shapes.flat+'.png','flat icons used by Wiki map');
  return {files,reasons,registry,included:[...reasons.keys()].sort(),excluded:[...files.keys()].filter(k=>!reasons.has(k)).sort()};
}

export async function rewriteWikiModule(source,key,{rawUrl,environmentUrl,virtualOrigin='https://chunkbasenh.invalid'}) {
  await init;
  // import.meta can occur inside a dynamic import expression. Rewrite it in a
  // separate pass so overlapping source ranges cannot corrupt the module.
  const metaEdits=parse(source)[0].filter(imp=>imp.type==='import-meta'&&source.slice(imp.end,imp.end+4)==='.url');
  for(const imp of metaEdits.sort((a,b)=>b.start-a.start))source=source.slice(0,imp.start)+JSON.stringify(virtualOrigin+'/'+key)+source.slice(imp.end+4);
  const edits=[];
  for(const imp of parse(source)[0]) {
    if(imp.specifier?.startsWith('.')) {
      const target=path.posix.normalize(path.posix.join(path.posix.dirname(key),imp.specifier));
      if(imp.type==='dynamic'&&imp.specifier.includes('?')){
        edits.push([imp.start,imp.end,'globalThis.__cbModuleUrl('+JSON.stringify(virtualOrigin+'/'+target)+')']);
        continue;
      }
      const url=rawUrl(target);
      edits.push([imp.start,imp.end,imp.type==='dynamic'?JSON.stringify(url):url]);
    } else if(imp.type==='dynamic'&&!imp.specifier)edits.push([imp.start,imp.end,'globalThis.__cbModuleUrl('+source.slice(imp.start,imp.end)+')']);
  }
  for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,start)+value+source.slice(end);
  return 'import '+JSON.stringify(environmentUrl)+';\n'+source;
}
