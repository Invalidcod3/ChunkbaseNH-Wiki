import {validateResources} from './resources.js';

// Resource profiles and validation are needed only by resource-layer jobs.
export async function resourceResult(query,{signal,provider,getBiomeProvider,predict}){
  let terrainFallback;
  const context={signal,getBiomeProvider,onTerrainFallback:reason=>{terrainFallback=reason;}};
  if(query.verifyPoint){
    const result=await provider?.verifyOrePoint?.(query,context);
    if(result!==undefined){
      if(result===null)return null;
      if(!Array.isArray(result.options)||!result.options.length||result.options.length>5)
        throw Error('无效矿脉核查结果');
      for(const marker of result.options)if(marker!==null)validateResources([marker],'ORES');
      return result;
    }
  }
  const items=validateResources(await predict(context),query.mode);
  if(items===null)return null;
  if(query.verifyPoint){
    const marker=items.find(m=>m.x===query.bounds.minX && m.z===query.bounds.minZ);
    return {basis:'seed',options:[marker??null]};
  }
  return query.includeTerrainStatus?{items,terrainFallback}:items;
}
