// Optional engines never block pack-backed queries or Worker readiness.
export function createNativeEngines({loadNative=()=>import('./native.js'),loadGpu=()=>import('./gpu-compute.js'),onStatus=()=>{}}={}) {
  let nativePromise,gpuPromise,gpu,level=0,revision=0;
  const native=()=>nativePromise??=loadNative().then(m=>m.nativeProvider).catch(e=>{nativePromise=null;throw e;});
  function setLevel(value,nextRevision) {
    level=[3,4].includes(value)?value:0;revision=nextRevision;
    if(gpu){gpu.setLevel(level);return;}
    onStatus({revision,state:level?'starting':'off'});
    if(level&&!gpuPromise)gpuPromise=loadGpu().then(m=>{
      gpu=m.gpuCompute;gpu.onStatus=state=>onStatus({revision,state});gpu.setLevel(level);
    }).catch(()=>{gpuPromise=null;onStatus({revision,state:level?'failed':'off'});});
  }
  async function run(action,query,options) {
    const provider=await native();
    if(options.signal?.aborted)throw Error('CANCELLED');
    if(gpu&&level&&action==='predictStructures')return gpu.structures(query,options);
    if(gpu&&level&&action==='sampleBiomes'&&query.dimension==='end')
      return await gpu.sampleEnd(query,options)??provider[action](query,options);
    if(typeof provider[action]!=='function')throw Error('函数包未实现所声明的功能');
    return provider[action](query,options);
  }
  return {setLevel,run};
}
