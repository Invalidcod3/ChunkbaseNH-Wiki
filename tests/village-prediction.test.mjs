import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {rwgStructures} from '../dist/engine/rwg-structures.js';
import {createRwgProvider} from '../dist/engine/rwg-provider.js';
import {validateVillageProfile,rwgVillageProfile} from '../dist/engine/village-rules.js';
const fixture=JSON.parse(await readFile(new URL('./fixtures/village-names-native.json',import.meta.url),'utf8'));
const vn={...fixture.packProfile,biomes:{1:'Plains',2:'Unlisted'}};
const terrainProfile={noise:'wrapped-perlin',groups:{snow:[],cold:[],hot:[],wet:[],small:[]}};
const query={seed:'0',dimension:'overworld',bounds:{minX:-4092,minZ:-4092,maxX:4100,maxZ:4100},
  config:{mineshaftsEnabled:false},excludedKinds:['WORLD_SPAWN','VANILLA_SPAWNER_DUNGEON']};
const coordinates=items=>items.filter(m=>m.kind==='VILLAGE').map(m=>[m.x,m.z]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);

test('VN matches original runtime JAR selectors: six long seeds, custom spacing, radii, far coordinates and exact names',async()=>{
  assert.equal(fixture.referenceJarSha256,'7433fa393f513378bf359a8085a01044131b9f8eef20585c0c02041c1a235629');
  assert.equal(fixture.scannedChunks,13271040);
  for(const f of fixture.cases) {
    const actual=await rwgStructures({...query,seed:f.seed,bounds:f.bounds},()=>f.biome,
      {villageProfile:{...vn,distance:f.distance,separation:f.separation,originRadius:f.originRadius,biomeNames:f.biomeNames},yieldTask:async()=>{}});
    assert.deepEqual(coordinates(actual),f.villages,JSON.stringify({seed:f.seed,distance:f.distance,radius:f.originRadius,biome:f.biome,bounds:f.bounds}));
  }
});

test('VN uses the final biome at chunk +8, never RWG viability; switching seeds invalidates the raw biome cache',async()=>{
  let seed,calls=0;
  const engine={configure(value){seed=value;},finalChunk(){calls++;const ids=new Int32Array(256).fill(2);ids[136]=seed==='0'?1:2;return ids;},
    villageViable(){throw Error('VN must not test RWG terrain');}};
  const provider=createRwgProvider(engine,terrainProfile,{}, {villageProfile:vn,yieldTask:async()=>{}});
  const first=coordinates(await provider.predictStructures(query));assert.ok(first.length);
  const count=calls;assert.deepEqual(coordinates(await provider.predictStructures(query)),first);assert.equal(calls,count);
  assert.deepEqual(coordinates(await provider.predictStructures({...query,seed:'1'})),[]);
  assert.deepEqual(coordinates(await provider.predictStructures(query)),first);assert.ok(calls>count);
});

test('VN does not require a RWG terrain entry point and snapshots the provided rules',async()=>{
  const rules=structuredClone(vn),engine={configure(){},finalChunk:()=>new Int32Array(256).fill(1)};
  const p=createRwgProvider(engine,terrainProfile,{}, {villageProfile:rules,yieldTask:async()=>{}});
  rules.biomeNames.length=0;rules.biomes[1]='Unlisted';rules.distance=24;
  assert.ok(coordinates(await p.predictStructures(query)).length);
  const missing=createRwgProvider(engine,terrainProfile,{});
  await assert.rejects(missing.predictStructures(query),/村庄生成器配置/);
});

test('explicit RWG generators retain terrain viability and support nondefault distances',async()=>{
  const profile={...rwgVillageProfile,distance:36};
  assert.ok(coordinates(await rwgStructures(query,()=>true,{villageProfile:profile})).length);
  assert.deepEqual(coordinates(await rwgStructures(query,()=>false,{villageProfile:profile})),[]);
  assert.notDeepEqual(coordinates(await rwgStructures(query,()=>true,{villageProfile:profile})),
    coordinates(await rwgStructures(query,()=>true,{villageProfile:rwgVillageProfile})));
});

test('VN split queries preserve inclusive minima, exclusive maxima, and negative boundaries',async()=>{
  const options={villageProfile:vn,yieldTask:async()=>{}},full=coordinates(await rwgStructures(query,()=> 'Plains',options));
  for(const cut of [-800,-4,4,800]) {
    const left=await rwgStructures({...query,bounds:{...query.bounds,maxX:cut}},()=> 'Plains',options);
    const right=await rwgStructures({...query,bounds:{...query.bounds,minX:cut}},()=> 'Plains',options);
    assert.deepEqual(coordinates([...left,...right]),full);
  }
  const [x,z]=full[0];
  assert.deepEqual(coordinates(await rwgStructures({...query,bounds:{minX:x,minZ:z,maxX:x+1,maxZ:z+1}},()=> 'Plains',options)),[[x,z]]);
  assert.deepEqual(coordinates(await rwgStructures({...query,bounds:{minX:x-1,minZ:z-1,maxX:x,maxZ:z}},()=> 'Plains',options)),[]);
});

test('disabled and excluded village requests skip missing profiles and biome sampling',async()=>{
  const sample=()=>{throw Error('Disabled village sampler invoked');};
  for(const q of [{...query,config:{...query.config,villagesEnabled:false}}, {...query,excludedKinds:['VILLAGE']}])
    assert.deepEqual(coordinates(await rwgStructures(q,sample)),[]);
  const empty={...vn,biomeNames:[]};
  assert.deepEqual(coordinates(await rwgStructures(query,sample,{villageProfile:empty})),[]);
});

test('unknown generators, unknown final biome IDs and invalid profile versions fail explicitly',async()=>{
  for(const patch of [{algorithm:'unknown'},{generatorClass:vn.generatorClass+'Subclass'},{schemaVersion:2},{distance:30,separation:30},
    {distance:2147483647},{originRadius:-1},{biomeNames:null},{biomes:{1:null}}])
    assert.throws(()=>validateVillageProfile({...vn,...patch}),/村庄|Village Names/);
  const engine={configure(){},finalChunk:()=>new Int32Array(256).fill(999)};
  const provider=createRwgProvider(engine,terrainProfile,{}, {villageProfile:vn});
  await assert.rejects(provider.predictStructures(query),/缺少群系 999/);
});

test('dungeon proximity still samples VN villages when their display layer is excluded',async()=>{
  let samples=0;
  const engine={configure(){},finalChunk(){samples++;return new Int32Array(256).fill(1);},rawHeight:()=>0};
  const caveEngine={configure(){},mask(){throw Error('Rejected height must skip cave masks');}};
  const provider=createRwgProvider(engine,terrainProfile,{}, {villageProfile:vn,caveEngine,
    dungeonProfile:{undergroundLakes:false,undergroundLavaLakes:false},yieldTask:async()=>{}});
  const q={...query,bounds:{minX:-800,minZ:-800,maxX:800,maxZ:800},structureGroup:'dungeons',excludedKinds:['VILLAGE']};
  assert.deepEqual(await provider.predictStructures(q),[]);assert.ok(samples>0);
  const count=samples;
  await provider.predictStructures({...q,seed:'1',config:{villagesEnabled:false,mineshaftsEnabled:false}});
  assert.equal(samples,count);
});

test('cancellation rejects VN queries before sampling and after yielding',async()=>{
  const controller=new AbortController();controller.abort();
  await assert.rejects(rwgStructures(query,()=>{throw Error('Sampled');},{villageProfile:vn,signal:controller.signal}),/CANCELLED/);
  const live=new AbortController();
  await assert.rejects(rwgStructures(query,()=>{
    const end=performance.now()+20;while(performance.now()<end){}return 'Plains';
  },{villageProfile:vn,signal:live.signal,yieldTask:async()=>live.abort()}),/CANCELLED/);
});
