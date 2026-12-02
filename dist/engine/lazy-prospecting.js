import {createProspectingProvider} from './prospecting.js';

// A profile retains the entire selection table for one dimension/layer.
// Filtering a POI must never alter its weights or random-number sequence.
export function createLazyProspectingProvider(base,dimensionIds,{fetcher=fetch}={}){
  const loaded=new Map();
  async function run(method,query,options={}){
    const id=dimensionIds[query.dimension];
    if(id===undefined)return null;
    if(!['ORES','FLUID'].includes(query.mode))throw Error('未知资源图层');
    const key=`${id}-${query.mode}`;
    if(!loaded.has(key))loaded.set(key,(async()=>{
      const response=await fetcher(new URL(`./shards/${key}.json`,base));
      if(!response.ok)throw Error('无法加载当前维度的资源配置');
      const {profile,asteroidProfile}=await response.json();
      return createProspectingProvider(profile,dimensionIds,{asteroidProfile});
    })().catch(error=>{loaded.delete(key);throw error;}));
    const provider=await loaded.get(key);
    if(options.signal?.aborted)throw Error('CANCELLED');
    return provider[method](query,options);
  }
  return {apiVersion:1,
    predictResources:(query,options)=>run('predictResources',query,options),
    verifyOrePoint:(query,options)=>run('verifyOrePoint',query,options),
  };
}
