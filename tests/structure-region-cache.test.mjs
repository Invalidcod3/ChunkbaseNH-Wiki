import test from 'node:test';
import assert from 'node:assert/strict';
import {MarkerRegionCache} from '../dist/engine/marker-cache.js';

const query={mode:'ORES',includeTerrainStatus:true,bounds:{minX:0,minZ:0,maxX:64,maxZ:64}};
test('Wiki region cache reuses stable ore-table status and retries missing terrain',async()=>{
  const cache=new MarkerRegionCache();
  const items=[{kind:'ORE_VEIN',x:8,z:8}];
  let calls=0,reason='biome-provider';
  const scan=()=>cache.request(async()=>{calls++;return {items,terrainFallback:reason};},'predictResources',query);
  assert.equal((await scan()).terrainFallback,'biome-provider');
  reason='ore-table';await scan();
  assert.deepEqual(await scan(),{items,terrainFallback:'ore-table'});assert.equal(calls,2);
});
test('large fluid payloads, missing packs and overly long filter keys are budgeted',async()=>{
  const cache=new MarkerRegionCache({maxBytes:1024});
  const fluid={kind:'FLUID_FIELD',x:0,z:0,amounts:Array(64).fill(100)};
  for(const result of [null,[fluid,{...fluid,x:128}]]){
    await cache.request(async()=>result,'predictResources',{...query,mode:'FLUID',includeTerrainStatus:false});
    assert.equal(cache.entries.size,0);
  }
  await cache.request(async()=>[],'predictStructures',query,{},'a'.repeat(1024));
  assert.equal(cache.entries.size,0);
});
