// Cache complete world regions, not viewport-clipped requests. Only completed
// predictions are retained; callers continue to own cancellation and filtering.
export class MarkerRegionCache {
  constructor({maxRegions=128,maxItems=100000,maxBytes=24*1024*1024}={}) {
    this.maxRegions=maxRegions;this.maxItems=maxItems;this.maxBytes=maxBytes;this.clear();
  }
  clear(){this.entries=new Map();this.pending=new WeakMap();this.items=0;this.bytes=0;this.yieldAt=performance.now()+16;}
  async load(request,action,query,options,key){
    // Only siblings in the same scan share cancellation. A new viewport can
    // start immediately even while the old worker is returning a late reply.
    const owner=options.signal??this;
    let pending=this.pending.get(owner);
    if(!pending){pending=new Map();this.pending.set(owner,pending);}
    if(pending.has(key))return pending.get(key);
    const entries=this.entries;
    const prediction=Promise.resolve(request(action,query,options)).then(reply=>{
      if(options.signal?.aborted)throw Error('CANCELLED');
      const wrapped=query.includeTerrainStatus && reply!==null && !Array.isArray(reply);
      const values=wrapped?reply.items:reply;
      if(values!==null&&!Array.isArray(values))throw Error('Invalid marker result');
      if(entries!==this.entries||entries.has(key)||!values||values.truncated||values.length>this.maxItems)return reply;
      if(wrapped && reply.terrainFallback && reply.terrainFallback!=='ore-table')return reply;
      const bytes=regionBytes(key,values,this.maxBytes,action==='predictResources');
      if(bytes>this.maxBytes)return reply;
      entries.set(key,{reply,bytes,count:values.length});
      this.bytes+=bytes;this.items+=values.length;
      while(entries.size>this.maxRegions||this.items>this.maxItems||this.bytes>this.maxBytes){
        const oldest=entries.keys().next().value,entry=entries.get(oldest);
        this.items-=entry.count;this.bytes-=entry.bytes;entries.delete(oldest);
      }
      return reply;
    }).finally(()=>pending.delete(key));
    pending.set(key,prediction);
    return prediction;
  }
  async request(request,action,query,options={},context='') {
    const check=()=>{if(options.signal?.aborted)throw Error('CANCELLED');};check();
    const b=query.bounds,size=query.structureGroup==='dungeons'?256:1024;
    const minX=Math.floor(b.minX/size)*size,minZ=Math.floor(b.minZ/size)*size;
    // Export/other callers can use larger requests without changing their semantics.
    if(b.maxX>minX+size||b.maxZ>minZ+size)return request(action,query,options);
    const bounds={minX:Math.max(-30000000,minX),minZ:Math.max(-30000000,minZ),maxX:Math.min(30000000,minX+size),maxZ:Math.min(30000000,minZ+size)};
    const full={...query,bounds};
    const key=JSON.stringify([context,action,full]);
    let reply;
    if(this.entries.has(key)) {
      const entry=this.entries.get(key);this.entries.delete(key);this.entries.set(key,entry);
      reply=entry.reply;
      if(performance.now()>=this.yieldAt){
        await new Promise(resolve=>setTimeout(resolve,0));this.yieldAt=performance.now()+16;
      }
    } else {
      reply=await this.load(request,action,full,options,key);
    }
    check();
    if(reply===null)return null;
    const wrapped=query.includeTerrainStatus && !Array.isArray(reply);
    const clipped=(wrapped?reply.items:reply).filter(m=>m.amounts
      ?m.x<b.maxX&&m.x+128>b.minX&&m.z<b.maxZ&&m.z+128>b.minZ
      :m.x>=b.minX&&m.x<b.maxX&&m.z>=b.minZ&&m.z<b.maxZ);
    return wrapped?{...reply,items:clipped}:clipped;
  }
}

// Estimate UTF-16 strings, field slots and fluid amount arrays. Leave unknown
// nested payloads out of the cache so they cannot bypass the byte budget.
function regionBytes(key,items,limit,resources){
  let bytes=160+2*key.length+80*items.length;
  for(const marker of items){
    if(bytes>limit)return bytes;
    if(!marker||typeof marker.kind!=='string'||!Number.isFinite(marker.x)||!Number.isFinite(marker.z))return Infinity;
    for(const name of Object.keys(marker)){
      const value=marker[name],type=typeof value;
      bytes+=24+2*name.length;
      if(type==='string')bytes+=2*value.length;
      else if (resources && name === 'amounts' && Array.isArray(value) && value.length === 64
          && value.every(Number.isFinite)) bytes += 64 + 8*value.length;
      else if(value!=null&&type!=='number'&&type!=='boolean')return Infinity;
    }
  }
  return bytes;
}
