// Huiji transport adapter. All prediction modules remain separate source files.
const wikiOrigin=new URL(import.meta.url).origin;
const manifestUrl=new URL('__MANIFEST_URL__',wikiOrigin);
const networkFetch=globalThis.fetch.bind(globalThis);
async function readResource(url,kind,options={}) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),30000);
  try {
    const response=await networkFetch(url,{...options,signal:controller.signal});
    if(!response.ok)throw Error('地图资源请求失败（'+response.status+'）');
    return await response[kind]();
  }catch(error){
    if(controller.signal.aborted)throw Error('地图资源加载超时，请重新载入。');
    throw error;
  }finally{clearTimeout(timeout);}
}
const manifest=await readResource(manifestUrl,'json');
const virtualOrigin='https://chunkbasenh.invalid';
globalThis.__cbModuleUrl=function(value) {
  const url=new URL(String(value),virtualOrigin+'/');
  if(url.origin!==virtualOrigin)throw Error('Unexpected map resource origin');
  const mapped=manifest.files[url.pathname.slice(1)];
  if(!mapped)throw Error('Missing map source: '+url.pathname);
  const actual=new URL(mapped,wikiOrigin);
  if(url.searchParams.has('instance'))actual.searchParams.set('instance',url.searchParams.get('instance'));
  if(url.searchParams.has('retry'))actual.searchParams.set('retry',url.searchParams.get('retry'));
  return actual.href;
};
globalThis.fetch=function(input,options) {
  const url=new URL(input instanceof Request?input.url:String(input),virtualOrigin+'/');
  if(url.origin!==virtualOrigin)return networkFetch(input,options);
  return networkFetch(globalThis.__cbModuleUrl(url),options);
};
globalThis.__cbCreateWorker=(options={type:"module"})=>new Worker(new URL(manifest.files['engine/worker.js'],wikiOrigin),options);

if(typeof document!=='undefined') {
  const assets={},owned=[];
  function own(blob){const url=URL.createObjectURL(blob);owned.push(url);return url;}
  async function textResource(key) {
    return readResource(new URL(manifest.files[key],wikiOrigin),'text');
  }
  for(const [key,entry] of Object.entries(manifest.assets))if(entry.url)assets[key]=entry.url;
  // These downloads are independent; do not serialize their network latency.
  const styleSources=Promise.all(['embed.css','map-tools.css'].map(async key=>[key,await textResource(key)]));
  const svgAssets=Promise.all(Object.entries(manifest.assets).filter(([,entry])=>entry.svg).map(async([key])=>{
    assets[key]=own(new Blob([await textResource(key)],{type:'image/svg+xml'}));
  }));
  const atlasAssets=(async()=>{
  if(Object.keys(manifest.atlas.rects).length) {
    const blob=await readResource(new URL(manifest.atlas.url,wikiOrigin),'blob',{mode:'cors',credentials:'omit'});
    const source=own(blob), image=new Image();
    image.src=source;await image.decode();
    await Promise.all(Object.entries(manifest.atlas.rects).map(async([key,rect])=>{
      const [x,y,w,h]=rect,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('无法准备地图图标');assets[key]=own(blob);
    }));
  }
  })();
  const [styles]=await Promise.all([styleSources,svgAssets,atlasAssets]);
  globalThis.__cbAsset=function(value) {
    if(!value||/^(?:data:|blob:|https:\/\/)/.test(value))return value;
    const key=String(value).replace(/^\.\//,'');
    if(!assets[key])throw Error('缺少地图图标：'+key);
    return assets[key];
  };
  globalThis.__cbAssetSize=key=>manifest.assets[key]?.size||manifest.atlas.rects[key]?.slice(2);
  for(const [key,source] of styles) {
    const style=document.createElement('style');
    style.textContent=source.replace(/__WIKI_ASSET\(([^)]+)\)__/g,(_,asset)=>globalThis.__cbAsset(asset));
    document.head.append(style);
  }
  document.querySelectorAll('[data-wiki-asset]').forEach(img=>{img.src=globalThis.__cbAsset(img.dataset.wikiAsset);});
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==wikiOrigin||event.data?.channel!=='chunkbasenh-native-visibility')return;
    document.documentElement.dataset.chunkbaseHidden=event.data.visible===false?'true':'false';
    document.dispatchEvent(new Event('chunkbasevisibilitychange'));
  });
  window.addEventListener('pagehide',event=>{if(!event.persisted)owned.forEach(url=>URL.revokeObjectURL(url));});
}
