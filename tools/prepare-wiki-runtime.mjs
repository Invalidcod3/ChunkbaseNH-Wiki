import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export async function prepareWikiRuntime(runtime){
  const read=async p=>JSON.parse(await readFile(path.join(runtime,p),'utf8'));
  const registry=await read('packs/registry.json');
  const pack=registry.packs.find(p=>p.id==='local-resources-calibrated');
  if(!pack)throw Error('Calibrated resource pack missing');
  const profile=await read('packs/resources/profile.json'),asteroids=await read('packs/resources/asteroids.json');
  const ids=Object.fromEntries(pack.dimensions.map(d=>[d.key,d.id]));
  // Some older registries obtain IDs from the environment.
  const env=await read('environment.json');
  for(const key of Object.keys(ids))if(ids[key]===undefined)ids[key]=env.dimensionIds[key];
  await mkdir(path.join(runtime,'packs/resources/shards'),{recursive:true});
  let total=0;
  for(const d of profile.dimensions)for(const mode of ['ORES','FLUID']){
    const fluids=mode==='FLUID',dimension={id:d.id};
    if(fluids){if(d.fluids){dimension.fluids=d.fluids;dimension.fluidWeight=d.fluidWeight;}}
    else if(d.ores){dimension.ores=d.ores;dimension.oreChance=d.oreChance;}
    const ores=fluids?{}:Object.fromEntries((d.ores||[]).filter(e=>e.display!==null).map(e=>[e.display,profile.ores[e.display]]));
    const data={profile:{schemaVersion:profile.schemaVersion,orePattern:profile.orePattern,dimensions:[dimension],ores}};
    if(!fluids&&asteroids.dimensions.some(a=>a.id===d.id))data.asteroidProfile={...asteroids,dimensions:asteroids.dimensions.filter(a=>a.id===d.id)};
    const bytes=JSON.stringify(data);total+=Buffer.byteLength(bytes);
    await writeFile(path.join(runtime,`packs/resources/shards/${d.id}-${mode}.json`),bytes);
  }
  await writeFile(path.join(runtime,'packs/resources/lazy-provider.js'),`import {createLazyProspectingProvider} from '../../engine/lazy-prospecting.js';\nexport const provider=createLazyProspectingProvider(import.meta.url,${JSON.stringify(ids)});\n`);
  pack.entry='./resources/lazy-provider.js';
  await writeFile(path.join(runtime,'packs/registry.json'),JSON.stringify(registry));
  return {dimensions:profile.dimensions.length,bytes:total};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(await prepareWikiRuntime(path.resolve(process.argv[2]||'runtime')));
