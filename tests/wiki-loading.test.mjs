import test from 'node:test';
import assert from 'node:assert/strict';
import {loadProviders,resolveProvider,retryProviders} from '../dist/engine/packs.js';
import {BiomeRegistry} from '../dist/engine/biome-registry.js';
import {lazyMarkerImages} from '../dist/lazy-marker-images.js';
import {createLazyProspectingProvider} from '../dist/engine/lazy-prospecting.js';
const descriptor=(id,key)=>({id,url:`https://example.test/packs/${id}.js`,dimensions:[{key,capabilities:['biomes']}]});

test('lazy packs import only requested dimensions, coalesce concurrent loads and retain engines',async()=>{
  const calls=[],provider={apiVersion:1,sampleBiomes(){}};
  const installed=await loadProviders({lazy:true,registry:new BiomeRegistry(),descriptors:[descriptor('a','overworld'),descriptor('b','twilight')],importer:async url=>{calls.push(url);return {provider};}});
  assert.equal(calls.length,0);
  await Promise.all([resolveProvider(installed,'overworld','sampleBiomes',{overworldGenerator:'rwg-alpha'}),resolveProvider(installed,'overworld','sampleBiomes',{overworldGenerator:'rwg-alpha'})]);
  assert.equal(calls.length,1);
  await resolveProvider(installed,'overworld','sampleBiomes',{overworldGenerator:'rwg-alpha'});assert.equal(calls.length,1);
  await resolveProvider(installed,'twilight','sampleBiomes');assert.equal(calls.length,2);
  assert.equal(await resolveProvider(installed,'end','sampleBiomes'),undefined);
  assert.equal(calls.length,2);
});
test('a failed lazy module can retry without loading unrelated modules',async()=>{
  let failed=true;const calls=[];
  const installed=await loadProviders({lazy:true,registry:new BiomeRegistry(),descriptors:[descriptor('a','overworld'),descriptor('b','twilight')],importer:async url=>{calls.push(url);if(failed)throw Error('offline');return {provider:{apiVersion:1,sampleBiomes(){}}};}});
  await assert.rejects(resolveProvider(installed,'overworld','sampleBiomes',{overworldGenerator:'rwg-alpha'}),/offline/);
  failed=false;assert.deepEqual(await retryProviders(installed),[]);
  assert.equal(calls.length,2);assert.ok(calls.every(url=>url.includes('/a.js')));
});
test('icons are downloaded only when drawn and aliases share the same image',()=>{
  const images=[];const icons=lazyMarkerImages({A:'a',ALIAS:'a',B:'b'},()=>{},()=>{const image={};images.push(image);return image;});
  assert.equal(images.length,0);assert.equal(icons.get('unknown'),undefined);
  assert.equal(icons.get('A'),icons.get('ALIAS'));assert.equal(images.length,1);
  icons.get('B');assert.equal(images.length,2);icons.clear();assert.ok(images.every(i=>i.onload===null));
});
test('resource shard requests are coalesced, reused across seeds, and failed loads can recover',async()=>{
  const calls=[];let fail=true;
  const provider=createLazyProspectingProvider('https://example.test/packs/resources/lazy-provider.js',{overworld:0},{fetcher:async url=>{
    calls.push(url.href);if(fail)throw Error('offline');return {ok:true,json:async()=>({profile:{schemaVersion:1,orePattern:'EQUAL_SPACING',dimensions:[{id:0}],ores:{}}})};
  }});
  const q={seed:'0',dimension:'overworld',mode:'FLUID',bounds:{minX:0,minZ:0,maxX:16,maxZ:16}};
  await assert.rejects(provider.predictResources(q),/offline/);fail=false;
  assert.deepEqual(await Promise.all([provider.predictResources(q),provider.predictResources({...q,seed:'1'})]),[null,null]);
  assert.equal(calls.length,2);assert.ok(calls.every(u=>u.endsWith('/shards/0-FLUID.json')));
  await provider.predictResources({...q,mode:'ORES'});assert.equal(calls.length,3);
});
