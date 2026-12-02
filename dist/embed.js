import {overworldMetadata} from './engine/overworld.js';
import {createMapTools} from './map-tools.js';
import {MapView} from './map.js';
import {MarkerRegionCache} from './engine/marker-cache.js';
import {ComputePool} from './engine/compute-pool.js';
import {readParallelism} from './gpu-settings.js';
import {dimensions,registerDimension,biomeRegistry,kinds,markerTypeKey} from './engine/catalog.js';
import {readRegistry,registerPackBiomes} from './engine/packs.js';
import {validateConfig} from './engine/config.js';
import {collectStructureView,collectStagedStructureView} from './engine/structure-query.js';
import {collectResourceView} from './engine/resource-query.js';
import {collectDungeonView,DUNGEON_KIND} from './engine/dungeon-query.js';
import {resourceName} from './resource-names.js';
import {createEmbedCatalog,resolveEmbedOptions,matchesEmbedMarker,excludedEmbedKinds,embedControlCatalog,embedGenerator} from './embed-options.js';
import {BiomeSelection} from './biome-selection.js';
import {createEmbedLegend} from './embed-legend.js';
import {markerAssets} from './marker-assets.js';
import {lazyMarkerImages} from './lazy-marker-images.js';
import {mapLink} from './map-link.js';
import {WikiWorkBudget} from './wiki-work-budget.js';
import {depositIcon} from './resource-icons.js';
import {fluidChunkAt,oreTerrainWarning} from './resource-view.js';
import {withWikiDeadline} from './wiki-deadline.js';

const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const parentOrigin=params.get('parentOrigin');
if(params.get('theme')==='wiki')document.documentElement.setAttribute('data-theme','wiki');
const send=(type,payload={})=>{if(parentOrigin)parent.postMessage({channel:'chunkbasenh-v1',type,...payload},parentOrigin);};
const budget=new WikiWorkBudget(send);
const legend=createEmbedLegend($('map-info'),name=>`./assets/${name}.png`);
let config,catalog,state,view,pool,controller,releaseTimer,visible=true,initialized=false,disposed=false,initializing=false;
let completedViewport=null,mapTools;
const markerCache=new MarkerRegionCache();
const baseOverworld=structuredClone(dimensions.find(d=>d.key==='overworld'));
let installedPacks=[],controlScope={fixed:[],filter:false,filterOptions:{}};
function modeCatalog(generator){
  return createEmbedCatalog(dimensions.map(d=>d.key==='overworld'?overworldMetadata(baseOverworld,installedPacks,generator):d),{...config,overworldGenerator:generator});
}
function status(message,error=false){$('notice').textContent=message;$('notice').hidden=!message;send('status',{message,error});}
function invalidate(){controller?.abort();controller=null;}
const request=async(action,query,options={})=>{
  const engine=pool,release=await budget.acquire(options.signal);
  try{
    if(!engine||engine!==pool||!visible)throw Error('CANCELLED');
    return await withWikiDeadline(()=>engine.request(action,{config,...query},options),()=>{
      if(engine!==pool)return;
      // Terminate first; releasing permits alone could leave hung CPU work alive.
      engine.close();pool=null;invalidate();view?.setSuspended(true);budget.clear();
      status('地图任务长时间未完成，已停止计算以释放资源；请重新载入地图。',true);
    });
  }
  finally{release();}
};
async function refresh(bounds){
  invalidate();if(!state||!visible||disposed||view.frozen)return;
  if(state.mode==='BIOME'){status('');return;} // Terrain tiles are sufficient; no structure/resource scans.
  const viewportKey=[bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ].join(',');
  // Reentering the article viewport doesn't change the map's world viewport.
  // Keep completed markers too, rather than flashing partial scan batches.
  if(completedViewport?.state===state&&completedViewport.key===viewportKey)return;
  completedViewport=null;
  const abort=new AbortController();controller=abort;
  const snapshot=state,isCancelled=()=>abort.signal.aborted||snapshot!==state;
  const selected=m=>matchesEmbedMarker(m,snapshot.poi,markerTypeKey);
  const selectedIds=new Set(snapshot.poi?snapshot.poi.split(','):[]);
  const excludedKinds=excludedEmbedKinds(snapshot.poi,Object.keys(kinds));
  const current=(action,q,options={})=>markerCache.request(request,action,q,{...options,signal:options.signal||abort.signal,priority:q.structureGroup==='seed'?0:1,viewportStructure:action==='predictStructures'});
  const retainPoints=(snapshot.mode==='STRUCTURE'?view.markers:view.resources).length>0;
  const query={seed:snapshot.seed,dimension:snapshot.dimension,bounds,mode:snapshot.mode,excludedKinds};
  let nextUpdate=0;
  const onBatch=(items,p,complete=false)=>{
    if(isCancelled())return;
    const now=Date.now();
    if(!complete&&p.scanned!==1&&p.scanned!==p.total&&!p.truncated&&now<nextUpdate)return;
    nextUpdate=now+16;
    if(complete||!retainPoints){
      if(snapshot.mode==='STRUCTURE')view.markers=items.map(m=>({...m,color:kinds[markerTypeKey(m)]?.color}));
      else view.resources=items;
    }
    view.dirty=true;status(`正在计算 ${p.scanned}/${p.total} 区域…`);
  };
  status('正在计算地图…');
  try{
    let result;
    if(snapshot.mode!=='STRUCTURE'){
      result=await collectResourceView(current,{...query,includeTerrainStatus:snapshot.mode==='ORES'},{limit:5000,centreFirst:true,isCancelled,onBatch,select:items=>items.filter(r=>!selectedIds.size||selectedIds.has(r.id))});
      if(result.available===false)throw Error('当前环境未提供此资源图层');
    }else{
      const dungeons=snapshot.dimension==='overworld'&&(!selectedIds.size||selectedIds.has(DUNGEON_KIND));
      const staged=snapshot.dimension==='overworld'&&['rwg2-smooth','rwg2-smooth-291'].includes(snapshot.overworldGenerator);
      const near=staged&&view.step()<8;
      // Granted terrain work must run to completion before the parent can
      // grant a queued seed scan, even on a page with a single shared slot.
      const release=staged&&!near&&!budget.enabled?pool.holdRefinement(abort.signal):()=>{};
      const collect=staged?collectStagedStructureView:collectStructureView;
      result=await collect(current,{...query,excludedKinds:[...excludedKinds,DUNGEON_KIND]},
        {limit:5000,signal:abort.signal,concurrency:4,onQuickComplete:release,
          ...(near?{firstRegionOnly:true,batchSize:256}:{}),
          centreFirst:true,isCancelled,onBatch,select:items=>items.filter(selected)});
      if(dungeons&&!result.truncated){
        const landmarks=result.items;
        const extra=await collectDungeonView(current,{...query,excludedKinds:excludedKinds.filter(k=>k!==DUNGEON_KIND)},
          {limit:Math.max(1,5000-landmarks.length),isCancelled,onBatch:(items,p)=>onBatch([...landmarks,...items],p)});
        result={items:[...landmarks,...extra.items],truncated:extra.truncated};
      }
    }
    if(isCancelled())return;
    onBatch(result.items,{scanned:1,total:1},true);
    completedViewport={state:snapshot,key:viewportKey};
    status(result.terrainFallback?oreTerrainWarning(result.terrainFallback):result.truncated?'已显示 5,000 个位置，请放大查看局部完整结果':result.items.length?'': '当前视野没有匹配的位置；可拖动或缩小地图');
    send('result',{count:result.items.length,truncated:result.truncated});
  }catch(error){if(!isCancelled()&&error.message!=='CANCELLED')status(error.message,true);}
}
function reportState(){if(!state||!view)return;const current={...state,grid:!!view.grid,x:Math.round(view.x),z:Math.round(view.z),zoom:2**(-view.level/8)};legend.update(current,catalog);send('state',{state:current,url:mapLink(new URL('./index.html',import.meta.url),current)});}
function apply(input){
  if(controlScope.fixed.includes('worldgen'))input={...input,worldgen:controlScope.filterOptions.worldgen};
  const generator=embedGenerator(input);
  const nextCatalog=modeCatalog(generator);
  const next=resolveEmbedOptions(input,nextCatalog); // Validate before altering an existing map.
  const sameMode=state?.overworldGenerator===next.overworldGenerator;
  const sameWorld=state?.seed===next.seed&&state?.dimension===next.dimension&&sameMode;
  const controls=embedControlCatalog(input,nextCatalog,controlScope.fixed,controlScope.filter,controlScope.filterOptions);
  catalog=nextCatalog;config={...config,overworldGenerator:generator};
  const d=dimensions.find(d=>d.key==='overworld');
  for(const key of Object.keys(d))delete d[key];
  Object.assign(d,overworldMetadata(baseOverworld,installedPacks,generator));
  view.mapTools?.reset();
  invalidate();if(!sameWorld){pool?.reset();markerCache.clear();}state=next;
  view.markerMode=next.mode==='BIOME'?'STRUCTURE':next.mode;view.showStructures=next.mode!=='BIOME';
  view.filtered=new Set();view.resourceFilter={id:next.poi,minimum:0};
  view.biomeSelection=new BiomeSelection({enabled:next.mode==='BIOME'&&!!next.poi,exceptions:next.mode==='BIOME'?next.biomeKeys:[]});
  view.recolorTiles();
  view.grid=input.grid!==false;
  view.showBiomes=catalog.find(d=>d.key===next.dimension).biomes;
  view.x=next.x;view.z=next.z;view.level=next.level;view.scale=view.targetScale=next.scale;
  showDetail(null);
  if(sameWorld){view.markers=[];view.resources=[];view.selected=null;view.changed();}
  else view.setWorld(next.seed,next.dimension);
  if(!sameMode)send('catalog',controls);
  reportState();
  if(visible&&!pool)setVisible(true);
}
function releaseEngine(){
  clearTimeout(releaseTimer);pool?.close();pool=null;budget.clear();
  // A cold offscreen map keeps its displayed viewport, not every visited region.
  // Visible maps still benefit from the full cache; the 15-second warm period
  // avoids repeatedly discarding work while readers scroll around the article.
  markerCache.clear();
}
function setVisible(value,retain=false){
  visible=!!value;if(!view)return;
  clearTimeout(releaseTimer);
  if(!visible){mapTools?.reset();invalidate();view.setSuspended(true);pool?.setPaused(true);
    if(retain)releaseTimer=setTimeout(releaseEngine,15000);else releaseEngine();
  }
  else if(!disposed&&state){
    if(!pool){
      pool=new ComputePool(undefined,{getRegistry:()=>installedPacks});
      // The parent still grants at most two jobs across all visible embeds.
      pool.setParallelism(readParallelism());
    }
    pool.setPaused(false);view.setSuspended(false);
  }
}
async function initialize(input,fixed=[],filter=false,filterOptions={}){
  if(initialized||initializing)return;initializing=true;
  try{
    const startup=new AbortController();
    const packs=await withWikiDeadline(async()=>{
      const response=await fetch(new URL('./environment.json',import.meta.url),{signal:startup.signal});
      if(!response.ok)throw Error('未安装完整运行时，请先构建 Wiki 静态资源');
      config=validateConfig(await response.json());
      return readRegistry({signal:startup.signal});
    },()=>startup.abort());
    installedPacks=packs;controlScope={fixed,filter,filterOptions};
    for(const pack of packs){
      const registered=registerPackBiomes(pack);
      for(const entry of pack.dimensions){
        const d=registerDimension(entry);d.map||=entry.capabilities.includes('biomes');
        d.structures||=entry.capabilities.includes('structures');d.resources||=entry.capabilities.includes('resources');
        if(entry.resourceModes)d.resourceModes=entry.resourceModes;
        if(entry.resourceOptions)d.resourceOptions=entry.resourceOptions;
        if(entry.structureKinds)d.structureKinds=[...new Set([...(d.structureKinds||[]),...entry.structureKinds])];
        if(entry.biomePreview)d.biomePreview=entry.biomePreview;
        if(entry.uniformBiome)d.uniformBiome=entry.uniformBiome;
        if(entry.capabilities.includes('biomes')&&registered.length){
          const scoped=registered.filter(b=>b.legacy?.some(a=>a.dimension===d.key));
          d.biomeKeys=(scoped.length?scoped:registered).map(b=>b.key);
        }
      }
    }
    if(disposed)return;
    catalog=modeCatalog(embedGenerator(input));
    // Aliases are for validation inside this frame, not for every Wiki dropdown.
    send('catalog',embedControlCatalog(input,catalog,fixed,filter,filterOptions));
    view=new MapView($('map-canvas'),{request,frameOnDemand:true,preserveFrameOnSuspend:true,previewPolicy:key=>dimensions.find(d=>d.key===key)?.biomePreview!=='direct',
      refinementPolicy:(key,step)=>key==='overworld'&&['rwg2-smooth','rwg2-smooth-291'].includes(config.overworldGenerator)&&step>=8,
      onViewport:refresh,onViewportChange:()=>{mapTools?.position();invalidate();updateBiomeLabel();clearTimeout(reportState.timer);reportState.timer=setTimeout(reportState,180);},
      onMove:(point,biome)=>{hoverPosition=view.screen(point.x,point.z);$('coordinates').textContent=`X: ${Math.floor(point.x)} · Z: ${Math.floor(point.z)}`;updateBiomeLabel(biome);},
      onSelect:showDetail,onContextMenu:(x,y)=>mapTools.open(x,y),
      onFreezeChange:()=>{invalidate();mapTools?.close();status('');},
      onMapProgress:progress=>{pool?.setMapLoading(progress.remaining>0);updateBiomeLabel();if(selectedPoint&&!selectedMarker)showDetail(null,selectedPoint);if(progress.failed)status('部分底图计算失败，请重新载入',true);},
      onError:error=>{if(error.message!=='CANCELLED')status(error.message,true);}});
    view.setSuspended(true);view.x=view.z=0;view.inertia=false;view.tileConcurrency=2;
    view.images=lazyMarkerImages(markerAssets,()=>{if(!disposed)view.dirty=true;});
    mapTools=createMapTools(view,{request,getWorld:()=>({seed:state.seed,dimension:state.dimension,config}),
      getLanguage:()=>'zh',markerName:markerTitle,markerIcon:pointIcon,
      biomeAt:p=>view.showBiomes&&biomeRegistry.at(view.biomeAt(p.x,p.z)),
      copy:copyPointText,hideDetail:()=>showDetail(null),
      reload:()=>{mapTools.reset();invalidate();markerCache.clear();completedViewport=null;pool?.reset();
        view.setWorld(state.seed,state.dimension);setVisible(true);},
    });
    view.mapTools=mapTools;
    initialized=true;apply(input);setVisible(visible);
  }catch(error){status(error.message,true);}finally{initializing=false;}
}
function destroy(){disposed=true;mapTools?.destroy();invalidate();clearTimeout(reportState.timer);view?.destroy();releaseEngine();}
let hoverPosition=null;
function updateBiomeLabel(biome){
  if(!view)return;
  const point=hoverPosition?view.world(hoverPosition.x,hoverPosition.y):view;
  const entry=biomeRegistry.at(biome??view.biomeAt(point.x,point.z));
  const text='生物群系：'+(view.showBiomes?(entry?.zh||entry?.en||'加载中…'):'无底图数据');
  if($('biome-name').textContent!==text)$('biome-name').textContent=text;
}
$('map-canvas').onpointerleave=()=>{hoverPosition=null;updateBiomeLabel();};
let selectedPoint=null,selectedMarker=null;
function markerTitle(marker){return kinds[markerTypeKey(marker)]?.zh||resourceName(marker);}
function pointIcon(marker){
  const asset=markerAssets[`${marker.kind}:${marker.subtype}`]||markerAssets[marker.subtype]||markerAssets[markerTypeKey(marker)]||markerAssets[marker.kind];
  return asset?`./assets/${asset}.png`:depositIcon(state.dimension,marker);
}
async function copyPointText(text){
  try{await navigator.clipboard.writeText(text);send('status',{message:'已复制 '+text});}
  catch{status('请手动复制：'+text);}
}
function showDetail(marker,point){
  if(marker||point)view.mapTools?.close();
  selectedMarker=marker;
  const fluidChunk=fluidChunkAt(marker,point);
  selectedPoint=fluidChunk||marker||(point?{x:Math.floor(point.x),z:Math.floor(point.z)}:null);
  $('detail').hidden=!selectedPoint;if(!selectedPoint)return;
  const title=marker?markerTitle(marker):'地图坐标';
  const lines=[`${title} [${selectedPoint.x}, ${selectedPoint.z}]${marker?.y!==undefined?' · Y: '+marker.y:''}`];
  if(marker?.kind==='ORE_VEIN'&&Number.isInteger(marker.minY))lines.push(`配置高度 Y ${marker.minY}–${marker.maxY}`);
  if(Number.isInteger(marker?.candidateMinY))lines.push(`候选矿层 Y ${marker.candidateMinY}–${marker.candidateMaxY}`);
  if(fluidChunk)lines.push(`初始产量：${fluidChunk.amount} L/Op`);
  if(!marker){
    const biome=view.showBiomes?biomeRegistry.at(view.biomeAt(selectedPoint.x,selectedPoint.z)):null;
    lines.push(biome?`${biome.zh||biome.en} · ${biome.key}`:view.showBiomes?'生物群系：加载中…':'无生物群系底图数据');
  }
  if(state.dimension==='nether')lines.push(`对应主世界 [${selectedPoint.x*8}, ${selectedPoint.z*8}]`);
  $('detail-text').textContent=lines.join('\n');
  const src=marker && pointIcon(marker);
  $('detail-icon').hidden=!src;if(src)$('detail-icon').src=src;
}
$('zoom-in').onclick=()=>view?.zoom(-1);
$('zoom-out').onclick=()=>view?.zoom(1);
$('home').onclick=()=>view?.goto(0,0);
$('detail-menu').onclick=()=>{
  if(!selectedPoint)return;
  const p=view.screen(selectedPoint.x,selectedPoint.z),rect=view.canvas.getBoundingClientRect();
  mapTools.open(rect.left+p.x,rect.top+p.y);
};
$('detail-close').onclick=()=>{if(view){view.selected=null;view.dirty=true;}showDetail(null);};
$('detail-copy').onclick=async()=>{
  if(!selectedPoint)return;
  try{await navigator.clipboard.writeText(`${selectedPoint.x} ~ ${selectedPoint.z}`);send('status',{message:'点位坐标已复制'});}
  catch{send('status',{message:'无法复制，请手动复制详情中的坐标',error:true});}
};
window.addEventListener('message',({source,origin,data})=>{
  if(source!==parent||origin!==parentOrigin||data?.channel!=='chunkbasenh-v1'||disposed)return;
  try{
    if(data.type==='init'){budget.enabled=data.budget===true;void initialize(data.options,data.fixed,data.filter===true,data.filterOptions);}
    else if(data.type==='grant'||data.type==='deny')budget.receive(data.type,data.id);
    else if(data.type==='apply'&&initialized)apply(data.options);
    else if(data.type==='visibility')setVisible(data.visible,data.retain);
    else if(data.type==='releaseEngine'&&!visible)releaseEngine();
    else if(data.type==='zoom'&&view){view.zoom(data.delta);reportState();}
    else if(data.type==='grid'&&view){view.grid=data.visible===true;view.dirty=true;reportState();}
    else if(data.type==='navigate'&&view){
      if(!Number.isSafeInteger(data.x)||!Number.isSafeInteger(data.z)||Math.abs(data.x)>29999000||Math.abs(data.z)>29999000)throw Error('坐标超出有效范围');
      view.goto(data.x,data.z);reportState();
    }
    else if(data.type==='destroy')destroy();
  }catch(error){status(error.message,true);}
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')send('release');});
let restoreVisible=false;
window.addEventListener('pagehide',event=>{if(event.persisted){restoreVisible=visible;setVisible(false);}else destroy();});
window.addEventListener('pageshow',event=>{if(event.persisted&&!disposed){setVisible(restoreVisible);reportState();}});
if(parentOrigin&&parent!==self)send('ready');
else status('请从 Wiki 模板打开此嵌入地图。');
