import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateVillageProfile} from '../dist/engine/village-rules.js';

// Migrate a frozen browser runtime using an explicit, verified configuration snapshot.
// This does not claim that the generator was observed in a live game.
export async function syncVillageRuntime(runtime, fixture) {
  const read=async name=>JSON.parse(await readFile(path.join(runtime,name),'utf8'));
  const pack=path.join(runtime,'packs/rwg');
  const surface=await read('packs/rwg/surface-profile.json');
  const profile=validateVillageProfile({...fixture.packProfile,
    biomes:Object.fromEntries(Object.entries(surface.biomes).map(([id,b])=>[id,b.name]))});
  const entry=path.join(pack,'provider.js');
  let source=await readFile(entry,'utf8');
  if(!source.includes('const villageProfile=')) {
    const changed=source.replace(/,\{([^{}]*)\}\);\s*$/,', {villageProfile,$1});\n');
    if(changed===source)throw new Error('Unrecognized RWG provider; update its explicit profile argument');
    source='const villageResponse=await fetch(new URL("./village-profile.json",import.meta.url));\n'
      +'if(!villageResponse.ok)throw new Error("Cannot load village generator profile");\n'
      +'const villageProfile=await villageResponse.json();\n'+changed;
  }
  await writeFile(path.join(pack,'village-profile.json'),JSON.stringify(profile,null,2)+'\n');
  await writeFile(entry,source);
  const provenance=await read('packs/rwg/provenance.json');
  const buildInfo=await read('build-info.json'),registry=await read('packs/registry.json');
  const baselineEnvironmentId=provenance.villageProfile?.baselineEnvironmentId||buildInfo.environmentId;
  // Retain the old RWG-only reference under an explicit historical label.
  if(provenance.villages){provenance.legacyRwgVillages=provenance.villages;delete provenance.villages;}
  provenance.villageProfile={schemaVersion:1,baselineEnvironmentId,algorithm:profile.algorithm,distance:profile.distance,
    separation:profile.separation,originRadius:profile.originRadius,source:profile.source,
    profileSha256:createHash('sha256').update(await readFile(path.join(pack,'village-profile.json'))).digest('hex'),
    referenceCases:fixture.cases.length,referenceScannedChunks:fixture.scannedChunks,
    scope:'native VN selector with controlled biome inputs; final biomes from existing calibrated RWG; no new in-game validation'};
  await writeFile(path.join(pack,'provenance.json'),JSON.stringify(provenance,null,2)+'\n');
  const environmentId=createHash('sha256').update(JSON.stringify({baselineEnvironmentId,
    villageProfileSha256:provenance.villageProfile.profileSha256})).digest('hex');
  buildInfo.environmentId=environmentId;
  for(const p of registry.packs)p.environmentId=environmentId;
  await writeFile(path.join(runtime,'build-info.json'),JSON.stringify(buildInfo,null,2)+'\n');
  await writeFile(path.join(runtime,'packs/registry.json'),JSON.stringify(registry,null,2)+'\n');
  return provenance.villageProfile;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const runtime=path.resolve(process.argv[2]||'runtime');
  const fixture=JSON.parse(await readFile(new URL('../tests/fixtures/village-names-native.json',import.meta.url),'utf8'));
  console.log(JSON.stringify(await syncVillageRuntime(runtime,fixture),null,2));
}
