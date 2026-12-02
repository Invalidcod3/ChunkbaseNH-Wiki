import { createNativeEngines } from './lazy-native.js';
import { biomeRegistry } from "./catalog.js";
import { loadProviders, resolveProvider, retryProviders, validateRegistry } from "./packs.js";
const nativeEngines=createNativeEngines({onStatus:state=>self.postMessage({type:'gpuCompute',...state})});
let receiveRegistry;
const descriptors = self.name === 'page-registry'
  ? new Promise(resolve=>{receiveRegistry=resolve;}).then(({descriptors,error})=>{
    if(error)throw new Error(error);
    return validateRegistry({schemaVersion:1,packs:descriptors});
  })
  : undefined;
let installed = descriptors ? descriptors.then(items=>loadProviders({descriptors:items,lazy:true})).catch(error=>Object.assign([],{registryError:error})) : loadProviders({lazy:true});
// Startup readiness is distinct from GPU checks and from individual queries.
// Pack errors remain query errors; a responsive Worker can still retry packs.
installed.then(()=>self.postMessage({type:'ready'}),()=>self.postMessage({type:'ready'}));
let publishedPaletteVersion;
let epoch = 0,
  running = false,
  queue = [],
  activeJob = null;
self.onmessage = ({ data }) => {
  if(data.action==='initPacks'){
    receiveRegistry?.(data);receiveRegistry=undefined;return;
  }
  if(data.action==='gpuCompute') {
    nativeEngines.setLevel(data.level??(data.enabled===true?3:0),data.revision);return;
  }
  if (data.action === "reset") {
    epoch = data.epoch;
    for(const job of queue)job.controller.abort();
    queue = [];
    activeJob?.controller.abort();
    return;
  }
  if ((data.epoch ?? epoch) !== epoch) return;
  if(data.action==='cancel') {
    queue=queue.filter(job=>{if(job.id!==data.id)return true;job.controller.abort();return false;});
    if(activeJob?.id===data.id)activeJob.controller.abort();
    return;
  }
  const controller=new AbortController();
  queue.push({
    ...data,
    epoch: data.epoch ?? epoch,
    signal: controller.signal,
    controller,
    priority:[0,1,2].includes(data.priority)?data.priority:2,
  });
  queue.sort((a,b)=>a.priority-b.priority);
  void drain();
};
// A Wiki module worker may be awaiting its manifest when its parent creates it.
if(receiveRegistry)self.postMessage({type:'requestRegistry'});
async function drain() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      if (job.epoch !== epoch) continue;
      activeJob=job;
      const { id, action, query, signal } = job;
      try {
        if(action==='retryPacks'){
          let providers=await installed;
          if(providers.registryError){installed=loadProviders({lazy:true});providers=await installed;}
          const errors=providers.registryError?[{id:'registry',error:providers.registryError.message}]:await retryProviders(providers);
          self.postMessage({id,epoch:job.epoch,result:errors});continue;
        }
        if (!["sampleBiomes", "predictStructures", "predictResources", "predictSpawn"].includes(action))
          throw new Error("未知计算请求");
        const providers = await installed;
        if (signal.aborted) continue;
        const provider =
          await resolveProvider(providers, query.dimension, action, query.config);
        if(signal.aborted)continue;
        if (provider && typeof provider[action] !== "function")
          throw new Error("函数包未实现所声明的功能");
        let result;
        if(action==='predictStructures' && query.verifyStructure && provider?.verifyStructurePoint) {
          result=await provider.verifyStructurePoint(query,{signal});
          if(result===undefined)result=await provider.predictStructures(query,{signal});
        }
        else if (action === 'predictResources') {
          const {resourceResult}=await import('./resource-worker.js');
          const getBiomeProvider=()=>resolveProvider(providers,query.dimension,'sampleBiomes',query.config).catch(()=>null);
          result=await resourceResult(query,{signal,provider,getBiomeProvider,
            predict:context=>provider ? provider.predictResources(query,context) : nativeEngines.run(action,query,context)});
        } else result = provider ? await provider[action](query,{signal}) : await nativeEngines.run(action,query,{signal});
        if (job.epoch !== epoch || signal.aborted) continue;
        let palette, paletteVersion;
        if (action === "sampleBiomes" && result !== null) {
          if (job.paletteProtocol === 1) {
            // Registry indices are append-only. A separate message survives cancellation of this tile.
            paletteVersion = biomeRegistry.indices.length;
            if (publishedPaletteVersion !== paletteVersion) {
              const keys = biomeRegistry.indices.map(biome => biome.key);
              self.postMessage({ type: "biomePalette", version: paletteVersion, keys });
              publishedPaletteVersion = paletteVersion;
            }
          } else {
            palette = biomeRegistry.indices.map(biome => biome.key);
          }
        }
        self.postMessage(
          { id, epoch: job.epoch, result, palette, paletteVersion },
          result?.buffer ? [result.buffer] : [],
        );
      } catch (error) {
        if (job.epoch === epoch)
          self.postMessage({ id, epoch: job.epoch, error: error.message });
      } finally {
        activeJob=null;
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    running = false;
  }
}
