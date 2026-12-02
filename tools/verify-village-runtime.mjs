import assert from 'node:assert/strict';
import {readFile,access,cp,copyFile,mkdir,mkdtemp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import {validateVillageProfile} from '../dist/engine/village-rules.js';

let runtime=path.resolve(process.argv[2]||'runtime');
try {await access(path.join(runtime,'engine/rwg-provider.js'));}
catch(error) {
  if(error.code!=='ENOENT')throw error;
  const root=fileURLToPath(new URL('../',import.meta.url));
  await mkdir(path.join(root,'.test-work'),{recursive:true});
  const stage=await mkdtemp(path.join(root,'.test-work/village-runtime-'));
  await cp(path.join(root,'dist'),stage,{recursive:true});
  await cp(path.join(runtime,'packs'),path.join(stage,'packs'),{recursive:true});
  await copyFile(path.join(runtime,'environment.json'),path.join(stage,'environment.json'));
  runtime=stage;
}
const read=async p=>JSON.parse(await readFile(path.join(runtime,p),'utf8'));
const profile=validateVillageProfile(await read('packs/rwg/village-profile.json'));
const provenance=await read('packs/rwg/provenance.json');
assert.equal(provenance.villageProfile.profileSha256,
  createHash('sha256').update(await readFile(path.join(runtime,'packs/rwg/village-profile.json'))).digest('hex'));
const originalFetch=globalThis.fetch;
globalThis.fetch=async input=>{
  const url=new URL(input);assert.equal(url.protocol,'file:','Only local runtime data is allowed');
  return new Response(await readFile(fileURLToPath(url)),{headers:{'Content-Type':'application/json'}});
};
try {
  // Exercise the installed module, its data dependency and actual compiled final-biome route.
  const {provider}=await import(pathToFileURL(path.join(runtime,'packs/rwg/provider.js')));
  const config=await read('environment.json');
  const excludedKinds=['WORLD_SPAWN','VANILLA_SPAWNER_DUNGEON','ROGUELIKE_DUNGEON','THAUMCRAFT_AURA_NODE','THAUMCRAFT_ELDRITCH_ALTAR'];
  const encode=items=>items.filter(m=>m.kind==='VILLAGE').map(m=>`${m.x},${m.z}`).sort();
  let villages=0;
  for(const seed of ['0','-1','9223372036854775807']) {
    const q={seed,dimension:'overworld',bounds:{minX:-2048,minZ:-2048,maxX:2048,maxZ:2048},config,excludedKinds};
    const full=encode(await provider.predictStructures(q));villages+=full.length;
    const left=await provider.predictStructures({...q,bounds:{...q.bounds,maxX:-4}});
    const right=await provider.predictStructures({...q,bounds:{...q.bounds,minX:-4}});
    assert.deepEqual(encode([...left,...right]),full,'Installed village window partition '+seed);
    assert.deepEqual(encode(await provider.predictStructures({...q,config:{...config,villagesEnabled:false}})),[]);
    assert.deepEqual(encode(await provider.predictStructures({...q,excludedKinds:[...excludedKinds,'VILLAGE']})),[]);
  }
  assert.ok(villages>0,'Installed profile must find allowed final-biome candidates');
  const controller=new AbortController();controller.abort();
  await assert.rejects(provider.predictStructures({seed:'0',dimension:'overworld'},{signal:controller.signal}),/CANCELLED/);
  console.log(JSON.stringify({algorithm:profile.algorithm,distance:profile.distance,separation:profile.separation,
    seeds:3,matchedPartitionVillages:villages,scope:'installed browser modules, calibrated final-biome sampling, split windows and generation gates'}));
} finally {globalThis.fetch=originalFetch;}
