import {MarkerRegionCache} from '../dist/engine/marker-cache.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {excludedEmbedKinds,matchesEmbedMarker} from '../dist/embed-options.js';
import {kinds,markerTypeKey} from '../dist/engine/catalog.js';
import {DUNGEON_KIND} from '../dist/engine/dungeon-query.js';
import {resourceMatches} from '../dist/engine/resources.js';
const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');

for(const mode of ['ORES','FLUID','STRUCTURE'])test(`multi-POI ${mode} scans and rendering use the union, including separate dungeon scans`,async()=>{
  const queries=[];
  const state={seed:'1',dimension:'overworld',mode,poi:mode==='STRUCTURE'?`VILLAGE,${DUNGEON_KIND}`:'one,two'};
  const context={markerCache:new MarkerRegionCache(),state,view:{markers:[],resources:[]},visible:true,disposed:false,completedViewport:null,AbortController,Set,
    excludedEmbedKinds,matchesEmbedMarker,markerTypeKey,kinds,DUNGEON_KIND,
    invalidate(){},status(){},send(){},request(){},
    collectResourceView:async(request,query,options)=>({items:options.select([{id:'one',amounts:[0]},{id:'two',amounts:[1]},{id:'other',amounts:[2]}])}),
    collectStructureView:async(request,query,options)=>{queries.push(query);return {items:options.select([{kind:'VILLAGE'},{kind:'AE2_METEORITE'}])};},
    collectDungeonView:async()=>({items:[{kind:DUNGEON_KIND}]}),
  };
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('async function refresh('),source.indexOf('function reportState(')),context);
  await context.refresh({minX:0,minZ:0,maxX:100,maxZ:100});
  if(mode==='STRUCTURE'){
    assert.deepEqual(Array.from(context.view.markers,m=>m.kind),['VILLAGE',DUNGEON_KIND]);
    assert.ok(!queries[0].excludedKinds.includes('VILLAGE'));assert.ok(queries[0].excludedKinds.includes('AE2_METEORITE'));
  }else{
    assert.deepEqual(Array.from(context.view.resources,r=>r.id),['one','two']);
    for(const r of context.view.resources)assert.ok(resourceMatches(r,{id:state.poi}));
    assert.equal(resourceMatches({id:'other',amounts:[2]},{id:state.poi}),false);
  }
});

test('subtype requests retain the provider family while excluding other subtypes',()=>{
  const excluded=excludedEmbedKinds('VILLAGE,ROGUELIKE_DUNGEON_FOREST',['VILLAGE','ROGUELIKE_DUNGEON','ROGUELIKE_DUNGEON_FOREST','ROGUELIKE_DUNGEON_ICE','AE2_METEORITE']);
  assert.deepEqual(excluded,['ROGUELIKE_DUNGEON_ICE','AE2_METEORITE']);
});

test('biome readout follows hovered screen position, returns to centre and clears unavailable data',()=>{
  const elements={'biome-name':{},'map-canvas':{}};
  const view={x:10,z:20,showBiomes:true,world:(x,y)=>({x:x+100,z:y+200}),biomeAt:(x,z)=>x===10&&z===20?0:1};
  const context={$:id=>elements[id],view,biomeRegistry:{at:id=>[{zh:'平原'},{zh:'森林'}][id]}};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('let hoverPosition=null'),source.indexOf('let selectedPoint=null')),context);
  context.updateBiomeLabel();assert.equal(elements['biome-name'].textContent,'生物群系：平原');
  vm.runInContext('hoverPosition={x:1,y:2};updateBiomeLabel();',context);assert.equal(elements['biome-name'].textContent,'生物群系：森林');
  context.updateBiomeLabel(0);assert.equal(elements['biome-name'].textContent,'生物群系：平原','biome index zero is valid');
  elements['map-canvas'].onpointerleave();assert.equal(elements['biome-name'].textContent,'生物群系：平原');
  view.showBiomes=false;context.updateBiomeLabel();assert.equal(elements['biome-name'].textContent,'生物群系：无底图数据');
  view.showBiomes=true;view.biomeAt=()=>undefined;context.updateBiomeLabel();assert.equal(elements['biome-name'].textContent,'生物群系：加载中…');
});
