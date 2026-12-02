import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmbedCatalog,resolveEmbedOptions,matchesEmbedMarker,embedControlCatalog} from '../dist/embed-options.js';
import {markerTypeKey} from '../dist/engine/catalog.js';
const catalog=createEmbedCatalog([
  {key:'overworld',id:0,zh:'主世界',map:true,structures:true,resources:true,resourceModes:['ORES','FLUID'],structureKinds:['ROGUELIKE_DUNGEON'],resourceOptions:{ORES:[{id:'ore.iron',name:'Iron'}],FLUID:[{id:'oil',name:'Oil'}]}},
  {key:'nether',id:-1,zh:'下界',map:true,structures:true},
  {key:'custom',id:12,zh:'自定义',map:true}
],{dimensionIds:{custom:-999}});

test('filter catalog preserves template scope, aliases and ordering across selection and retry',()=>{
  const scope={dim:0,layer:'structure',poi:'ae2陨石,村庄'};
  const controls=embedControlCatalog({...scope,poi:'VILLAGE'},catalog,['dim','layer','poi'],true,scope);
  assert.equal(controls.poiScope,'AE2_METEORITE,VILLAGE');
  assert.deepEqual(controls.catalog[0].options.structure.map(p=>p.id),['AE2_METEORITE','VILLAGE']);
  assert.deepEqual(controls.catalog[0].layers,['structure']);
  assert.deepEqual(embedControlCatalog(scope,catalog,['poi']).catalog[0].options.structure,[]);
  assert.equal(embedControlCatalog({},catalog,[],true).catalog[0].options.structure.length,catalog[0].options.structure.length);
  for(const [layer,poi] of [['ore','铁'],['fluid','oil']]){
    const input={dim:0,layer,poi};
    const result=embedControlCatalog(input,catalog,['poi'],true,input);
    assert.equal(result.catalog.length,1);
    assert.deepEqual(result.catalog[0].layers,[layer]);
    assert.equal(result.catalog[0].options[layer].length,1);
  }
});
test('embed preserves signed 64-bit seeds, environment IDs and multiplier zoom',()=>{
  const q=resolveEmbedOptions({dim:'-999',seed:'9223372036854775807',zoom:'2'},catalog);
  assert.equal(q.dimension,'custom');assert.equal(q.seed,'9223372036854775807');assert.equal(q.level,-8);assert.equal(q.scale,.5);
  assert.equal(resolveEmbedOptions({seed:'-9223372036854775808'},catalog).seed,'-9223372036854775808');
  assert.throws(()=>resolveEmbedOptions({seed:'9223372036854775808'},catalog),/64/);
});
test('coords accepts signed integer pairs, overrides separate axes, and rejects malformed coordinates',()=>{
  for(const coords of ['271,-311',' 271 , -311 ','271，-311']){
    const state=resolveEmbedOptions({coords,x:1,z:2},catalog);
    assert.deepEqual([state.x,state.z],[271,-311]);
    assert.equal(state.coords,undefined,'normalized state must not override later navigation');
  }
  assert.equal(resolveEmbedOptions({coords:'',x:-32,z:48},catalog).x,-32);
  for(const coords of ['1','1,','1,2,3','1.5,2','1e2,3','30000000,0'])assert.throws(()=>resolveEmbedOptions({coords},catalog));
});
test('embed resolves exact structure aliases and stable resource IDs only within the selected layer',()=>{
  assert.equal(resolveEmbedOptions({poi:'AE2陨石'},catalog).poi,'AE2_METEORITE');
  assert.equal(resolveEmbedOptions({dim:-1,poi:'下界要塞'},catalog).poi,'NETHER_FORTRESS');
  assert.equal(resolveEmbedOptions({layer:'ORES',poi:'铁'},catalog).poi,'ore.iron');
  assert.equal(resolveEmbedOptions({layer:'fluid',poi:'oil'},catalog).poi,'oil');
  assert.throws(()=>resolveEmbedOptions({dim:-1,poi:'AE2陨石'},catalog),/没有 POI/);
  assert.throws(()=>resolveEmbedOptions({layer:'ore',poi:'oil'},catalog),/没有 POI/);
  assert.throws(()=>resolveEmbedOptions({layer:'ore',poi:'Ir'},catalog),/没有 POI/);
});
test('embed reports invalid or ambiguous parameters without silently falling back',()=>{
  for(const dim of ['nope',99,1.5,'1e0'])assert.throws(()=>resolveEmbedOptions({dim},catalog));
  for(const zoom of [0,-1,.124,32.1,Infinity,'oops'])assert.throws(()=>resolveEmbedOptions({zoom},catalog));
  for(const x of [NaN,1.1,30000000])assert.throws(()=>resolveEmbedOptions({x},catalog));
  assert.throws(()=>resolveEmbedOptions({layer:'unknown'},catalog));
  assert.throws(()=>resolveEmbedOptions({dim:-1,layer:'fluid'},catalog),/未配置/);
  const ambiguous=structuredClone(catalog);
  ambiguous[0].options.ore.push({id:'other.iron',label:'Iron',aliases:['Iron']});
  assert.throws(()=>resolveEmbedOptions({layer:'ore',poi:'Iron'},ambiguous),/不唯一/);
  assert.equal(resolveEmbedOptions({layer:'ore',poi:'ore.iron'},ambiguous).poi,'ore.iron');
});
test('embed structure subtypes match one subtype or its whole family',()=>{
  const marker={kind:'ROGUELIKE_DUNGEON',subtype:'FOREST'};
  assert.ok(matchesEmbedMarker(marker,'ROGUELIKE_DUNGEON',markerTypeKey));
  assert.ok(matchesEmbedMarker(marker,'ROGUELIKE_DUNGEON_FOREST',markerTypeKey));
  assert.equal(matchesEmbedMarker(marker,'ROGUELIKE_DUNGEON_ICE',markerTypeKey),false);
});

test('multiple POIs canonicalize IDs before aliases, deduplicate and fail as a whole',()=>{
  assert.equal(resolveEmbedOptions({poi:' ae2_meteorite, 村庄,AE2陨石 '},catalog).poi,'AE2_METEORITE,VILLAGE');
  assert.equal(resolveEmbedOptions({poi:'ae2陨石，village'},catalog).poi,'AE2_METEORITE,VILLAGE');
  const collision=structuredClone(catalog);collision[0].options.structure.push({id:'OTHER',label:'village',aliases:['village']});
  assert.equal(resolveEmbedOptions({poi:'village'},collision).poi,'VILLAGE','case-insensitive IDs win over names');
  for(const poi of ['VILLAGE,','VILLAGE,,AE2_METEORITE','VILLAGE,不存在'])assert.throws(()=>resolveEmbedOptions({poi},catalog));
  assert.throws(()=>resolveEmbedOptions({poi:Array(33).fill('VILLAGE').join(',')},catalog),/32/);
  assert.ok(matchesEmbedMarker({kind:'VILLAGE'},'AE2_METEORITE,VILLAGE',markerTypeKey));
  assert.ok(matchesEmbedMarker({kind:'ROGUELIKE_DUNGEON',subtype:'FOREST'},'VILLAGE,ROGUELIKE_DUNGEON_FOREST',markerTypeKey));
  assert.equal(matchesEmbedMarker({kind:'STRONGHOLD'},'AE2_METEORITE,VILLAGE',markerTypeKey),false);
});
