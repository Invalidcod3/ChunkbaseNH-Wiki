import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {biomeRegistry} from '../dist/engine/catalog.js';
import {overworldMetadata} from '../dist/engine/overworld.js';
import {BiomeSelection,biomeRgb} from '../dist/biome-selection.js';
import {createEmbedCatalog,resolveEmbedOptions,embedControlCatalog,embedGenerator} from '../dist/embed-options.js';
import {embedLegendEntries} from '../dist/embed-legend.js';

const forest=biomeRegistry.register({key:'test:forest',zh:'森林',en:'Forest',color:'#4a8a32'});
const bamboo=biomeRegistry.register({key:'test:bamboo',zh:'竹林',en:'Bamboo Forest',color:'#88a833'});
const catalog=createEmbedCatalog([{key:'overworld',id:0,zh:'主世界',map:true,biomeKeys:[forest.key,bamboo.key]},
  {key:'moon',id:28,zh:'月球',map:true,uniformBiome:'galacticraftcore:moon'},
  {key:'nether',id:-1,zh:'下界',map:false,structures:true}],{});
const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');

test('biome POIs resolve stable IDs and complete names within the active dimension and preserve filter scope',()=>{
  const input={dim:0,layer:'biome',poi:'森林, Bamboo Forest,test:forest'};
  const state=resolveEmbedOptions(input,catalog);
  assert.equal(state.mode,'BIOME');assert.equal(state.poi,'test:forest,test:bamboo');
  const scoped=embedControlCatalog({...input,poi:'test:bamboo'},catalog,['layer','poi'],true,input);
  assert.equal(scoped.poiScope,'test:forest,test:bamboo');assert.deepEqual(scoped.catalog.map(d=>d.id),[0]);
  assert.deepEqual(scoped.catalog[0].options.biome.map(b=>b.id),['test:forest','test:bamboo']);
  assert.deepEqual(embedLegendEntries(state,catalog).map(b=>b.color),[forest.color,bamboo.color]);
  assert.equal(resolveEmbedOptions({dim:28,layer:'biome',poi:'月球'},catalog).poi,'galacticraftcore:moon');
  for(const input of [{dim:28,layer:'biome',poi:'森林'},{dim:-1,layer:'biome'},{layer:'biome',poi:'Forest,missing'}])assert.throws(()=>resolveEmbedOptions(input,catalog));
});

test('worldgen aliases select the correct generator and reject unknown values',()=>{
  assert.equal(embedGenerator({worldgen:'rwg2',overworldGenerator:'rwg-alpha'}),'rwg2-smooth');
  assert.equal(embedGenerator({worldgen:'rwg'}),'rwg-alpha');
  assert.equal(embedGenerator({worldgen:'rwg2-291'}),'rwg2-smooth-291');
  assert.equal(embedGenerator({}),'rwg2-smooth-291');
  assert.equal(embedGenerator({worldgen:'',overworldGenerator:'rwg-alpha'}),'rwg-alpha');
  assert.throws(()=>embedGenerator({worldgen:'default'}),/worldgen/);
});

test('biome highlighting updates the palette without scanning markers and clears on a layer change',async()=>{
  let resets=0,recolors=0,scans=0;
  const view={markers:[],resources:[],recolorTiles(){recolors++;},changed(){},setWorld(){}};
  const ctx={embedGenerator,overworldMetadata,BiomeSelection,resolveEmbedOptions,embedControlCatalog,catalog,modeCatalog:()=>catalog,
    controlScope:{fixed:['worldgen'],filter:false,filterOptions:{worldgen:'rwg2'}},config:{},dimensions:[{key:'overworld'}],baseOverworld:{key:'overworld'},installedPacks:[],
    state:{seed:'0',dimension:'overworld',overworldGenerator:'rwg2-smooth'},view,pool:{reset(){resets++;}},markerCache:{clear(){}},
    invalidate(){},showDetail(){},reportState(){},send(){},status(){},visible:true,disposed:false,
    collectResourceView(){scans++;},collectStructureView(){scans++;}};
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf('function apply(input)'),source.indexOf('function releaseEngine()')),ctx);
  ctx.apply({seed:'0',dim:0,layer:'biome',poi:'森林',overworldGenerator:'rwg-alpha'});
  assert.equal(ctx.state.overworldGenerator,'rwg2-smooth','a fixed template cannot be overridden');
  assert.equal(view.grid,true);assert.equal(view.showStructures,false);assert.equal(view.biomeSelection.isSelected(forest.key),true);
  assert.equal(biomeRgb(forest,view.biomeSelection),parseInt(forest.color.slice(1),16));
  assert.notEqual(biomeRgb(bamboo,view.biomeSelection),parseInt(bamboo.color.slice(1),16));
  vm.runInContext(source.slice(source.indexOf('async function refresh('),source.indexOf('function reportState(')),ctx);
  await ctx.refresh({minX:0,minZ:0,maxX:512,maxZ:512});assert.equal(scans,0);
  ctx.apply({seed:'0',dim:0,layer:'biome',poi:'',grid:false});assert.equal(view.biomeSelection.enabled,false);assert.equal(view.grid,false);
  ctx.apply({seed:'0',dim:0,layer:'structure',poi:'VILLAGE'});assert.equal(view.showStructures,true);assert.equal(view.biomeSelection.enabled,false);
  assert.equal(resets,0);assert.equal(recolors,3,'palette updates retain existing terrain tiles');
});
