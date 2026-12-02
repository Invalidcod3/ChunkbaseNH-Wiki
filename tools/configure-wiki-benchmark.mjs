// Use only with the disposable local Demo Wiki. `restore` returns to source assets.
import {readFile,writeFile,copyFile,cp} from 'node:fs/promises';
const root=new URL('../',import.meta.url),demo=new URL('.demo/',root),wiki=new URL('mediawiki-1.43.9/',demo);
const variant=process.argv[2];
if(!['before','after','release','restore'].includes(variant))throw Error('Usage: node tools/configure-wiki-benchmark.mjs before|after|release|restore');
await cp(variant==='before'?new URL('perf/before/mediawiki/ChunkbaseNH/',demo):new URL('mediawiki/ChunkbaseNH/',root),new URL('extensions/ChunkbaseNH/',wiki),{recursive:true});
if(variant!=='restore'){
  const file=new URL('extensions/ChunkbaseNH/extension.json',wiki),ext=JSON.parse(await readFile(file));
  ext.ResourceModules['ext.chunkbasenh'].scripts.unshift('resources/perf.js');
  await copyFile(new URL('perf/probe.js',demo),new URL('extensions/ChunkbaseNH/resources/perf.js',wiki));
  await writeFile(file,JSON.stringify(ext));
}
const settings=new URL('LocalSettings.php',wiki);let text=await readFile(settings,'utf8');
text=text.replace(/\n\/\/ Performance benchmark override\n\$wgChunkbaseNHEmbedUrl[^\n]*\n\$wgCacheEpoch[^\n]*\n/g,'');
const url=variant==='restore'?'http://127.0.0.1:4174/embed.html':`http://127.0.0.1:4175/${variant}/embed.html`;
text+=`\n// Performance benchmark override\n$wgChunkbaseNHEmbedUrl = "${url}";\n$wgCacheEpoch = "${new Date().toISOString().replace(/\D/g,'').slice(0,14)}";\n`;
await writeFile(settings,text);
