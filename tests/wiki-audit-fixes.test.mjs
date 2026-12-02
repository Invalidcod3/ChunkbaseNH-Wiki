import {overworldGenerator,overworldMetadata} from '../dist/engine/overworld.js';
import {MarkerRegionCache} from '../dist/engine/marker-cache.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {wikiHarness} from './wiki-harness.mjs';
import {createEmbedCatalog,embedControlCatalog,resolveEmbedOptions,embedGenerator} from '../dist/embed-options.js';
import {BiomeSelection} from '../dist/biome-selection.js';
import {MapView} from '../dist/map.js';
import {withWikiDeadline} from '../dist/wiki-deadline.js';

const catalog=createEmbedCatalog([
  {id:0,key:'overworld',map:true,resources:true,resourceModes:['ORES','FLUID'],resourceOptions:{ORES:[{id:'iron',name:'Iron'}],FLUID:[{id:'oil',name:'Oil'}]}},
  {id:-1,key:'nether',map:true,resources:true,resourceModes:['ORES'],resourceOptions:{ORES:[{id:'iron',name:'Iron'}]}}
],{});

test('fixed layers and POIs constrain every offered combination, including after retry',()=>{
  for(const [input,fixed] of [[{layer:'fluid'},['layer']],[{poi:'村庄'},['poi']],[{layer:'ore',poi:'iron'},['layer','poi']]]){
    const result=embedControlCatalog(input,catalog,fixed);
    for(const d of result.catalog)for(const layer of d.layers)assert.doesNotThrow(()=>resolveEmbedOptions({...input,dim:d.id,layer},catalog));
  }
  assert.deepEqual(embedControlCatalog({layer:'fluid'},catalog,['layer']).catalog.map(d=>d.id),[0]);
  assert.deepEqual(embedControlCatalog({poi:'村庄'},catalog,['poi']).catalog.map(d=>d.id),[0]);
  const scope={dim:0,layer:'ore',poi:'iron'};
  assert.deepEqual(embedControlCatalog({...scope,dim:-1},catalog,['layer','poi'],true,scope).catalog.map(d=>d.id),[0,-1]);
});

test('camera messages preserve seed drafts while applied rerolls still synchronize',async()=>{
  const h=await wikiHarness(),item=h.add();h.near(item);h.message(item,{type:'ready'});
  h.message(item,{type:'catalog',...embedControlCatalog(item.current,catalog)});await h.controls(item);
  item.seed.setValue('123456');h.document.activeElement=item.seed.$input[0];
  h.message(item,{type:'state',state:{...item.current,x:10}});
  assert.equal(item.seed.getValue(),'123456');
  h.document.activeElement=null;
  h.message(item,{type:'state',state:{...item.current,x:20}});
  assert.equal(item.seed.getValue(),'123456','blur does not make an unacknowledged draft disposable');
  item.seed.emit('enter');assert.equal(item.frame.contentWindow.messages.at(-1).options.seed,'123456');
  h.message(item,{type:'state',state:{...item.current,seed:'123456'}});
  h.message(item,{type:'state',state:{...item.current,seed:'456789'}});
  assert.equal(item.seed.getValue(),'456789','a clean field follows an applied seed');
});

test('POI and layer changes retain biome tiles and requests; world changes invalidate them',async()=>{
  const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  let released=0,resets=0,cancelled=0;
  const tile={data:new Uint16Array(16)};
  const view={seed:'0',dimension:'overworld',generation:0,tiles:new Map([['tile',tile]]),pending:new Map(),failedTiles:new Map(),
    cancelTiles(){cancelled++;},releaseTile(){released++;},changed(){},recolorTiles:MapView.prototype.recolorTiles,setFrozen:MapView.prototype.setFrozen,setWorld:MapView.prototype.setWorld};
  const ctx={overworldGenerator,embedGenerator,BiomeSelection,overworldMetadata,modeCatalog:()=>catalog,embedControlCatalog,controlScope:{fixed:[],filter:false,filterOptions:{}},config:{},dimensions:[{key:'overworld'}],baseOverworld:{key:'overworld'},installedPacks:[],send(){},markerCache:new MarkerRegionCache(),resolveEmbedOptions,catalog,view,state:{seed:'0',dimension:'overworld',overworldGenerator:'rwg2-smooth-291'},pool:{reset(){resets++;}},invalidate(){},showDetail(){},reportState(){},visible:true};
  vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('function apply(input)'),source.indexOf('function releaseEngine()')),ctx);
  ctx.apply({seed:'0',dim:0,layer:'structure',poi:'VILLAGE'});
  ctx.apply({seed:'0',dim:0,layer:'fluid',poi:'oil'});
  assert.equal(view.tiles.get('tile'),tile);assert.equal(resets,0);assert.equal(cancelled,0);
  ctx.apply({seed:'1',dim:0,layer:'fluid',poi:'oil'});
  assert.equal(resets,1);assert.equal(view.tiles.size,0);assert.equal(released,1);
  view.tiles.set('alpha-switch',tile);
  ctx.apply({seed:'1',dim:0,layer:'fluid',poi:'oil',overworldGenerator:'rwg-alpha'});
  assert.equal(resets,2);assert.equal(view.tiles.size,0);assert.equal(ctx.config.overworldGenerator,'rwg-alpha');
  assert.equal(ctx.state.poi,'oil');assert.equal(ctx.state.seed,'1');
  assert.throws(()=>ctx.apply({seed:'1',dim:0,overworldGenerator:'invalid'}),/主世界/);
  assert.equal(resets,2);assert.equal(ctx.config.overworldGenerator,'rwg-alpha');
});

test('deadlines stop a stalled engine before releasing its page permit',async()=>{
  const h=await wikiHarness(2),a=h.add(),b=h.add();
  for(const item of [a,b]){h.near(item);h.message(item,{type:'ready'});}
  h.message(a,{type:'work',id:1});h.message(b,{type:'work',id:1});
  const order=[];let expire;
  const task=withWikiDeadline(()=>new Promise(()=>{}),()=>order.push('terminated'),{setTimer:fn=>{expire=fn;return 1;},clearTimer(){}});
  const ended=task.finally(()=>{order.push('released');h.message(a,{type:'releaseWork',id:1});});
  expire();await assert.rejects(ended,/长时间/);
  assert.deepEqual(order,['terminated','released']);
  assert.equal(b.frame.contentWindow.messages.at(-1).type,'grant');
});

test('completed and cancelled operations clear deadlines and cannot kill a later engine',async()=>{
  let expire,killed=0,cleared=0;
  const timing={setTimer:fn=>{expire=fn;return 1;},clearTimer(){cleared++;}};
  assert.equal(await withWikiDeadline(()=>42,()=>killed++,timing),42);expire();
  await assert.rejects(withWikiDeadline(()=>Promise.reject(Error('CANCELLED')),()=>killed++,timing),/CANCELLED/);expire();
  assert.equal(killed,0);assert.equal(cleared,2);
});

test('embed timeout actually closes its pool, suspends rendering and clears permits in order',async()=>{
  const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  const order=[];let expire;
  const ctx={pool:{request:()=>new Promise(()=>{}),close(){order.push('terminated');}},visible:true,config:{},
    budget:{acquire:async()=>()=>order.push('permit returned'),clear(){order.push('budget cleared');}},
    view:{setSuspended(value){assert.equal(value,true);order.push('suspended');}},invalidate(){},status(message,error){assert.equal(error,true);},
    withWikiDeadline:(operation,onTimeout)=>withWikiDeadline(operation,onTimeout,{setTimer:fn=>{expire=fn;return 1;},clearTimer(){}})};
  vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('const request=async'),source.indexOf('async function refresh'))+'\nglobalThis.testRequest=request;',ctx);
  const task=ctx.testRequest('sampleBiomes',{});
  await new Promise(resolve=>setImmediate(resolve));
  expire();await assert.rejects(task,/长时间/);
  assert.equal(ctx.pool,null);
  assert.deepEqual(order,['terminated','suspended','budget cleared','permit returned']);
});
