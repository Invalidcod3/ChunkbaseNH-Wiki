import {resolveEmbedOptions,excludedEmbedKinds} from './embed-options.js';
import {BiomeSelection} from './biome-selection.js';
export const mapStateKeys=['seed','dim','layer','poi','x','z','zoom','overworldGenerator'];
export function mapLink(base,state) {
  const url=new URL(base);url.search='';url.hash='';url.searchParams.set('map','1');
  for(const key of mapStateKeys)if(state[key]!==undefined)url.searchParams.set(key,String(state[key]));
  return url.href;
}
export function readMapLink(href,catalog) {
  const params=new URL(href).searchParams;
  if(!params.has('map'))return null;
  if(params.get('map')!=='1')throw Error('不支持的地图链接版本');
  const input=Object.fromEntries([...mapStateKeys,'coords','worldgen'].filter(key=>params.has(key)).map(key=>[key,params.get(key)]));
  return resolveEmbedOptions(input,typeof catalog==='function'?catalog(input):catalog);
}
export function applyLinkedView(view,state,kindIds) {
  Object.assign(view,{markerMode:state.mode==='BIOME'?'STRUCTURE':state.mode,x:state.x,z:state.z,level:state.level,scale:state.scale,targetScale:state.scale,showStructures:state.mode!=='BIOME'});
  view.biomeSelection=new BiomeSelection({enabled:state.mode==='BIOME'&&!!state.poi,exceptions:state.mode==='BIOME'?(state.biomeKeys||state.poi.split(',').filter(Boolean)):[]});
  view.recolorTiles?.();
  view.filtered=new Set(state.mode==='STRUCTURE'?excludedEmbedKinds(state.poi,kindIds):[]);
  view.resourceFilter={id:state.mode==='STRUCTURE'?'':state.poi,minimum:0,text:'',minY:0,maxY:255};
}
