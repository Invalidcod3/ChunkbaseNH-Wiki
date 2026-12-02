import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {collectWikiSources} from '../../tools/huiji-source-graph.mjs';
import {resourceIconCatalog} from '../../dist/assets/resources/catalog.js';
import {PNG} from 'pngjs';

test('Wiki source graph retains lazy capabilities and prunes old entry points',async()=>{
  const graph=await collectWikiSources(fileURLToPath(new URL('../../',import.meta.url)));
  for(const file of ['embed.js','embed.html','engine/worker.js','engine/native.js','packs/spawn/selection.js','packs/resources/shards/0-ORES.json','packs/resources/shards/0-FLUID.json'])assert.ok(graph.included.includes(file),file);
  for(const file of ['app.js','index.html','theme-ui.js','preferences.js','export.js','engine/gpu-compute.js','packs/resources/provider.js','packs/resources/profile.json','assets/ui/dimension-EA.png','engine/save-contract.js'])assert.ok(graph.excluded.includes(file),file);
});

test('Separate Wiki release resolves every module and preserves resource prediction data',async()=>{
  const root=new URL('../../artifacts/huiji-source/',import.meta.url);
  const release=JSON.parse(await readFile(new URL('release.json',root)));
  const manifest=JSON.parse(await readFile(new URL('pages/wiki-manifest.json',root)));
  assert.ok(release.reusedFiles.length>0);
  assert.deepEqual(release.externalLibraries,['ext.gadget.OreUI','ext.gadget.OreUICSS']);
  assert.ok(release.pages.every(page=>!/(?:^|\/)OreUI(?:Theme|Wiki)?\.(js|css)$/i.test(page.path)), 'the release must not publish library source pages');
  assert.ok(manifest.atlas.url);
  for(const page of release.pages) {
    if(page.path.startsWith('packs/resources/shards/')) {
      const original=JSON.parse(await readFile(new URL('../../runtime/'+page.path,import.meta.url)));
      const strip=obj=>{if(!obj||typeof obj!=='object')return;for(const k of Object.keys(obj)){if(k==='icon'&&typeof obj[k]==='string'&&obj[k].startsWith('iVBOR'))delete obj[k];else strip(obj[k]);}};
      strip(original);
      assert.deepEqual(JSON.parse(await readFile(new URL('pages/'+page.path,root))),original,page.path);
    }
    if(page.path.endsWith('.js')&&page.path!=='loader.js'&&page.path!=='wiki-environment.js') {
      const source=await readFile(new URL('pages/'+page.path,root),'utf8');
      for(const match of source.matchAll(/title=([^&"']+)&action=raw/g))assert.ok(release.pages.some(p=>p.title===decodeURIComponent(match[1])),'unresolved '+match[1]);
    }
  }
  const loader=await readFile(new URL('loader.js',root),'utf8');
  assert.ok(!loader.includes('DecompressionStream'));
  assert.ok(!loader.includes('atob('));
});

test('Wiki ore markers use exact flat textures, never material item cube renders',async()=>{
  const root=new URL('../../artifacts/huiji-source/',import.meta.url);
  const release=JSON.parse(await readFile(new URL('release.json',root)));
  const manifest=JSON.parse(await readFile(new URL('pages/wiki-manifest.json',root)));
  const atlas=PNG.sync.read(await readFile(new URL(release.atlasName,root)));
  const files=new Set(Object.values(resourceIconCatalog).flatMap(modes=>Object.values(modes.ORES||{}).map(icon=>icon.flat)));
  for(const file of files){
    const key='assets/resources/'+file+'.png';
    assert.ok(!manifest.assets[key]?.url,'flat ore replaced by a Wiki item render: '+key);
    const rect=manifest.atlas.rects[key];assert.ok(rect,key);
    const original=PNG.sync.read(await readFile(new URL('../../dist/'+key,import.meta.url)));
    const actual=new PNG({width:rect[2],height:rect[3]});
    PNG.bitblt(atlas,actual,rect[0],rect[1],rect[2],rect[3],0,0);
    assert.equal(actual.width,original.width);assert.equal(actual.height,original.height);
    assert.deepEqual(actual.data,original.data,key);
  }
});

test('Wiki source controls have no runtime dependency on mw or jQuery',async()=>{
  for(const file of ['integration.js','controls.js','source-frame.js','bootstrap.js']){
    const source=await readFile(new URL('../../artifacts/huiji-source/pages/wiki/'+file,import.meta.url),'utf8');
    assert.doesNotMatch(source,/\bmw\.|\bjQuery\b|\$content\.find|\.loader\.using/);
  }
});
