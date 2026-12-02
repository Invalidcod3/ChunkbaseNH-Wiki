import test from 'node:test';
import assert from 'node:assert/strict';
import {MarkerRegionCache} from '../dist/engine/marker-cache.js';
import {collectStructureView} from '../dist/engine/structure-query.js';
import {collectResourceView} from '../dist/engine/resource-query.js';
import {collectDungeonView} from '../dist/engine/dungeon-query.js';
import {predictStructures} from '../dist/engine/native.js';
const encode=a=>a.map(m=>JSON.stringify(m)).sort();
test('parallel Wiki scan batches share one regional prediction and retain their own clipping and order',async()=>{
  const cache=new MarkerRegionCache();
  const query={bounds:{minX:0,minZ:0,maxX:1024,maxZ:256}};
  let calls=0;
  const markers=[900,600,300,0].map(x=>({kind:'VILLAGE',x,z:0}));
  const predict=async()=>{calls++;await new Promise(setImmediate);return markers;};
  const scan=()=>collectStructureView((a,q,options)=>cache.request(predict,a,q,options),query,{batchSize:256,concurrency:4});
  assert.deepEqual((await scan()).items,markers.slice().reverse());
  assert.equal(calls,1);
  await scan();assert.equal(calls,1);
});
test('a late result cannot repopulate a cleared Wiki cache or cancel an independent viewport',async()=>{
  const cache=new MarkerRegionCache(),query={bounds:{minX:0,minZ:0,maxX:256,maxZ:256}};
  let finish;
  const old=cache.request(()=>new Promise(resolve=>{finish=resolve;}),'predictStructures',query);
  cache.clear();
  const fresh=[{kind:'VILLAGE',x:8,z:8}];
  assert.deepEqual(await cache.request(async()=>fresh,'predictStructures',query),fresh);
  finish([]);await old;
  assert.deepEqual(await cache.request(()=>assert.fail('should be cached'),'predictStructures',query),fresh);
});
test('panning reuses complete regions and matches uncached predictions including negative edges',async()=>{
  const cache=new MarkerRegionCache();let calls=0;
  const direct=async(_,q)=>{calls++;return predictStructures(q);};
  const cached=(a,q)=>cache.request(direct,a,q);
  const q={seed:'9007199254740993',dimension:'moon',bounds:{minX:-900,minZ:-900,maxX:900,maxZ:900}};
  await collectStructureView(cached,q);const first=calls;
  const moved={...q,bounds:{minX:-800,minZ:-800,maxX:1000,maxZ:1000}};
  const result=await collectStructureView(cached,moved);assert.equal(calls,first);
  assert.deepEqual(encode(result.items),encode((await collectStructureView(direct,moved)).items));
  calls=0;
  await collectStructureView(cached,{...q,bounds:{minX:-700,minZ:-800,maxX:1100,maxZ:1000}});
  assert.equal(calls,2,'only the newly exposed column should be computed');
});
test('resources retain fluid fields intersecting clipped boundaries; dungeons remain clipped',async()=>{
  const cache=new MarkerRegionCache();let calls=0;
  const direct=async()=>{calls++;return [{kind:'FLUID',x:0,z:0,amounts:[1]},{kind:'VANILLA_SPAWNER_DUNGEON',x:200,z:200}];};
  const cached=(a,q)=>cache.request(direct,a,q);
  const q={bounds:{minX:100,minZ:100,maxX:110,maxZ:110}};
  const resource=await collectResourceView(cached,q);assert.equal(resource.items.length,1);
  const dungeon=await collectDungeonView(cached,q);assert.equal(dungeon.items.length,0);
  assert.equal(calls,2,'resource and dungeon cells do not share cached predictions');
});
test('aborted/failed requests do not poison cache and context changes cannot reuse old points',async()=>{
  const cache=new MarkerRegionCache();let calls=0;
  const q={seed:'0',bounds:{minX:0,minZ:0,maxX:100,maxZ:100}};
  const abort=new AbortController();
  await assert.rejects(cache.request(async()=>{abort.abort();return [];},'predictStructures',q,{signal:abort.signal}),/CANCELLED/);
  assert.equal(cache.entries.size,0);
  await assert.rejects(cache.request(async()=>{throw Error('failed');},'predictStructures',q),/failed/);
  const direct=async()=>{calls++;return [];};
  await cache.request(direct,'predictStructures',q,{},'world1');
  await cache.request(direct,'predictStructures',q,{},'world2');
  await cache.request(direct,'predictStructures',{...q,seed:'1'},{},'world2');
  assert.equal(calls,3);
});
test('LRU cache bounds regions and item memory',async()=>{
  const cache=new MarkerRegionCache({maxRegions:2,maxItems:2});
  for(let x=0;x<4096;x+=1024)await cache.request(async(_,q)=>[{kind:'x',x:q.bounds.minX,z:0}],'predictStructures',{bounds:{minX:x,minZ:0,maxX:x+100,maxZ:100}});
  assert.equal(cache.entries.size,2);assert.equal(cache.items,2);cache.clear();assert.equal(cache.items,0);
});
