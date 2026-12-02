import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {harvestcraftCrops,provenance} from '../dist/data/harvestcraft-crops.js';
import {vegetation} from '../dist/data/vegetation-catalog.js';
import {createBiomeSearch} from '../dist/biome-search.js';
import {biomeRegistry} from '../dist/engine/catalog.js';
import {createEmbedCatalog,resolveEmbedOptions,embedControlCatalog} from '../dist/embed-options.js';
import {embedLegendEntries,createEmbedLegend} from '../dist/embed-legend.js';
import {mapLink,readMapLink,applyLinkedView} from '../dist/map-link.js';
import {wikiHarness,Element} from './wiki-harness.mjs';

const biomes=JSON.parse(await readFile(new URL('../dist/packs/registry.json',import.meta.url))).packs[0].biomes;
for(const b of biomes)biomeRegistry.register(b);
const dimensions=[{key:'overworld',id:0,zh:'主世界',map:true,biomeKeys:biomes.map(b=>b.key)},
  {key:'moon',id:28,zh:'月球',map:true,uniformBiome:'galacticraftcore:moon'}];
const catalog=createEmbedCatalog(dimensions,{});
const resolve=(poi,available=catalog,extra={})=>resolveEmbedOptions({layer:'biome',poi,...extra},available);

test('pinned garden-drop data covers 61 plant products and 181 distinct registry IDs',()=>{
  assert.equal(harvestcraftCrops.length,61);
  const ids=harvestcraftCrops.flatMap(c=>[c.id,...c.aliases.filter(a=>a.startsWith('harvestcraft:'))]);
  assert.equal(ids.length,181);assert.equal(new Set(ids.map(id=>id.toLowerCase())).size,181);
  assert.equal(provenance.mod,'HarvestCraft 1.3.15-GTNH');
  assert.equal(provenance.jarSha256,'c5f5c10bca3448c65749b7bd5adb9fa803d40cabc4e07fd3a401a01eff3ac732');
  assert.equal(provenance.settings.gardensdropSeeds,false);
  assert.equal(new Set(harvestcraftCrops.flatMap(c=>c.gardens)).size,12);
  for(const crop of harvestcraftCrops){
    assert.ok(crop.name&&crop.zhName&&crop.gardens.length);
    for(const id of crop.gardens)assert.ok(vegetation.some(v=>v.id===id&&v.category==='Gardens'));
  }
});

test('a crop from each of the twelve drop tables resolves the producing garden in both generators',()=>{
  const pairs={blackberryItem:'berry',cactusfruitItem:'desert',cornItem:'grass',cucumberItem:'gourd',onionItem:'ground',
    coffeebeanItem:'herb',lettuceItem:'leafy',whitemushroomItem:'mushroom',tomatoItem:'stalk',cottonItem:'textile',kiwiItem:'tropical',riceItem:'water'};
  for(const generator of ['rwg2-smooth','rwg-alpha']){
    const available=createEmbedCatalog(dimensions,{overworldGenerator:generator});
    for(const [item,garden] of Object.entries(pairs)){
      const state=resolve('harvestcraft:'+item,available,{overworldGenerator:generator});
      assert.equal(state.poi,'harvestcraft:'+item);
      assert.ok(state.biomeKeys.length>0);
      assert.deepEqual(state.biomeKeys,resolve('harvestcraft:'+garden+'garden',available,{overworldGenerator:generator}).biomeKeys);
    }
  }
  assert.equal(resolve('harvestcraft:riceItem').biomeKeys.length,13);
});

test('all real crop, seed and block IDs canonicalize consistently; unusual tea/coffee names and roots do not collide',()=>{
  for(const crop of harvestcraftCrops){
    const state=resolve(crop.id);
    const expected=new Set(crop.gardens.flatMap(id=>resolve(id).biomeKeys));
    assert.deepEqual(new Set(state.biomeKeys),expected);
    for(const id of crop.aliases.filter(a=>a.startsWith('harvestcraft:')))assert.deepEqual(resolve(id.toUpperCase()),state);
  }
  for(const name of ['番茄','Tomato','harvestcraft:tomatoseedItem','harvestcraft:pamtomatoCrop'])assert.equal(resolve(name).poi,'harvestcraft:tomatoItem');
  assert.equal(resolve('harvestcraft:coffeeseedItem').poi,'harvestcraft:coffeebeanItem');
  assert.equal(resolve('harvestcraft:teaseedItem').poi,'harvestcraft:tealeafItem');
  assert.equal(resolve('harvestcraft:pamspiceleafCrop').poi,'harvestcraft:spiceleafItem');
  assert.equal(resolve('食用根').poi,'harvestcraft:ediblerootItem');
});

test('crop search, mixed filters, links and highlighting preserve the crop and union of matched biomes',()=>{
  const index=createBiomeSearch(biomes,'overworld','rwg2-smooth');
  assert.deepEqual(index.search('harvestcraft:riceseedItem').keys,new Set(resolve('harvestcraft:riceItem').biomeKeys));
  const state=resolve('harvestcraft:riceItem,harvestcraft:tomatoseedItem,harvestcraft:watergarden');
  assert.equal(state.poi,'harvestcraft:riceItem,harvestcraft:tomatoItem,harvestcraft:watergarden');
  assert.deepEqual(new Set(state.biomeKeys),new Set([...resolve('harvestcraft:watergarden').biomeKeys,...resolve('harvestcraft:stalkgarden').biomeKeys]));
  assert.deepEqual(resolveEmbedOptions(state,catalog),state);
  assert.deepEqual(readMapLink(mapLink('https://map.example/',state),catalog),state);
  const view={};applyLinkedView(view,state,[]);
  assert.ok(view.biomeSelection.isSelected(state.biomeKeys[0]));
  assert.ok(!view.biomeSelection.isSelected('harvestcraft:riceItem'));
  assert.ok(embedLegendEntries(state,catalog).every(entry=>entry.kind==='biome'));
  assert.ok(embedLegendEntries({dim:0,layer:'biome',poi:''},catalog).every(entry=>entry.kind==='biome'));
});

test('unsupported crops, food and dimensions fail without inventing natural-generation rules',()=>{
  for(const id of ['harvestcraft:sunflowerseedsItem','harvestcraft:appleItem','harvestcraft:clamrawItem','harvestcraft:tomatosoupItem','harvestcraft:unknownItem'])assert.throws(()=>resolve(id),/没有 POI/);
  assert.throws(()=>resolve('harvestcraft:riceItem',catalog,{dim:28}),/没有 POI/);
  const twilight=createBiomeSearch([{key:'test:river',en:'Test River',tags:['RIVER','WET']}],'twilight','rwg-alpha');
  assert.deepEqual([...twilight.search('harvestcraft:riceItem').keys],['test:river']);
  const nether=createBiomeSearch([{key:'test:river',en:'Test River',tags:['RIVER','WET']}],'nether','rwg-alpha');
  assert.equal(nether.search('harvestcraft:riceItem').keys.size,0);
});

test('the simplified legend contains only biome symbols and names, with garden context retained by the selector',()=>{
  const root=new Element(),list=new Element();
  root.open=true;root.querySelector=selector=>{assert.equal(selector,'.map-legend');return list;};
  const previous=globalThis.document;
  globalThis.document={createElement:tag=>Object.assign(new Element(tag),{style:{}})};
  try{
    createEmbedLegend(root,()=>null).update(resolve('harvestcraft:riceItem'),catalog);
    assert.equal(root.open,false,'one crop expands to thirteen biome legend entries');
    assert.equal(list.children.length,0,'collapsed legends defer icon rendering');
    root.open=true;root.emit('toggle');
    assert.equal(list.children.length,13);
    assert.ok(list.children.every(row=>row.children.length===2&&row.children[0].className==='map-legend-symbol'));
    assert.equal(catalog[0].options.biome.find(p=>p.id==='harvestcraft:riceItem').via,'水生菜园');
  }finally{globalThis.document=previous;}
});

test('Wiki input accepts seed IDs within a crop article scope and retry keeps the canonical crop ID',async()=>{
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true});
  const item=h.add({layer:'biome',poi:'harvestcraft:riceItem,harvestcraft:tomatoItem',filter:'true'});
  h.near(item);h.message(item,{type:'ready'});
  h.message(item,{type:'catalog',...embedControlCatalog(item.current,catalog,[...item.fixed],item.filter,item.initial)});
  await h.controls(item);
  const ui=item.ui,messages=item.frame.contentWindow.messages;
  assert.match(ui.biomeCandidates.children.find(n=>n.value==='harvestcraft:riceItem').textContent,/水生菜园/);
  ui.biomeQuery.value='harvestcraft:riceseedItem';ui.biomeQuery.emit('keydown',{key:'Enter'});
  assert.equal(messages.at(-1).options.poi,'harvestcraft:riceItem');
  h.message(item,{type:'state',state:{...item.current,...resolve('harvestcraft:riceItem')}});
  const count=messages.length;
  ui.biomeQuery.value='harvestcraft:cottonItem';ui.biomeApply.emit('click');
  assert.equal(messages.length,count);assert.match(item.status.textContent,/文章范围/);
  h.mw.chunkbaseNH.retry(item);h.message(item,{type:'ready'});
  assert.equal(item.frame.contentWindow.messages.at(-1).options.poi,'harvestcraft:riceItem');
});
