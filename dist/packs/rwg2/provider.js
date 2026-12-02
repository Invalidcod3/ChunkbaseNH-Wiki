import * as engine from './selection.js';
import {createProvider} from '../../engine/rwg2-provider.js';
import {gpuCompute} from '../../engine/gpu-compute.js';
import {createRwg2GpuSampler} from '../../engine/rwg2-gpu-blend.js';

const response = await fetch(new URL('./profile.json', import.meta.url));
if (!response.ok) throw new Error('Cannot load RWG2 Smooth profile');
const profile = await response.json();
export const provider = createProvider(engine,profile,{
  prepareSamples: createRwg2GpuSampler(engine,gpuCompute),
  predictSeed:(query,options)=>gpuCompute.structures(query,options),
  // Separate module instances keep each replay's mutable seed and caches isolated.
  loadSpawnEngine: async()=>{
    const replay=await import('./selection.js?instance=spawn');
    return {configureSeed:replay.configure,surfaces:replay.surfaces};
  },
  loadCaveEngine: async()=>{
    const replay=await import('./selection.js?instance=dungeons');
    return {...replay,configure:seed=>replay.configure(String(seed))};
  },
});
