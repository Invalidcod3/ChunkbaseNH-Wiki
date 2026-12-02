import test from 'node:test';
import assert from 'node:assert/strict';
import {mapLink,readMapLink,applyLinkedView} from '../dist/map-link.js';
import {createEmbedCatalog} from '../dist/embed-options.js';
const catalog=createEmbedCatalog([{key:'overworld',id:0,zh:'主世界',map:true,resourceModes:['FLUID'],resourceOptions:{FLUID:[{id:'oil',name:'Oil'}]}}],{});
test('shared links round-trip long seeds, aliases, coordinates and zoom through destination validation',()=>{
  const state={seed:'-9223372036854775808',dim:0,layer:'structure',poi:'AE2陨石',x:-123,z:456,zoom:4};
  const url=mapLink('https://example.test/v/abc/index.html?old=1#old',state),restored=readMapLink(url,catalog);
  assert.equal(restored.seed,state.seed);assert.equal(restored.poi,'AE2_METEORITE');assert.equal(restored.x,-123);assert.equal(restored.zoom,4);
  assert.equal(new URL(url).hash,'');assert.equal(new URL(url).searchParams.has('old'),false);
});
test('invalid explicit links fail validation instead of silently restoring a different saved world',()=>{
  assert.equal(readMapLink('https://example.test/index.html',catalog),null);
  for(const query of ['map=2','map=1&seed=9223372036854775808','map=1&dim=999','map=1&poi=nope','map=1&x=30000000'])assert.throws(()=>readMapLink('https://example.test/?'+query,catalog));
});

test('shared links retain the selected generator and reject unknown modes',()=>{
  for(const overworldGenerator of ['rwg-alpha','rwg2-smooth']){
    const state={seed:'9007199254740993',dim:0,x:-123,z:456,zoom:4,overworldGenerator};
    const restored=readMapLink(mapLink('https://example.test/',state),catalog);
    for(const key of Object.keys(state))assert.equal(restored[key],state[key]);
  }
  assert.throws(()=>readMapLink('https://example.test/?map=1&overworldGenerator=unknown',catalog),/主世界/);
});
test('linked resource views clear saved restrictions and preserve zero-quantity fields',()=>{
  const state=readMapLink(mapLink('https://example.test/',{seed:'1',layer:'fluid',poi:'oil',x:20,z:40,zoom:2}),catalog);
  const view={resourceFilter:{minimum:500,text:'old'},filtered:new Set(['old'])};applyLinkedView(view,state,[]);
  assert.equal(view.resourceFilter.minimum,0);assert.equal(view.resourceFilter.id,'oil');assert.equal(view.resourceFilter.text,'');assert.equal(view.scale,.5);
});
test('linked structure family retains all subtypes',()=>{
  const view={};applyLinkedView(view,{mode:'STRUCTURE',poi:'ROGUELIKE_DUNGEON'},['VILLAGE','ROGUELIKE_DUNGEON','ROGUELIKE_DUNGEON_ICE']);
  assert.deepEqual([...view.filtered],['VILLAGE']);
});
