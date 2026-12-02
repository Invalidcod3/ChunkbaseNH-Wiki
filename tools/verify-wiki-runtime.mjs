import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createProspectingProvider} from '../dist/engine/prospecting.js';
import {createLazyProspectingProvider} from '../dist/engine/lazy-prospecting.js';
import {pathToFileURL} from 'node:url';
const runtime=path.resolve(process.argv[2]||'runtime');
const read=async p=>JSON.parse(await readFile(path.join(runtime,p)));
const profile=await read('packs/resources/profile.json'),asteroidProfile=await read('packs/resources/asteroids.json'),env=await read('environment.json');
const full=createProspectingProvider(profile,env.dimensionIds,{asteroidProfile});
const lazy=createLazyProspectingProvider(pathToFileURL(path.join(runtime,'packs/resources/lazy-provider.js')),env.dimensionIds,{fetcher:async url=>({ok:true,json:async()=>JSON.parse(await readFile(url))})});
let cases=0;
for(const [dimension,id] of Object.entries(env.dimensionIds))if(profile.dimensions.some(d=>d.id===id))for(const mode of ['ORES','FLUID'])for(const seed of ['0','-9223372036854775808']){
  const query={dimension,mode,seed,config:env,bounds:{minX:-256,minZ:-256,maxX:256,maxZ:256}};
  assert.deepEqual(await lazy.predictResources(query),await full.predictResources(query),`${dimension}/${mode}/${seed}`);cases++;
}
console.log(`Wiki resource shards: ${cases} dimension/layer/seed comparisons exactly match the full profile.`);
