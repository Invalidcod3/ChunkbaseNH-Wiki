import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {biomeRegistry,kinds,markerTypeKey} from '../dist/engine/catalog.js';
import {createEmbedCatalog,resolveEmbedOptions,embedControlCatalog} from '../dist/embed-options.js';
import {embedLegendEntries} from '../dist/embed-legend.js';
import {applyLinkedView,mapLink,readMapLink} from '../dist/map-link.js';
import {wikiHarness} from './wiki-harness.mjs';

const registry=JSON.parse(await readFile(new URL('../dist/packs/registry.json',import.meta.url)));
const biomes=registry.packs[0].biomes;
for(const b of biomes)biomeRegistry.register(b);
const dimension={key:'overworld',id:0,zh:'主世界',map:true,biomeKeys:biomes.map(b=>b.key)};
const catalog=createEmbedCatalog([dimension,{key:'moon',id:28,zh:'月球',map:true,uniformBiome:'galacticraftcore:moon'}],{});

test('deployed water-garden result has 13 biomes and IDs survive a link and a retry',()=>{
  const input={dim:0,layer:'biome',poi:'harvestcraft:watergarden'};
  const state=resolveEmbedOptions(input,catalog);
  assert.equal(state.biomeKeys.length,13);
  assert.ok(state.biomeKeys.includes('rwg2:hot_river_303'));
  assert.ok(!state.biomeKeys.includes('rwg2:cold_river_301'));
  for(const poi of ['水生菜园','Water Garden','HARVESTCRAFT:WATERGARDEN'])assert.deepEqual(resolveEmbedOptions({...input,poi},catalog),state);
  assert.deepEqual(readMapLink(mapLink('https://example.com/',state),catalog),state);
  assert.deepEqual(resolveEmbedOptions(state,catalog),state);
  const view={};applyLinkedView(view,state,[]);
  assert.equal(view.biomeSelection.isSelected(state.biomeKeys[0]),true);
  assert.equal(view.biomeSelection.isSelected('harvestcraft:watergarden'),false);
  assert.deepEqual(embedLegendEntries(state,catalog).map(b=>b.id),state.biomeKeys);
});

test('plant and biome unions deduplicate without expanding the 32 input-token limit',()=>{
  const state=resolveEmbedOptions({layer:'biome',poi:'ic2:rubber,harvestcraft:watergarden,ic2:rubber,rwg2:hot_river_303'},catalog);
  assert.equal(state.poi,'ic2:rubber,harvestcraft:watergarden,rwg2:hot_river_303');
  assert.ok(state.biomeKeys.length>32);
  assert.equal(new Set(state.biomeKeys).size,state.biomeKeys.length);
  assert.deepEqual(resolveEmbedOptions(state,catalog).biomeKeys,state.biomeKeys);
  for(const input of [{dim:28,poi:'ic2:rubber'},{poi:'missing:crop'},{poi:'ic2:rubber,'}])assert.throws(()=>resolveEmbedOptions({layer:'biome',...input},catalog));
  const alpha=createEmbedCatalog([dimension],{overworldGenerator:'rwg-alpha'});
  const flowers=biomes.find(b=>b.en==='Flower Field').key;
  assert.ok(resolveEmbedOptions({layer:'biome',poi:'minecraft:flower:4'},catalog).biomeKeys.includes(flowers));
  assert.ok(!resolveEmbedOptions({layer:'biome',poi:'minecraft:flower:4',overworldGenerator:'rwg-alpha'},alpha).biomeKeys.includes(flowers));
});

test('typed IDs and names honor article scope, keep drafts on camera reports and restore selections',async()=>{
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true});
  const item=h.add({layer:'biome',poi:'harvestcraft:watergarden,ic2:rubber',filter:'true'});
  h.near(item);h.message(item,{type:'ready'});
  h.message(item,{type:'catalog',...embedControlCatalog(item.current,catalog,[...item.fixed],item.filter,item.initial)});
  await h.controls(item);
  const ui=item.ui,messages=item.frame.contentWindow.messages;
  assert.equal(ui.biomeField.hidden,false);
  ui.biomeQuery.value='水生菜园';
  h.message(item,{type:'state',state:{...item.current,x:128}});
  assert.equal(ui.biomeQuery.value,'水生菜园');
  ui.biomeQuery.emit('keydown',{key:'Enter'});
  assert.equal(messages.at(-1).options.poi,'harvestcraft:watergarden');
  h.message(item,{type:'state',state:{...item.current,poi:'harvestcraft:watergarden'}});
  assert.equal(ui.biomeQuery.value,'harvestcraft:watergarden');
  const count=messages.length;
  ui.biomeQuery.value='minecraft:flower:4';ui.biomeApply.emit('click');
  assert.equal(messages.length,count);assert.match(item.status.textContent,/文章范围/);
  ui.biomeQuery.value='';ui.biomeApply.emit('click');
  assert.equal(messages.at(-1).options.poi,'harvestcraft:watergarden,ic2:rubber');
  h.message(item,{type:'state',state:{...item.current,poi:'harvestcraft:watergarden,ic2:rubber'}});
  assert.equal(ui.poi.value,'harvestcraft:watergarden,ic2:rubber');
});

test('clicking blank terrain reveals floored coordinates and biome; copying, closing and resource selection work',async()=>{
  const {fluidChunkAt}=await import('../dist/resource-view.js');
  const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  const elements=new Map(),copies=[],sent=[];
  const biome=biomeRegistry.get('rwg2:hot_river_303');
  const ctx={fluidChunkAt,kinds,markerTypeKey,biomeRegistry,markerAssets:{},resourceName:()=> '石油',depositIcon:()=>null,
    $:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},
    state:{dimension:'overworld'},view:{showBiomes:true,biomeAt:()=>biome.index},navigator:{clipboard:{writeText:async text=>copies.push(text)}},
    send:(type,data)=>sent.push({type,...data})};
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf('let selectedPoint='),source.indexOf("window.addEventListener('message'")),ctx);
  ctx.showDetail(null,{x:-1.2,z:5.9});
  assert.equal(elements.get('detail').hidden,false);
  assert.match(elements.get('detail-text').textContent,/地图坐标 \[-2, 5\]/);
  assert.match(elements.get('detail-text').textContent,/rwg2:hot_river_303/);
  assert.equal(elements.get('detail-icon').hidden,true);
  await elements.get('detail-copy').onclick();assert.equal(copies.at(-1),'-2 ~ 5');
  ctx.state.dimension='nether';ctx.showDetail(null,{x:-1.2,z:5.9});
  assert.match(elements.get('detail-text').textContent,/对应主世界 \[-16, 40\]/);
  ctx.showDetail({kind:'VILLAGE',x:10,z:20});assert.match(elements.get('detail-text').textContent,/村庄.*\[10, 20\]/);
  await elements.get('detail-copy').onclick();assert.equal(copies.at(-1),'10 ~ 20');
  ctx.showDetail({id:'oil',x:-128,z:0,amounts:Array.from({length:64},(_,i)=>i)},{x:-17,z:31});
  assert.match(elements.get('detail-text').textContent,/初始产量：49 L\/Op/);
  await elements.get('detail-copy').onclick();assert.equal(copies.at(-1),'-24 ~ 24');
  elements.get('detail-close').onclick();assert.equal(elements.get('detail').hidden,true);
});
