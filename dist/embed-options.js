import {overworldGenerator} from './engine/overworld.js';
import {parseSeed} from './engine/random.js';
import {kinds, roguelikeTypes, biomeRegistry} from './engine/catalog.js';
import {dimensionBiomes} from './biome-selection.js';
import {createBiomeSearch} from './biome-search.js';
import {resourceName} from './resource-names.js';
import {dimensionIcon} from './dimension-icons.js';

const nativeKinds = {
  overworld:['WORLD_SPAWN','STRONGHOLD','MINESHAFT','VILLAGE','LOOTGAMES_DUNGEON','TINKERS_SLIME_ISLAND','AE2_METEORITE'],
  nether:['NETHER_FORTRESS','TINKERS_NETHER_SLIME_ISLAND','AUTOMAGY_NETHER_SPIRE'],
  end:['HEE_BIOME_ISLAND','HEE_DUNGEON_TOWER','DRACONIC_CHAOS_ISLAND','END_NAQUADAH_ASTEROID','END_SCHEELITE_ASTEROID','END_PLATINUM_ASTEROID'],
  moon:['MOON_VILLAGE','MOON_DUNGEON'],mars:['MARS_DUNGEON','MARS_CAVERN'],
  ceres:['CERES_DUNGEON'],io:['IO_DUNGEON'],enceladus:['ENCELADUS_DUNGEON'],proteus:['PROTEUS_DUNGEON'],pluto:['PLUTO_DUNGEON'],
};
const aliases = {AE2_METEORITE:['AE2陨石','陨石'],VILLAGE:['村庄'],DRACONIC_CHAOS_ISLAND:['混沌岛屿']};
const normalize = value => String(value).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
export const layers = {structure:'STRUCTURE',ore:'ORES',fluid:'FLUID',biome:'BIOME'};
export function embedGenerator(input={}) {
  const value=String(input.worldgen??'').trim().toLowerCase();
  if(!value)return overworldGenerator(input);
  const modes = {rwg2:'rwg2-smooth', 'rwg2-291':'rwg2-smooth-291', rwg:'rwg-alpha'};
  if(!Object.hasOwn(modes,value))throw Error('worldgen 仅支持 rwg2-291、rwg2 或 rwg');
  return modes[value];
}
export function createEmbedCatalog(dimensions, config) {
  return dimensions.filter(d=>d.map||d.structures||d.resources).map(d=>{
    const structureIds = new Set([...(nativeKinds[d.key]||[]),...(d.structureKinds||[])]);
    if(structureIds.has('ROGUELIKE_DUNGEON'))for(const t of roguelikeTypes)structureIds.add(t.key);
    const structure = [...structureIds].map(id=>({id,label:kinds[id]?.zh||id,aliases:[id,kinds[id]?.zh,kinds[id]?.en,...(aliases[id]||[])].filter(Boolean)}));
    const resources = mode => (d.resourceOptions?.[mode]||[]).map(o=>({id:o.id,label:resourceName(o,'zh'),color:o.color,aliases:[o.id,o.name,resourceName(o,'zh'),resourceName(o,'en')].filter(Boolean)}));
    const biome=d.map?createBiomeSearch(dimensionBiomes(d,biomeRegistry.indices),d.key,embedGenerator(config)).search('').candidates.map(b=>({
      id:b.id,label:b.zh||b.en,color:b.color,kind:b.kind,keys:b.keys,
      aliases:[b.id,b.zh,b.en,...(b.aliases||[])].filter(Boolean),search:b.search,
      ...(b.kind==='crop'?{gardens:b.gardens,via:b.via}:{}),
    })):[];
    return {id:config.dimensionIds?.[d.key]??d.id,key:d.key,label:d.zh,icon:dimensionIcon(d.key),biomes:!!d.map,
      options:{structure,ore:resources('ORES'),fluid:resources('FLUID'),biome},
      layers:['structure',...(d.resourceModes?.includes('ORES')?['ore']:[]),...(d.resourceModes?.includes('FLUID')?['fluid']:[]),...(biome.length?['biome']:[])]};
  });
}
export function resolveEmbedOptions(input, catalog) {
  const coords=String(input.coords??'').trim();
  if(coords){
    const axes=coords.split(/[,，]/).map(value=>value.trim());
    if(axes.length!==2||axes.some(value=>!/^-?\d+$/.test(value)))throw Error('coords 必须为 x,z 两个整数');
    input={...input,x:axes[0],z:axes[1]};
  }
  const rawDim=String(input.dim??'0').trim();
  if(!/^-?\d+$/.test(rawDim)||!Number.isSafeInteger(Number(rawDim)))throw Error('dim 必须是数字维度 ID');
  const found=catalog.filter(d=>d.id===Number(rawDim));
  if(found.length!==1)throw Error('当前环境中不存在唯一的维度 ID：'+rawDim);
  const dimension=found[0];
  const rawLayer=String(input.layer??'structure').trim().toLowerCase();
  const layer=({structures:'structure',ores:'ore',fluids:'fluid',biomes:'biome',结构:'structure',矿脉:'ore',流体:'fluid',生物群系:'biome'})[rawLayer]||rawLayer;
  if(!Object.hasOwn(layers,layer))throw Error('layer 仅支持 structure、ore、fluid、biome');
  if(!dimension.layers.includes(layer))throw Error('该维度未配置此资源图层');
  const zoom=Number(input.zoom??1);
  if(!Number.isFinite(zoom)||zoom<0.125||zoom>32)throw Error('zoom 必须在 0.125 到 32 倍之间');
  const poiText=String(input.poi??'').trim();
  const options=dimension.options[layer];
  const requested=poiText?poiText.split(/[,，]/).map(s=>s.trim()):[];
  if(requested.length>32||poiText.length>2048)throw Error('POI 最多支持 32 项');
  const selected=requested.map(token=>{
    if(!token)throw Error('POI 列表不能包含空项');
    // IDs take precedence over display names, including case-insensitive IDs.
    const exact=options.find(o=>o.id===token);
    const ids=options.filter(o=>o.id.toLowerCase()===token.toLowerCase());
    const matches=exact?[exact]:ids.length?ids:options.filter(o=>o.aliases.some(a=>normalize(a)===normalize(token)));
    if(matches.length!==1)throw Error(matches.length>1?'POI 名称不唯一，请使用稳定 ID：'+token:'该维度和图层没有 POI：'+token);
    return matches[0];
  });
  const coordinate = key => {
    const value=Number(input[key]??0);
    if(!Number.isSafeInteger(value)||Math.abs(value)>29999000)throw Error(key+' 坐标必须是 ±29,999,000 内的整数');
    return value;
  };
  return {overworldGenerator:embedGenerator(input),dim:dimension.id,dimension:dimension.key,layer,mode:layers[layer],poi:[...new Set(selected.map(p=>p.id))].join(','),
    ...(layer==='biome'?{biomeKeys:[...new Set(selected.flatMap(p=>p.keys||[p.id]))]}:{}),
    zoom,scale:0.25*zoom,level:-8*Math.log2(zoom),seed:parseSeed(input.seed??'0'),x:coordinate('x'),z:coordinate('z')};
}
export function matchesEmbedMarker(marker, poi, markerTypeKey) {
  return !poi||poi.split(',').some(id=>markerTypeKey(marker)===id||marker.kind===id);
}
export function embedControlCatalog(input,catalog,fixed=[],filter=false,filterOptions={}){
  const initial=resolveEmbedOptions(input,catalog),locked=new Set(fixed);
  const poiScope=filter&&filterOptions.poi?resolveEmbedOptions({...input,...filterOptions},catalog).poi:'';
  const selected=poiScope?poiScope.split(','):null;
  const fixedPoi=locked.has('poi')&&!filter?initial.poi.split(',').filter(Boolean):null;
  const controls=catalog.filter(d=>!locked.has('dim')||d.id===initial.dim).map(d=>({id:d.id,label:d.label,icon:d.icon,
    layers:d.layers.filter(layer=>(!locked.has('layer')||layer===initial.layer)&&
      (!fixedPoi||fixedPoi.every(id=>d.options[layer].some(p=>p.id===id)))),
    options:Object.fromEntries(Object.entries(d.options).map(([layer,items])=>{
      const available=locked.has('poi')&&!filter?[]:selected?selected.map(id=>items.find(p=>p.id===id)).filter(Boolean):items;
      return [layer,available.map(({id,label,kind,keys,aliases,via})=>({id,label,
        ...(layer==='biome'?{kind,count:keys?.length||1,aliases,...(via?{via}:{})}:{}),
      }))];
    }))})).map(d=>({...d,layers:selected?d.layers.filter(layer=>d.options[layer]?.length):d.layers})).filter(d=>d.layers.length);
  return {catalog:controls,poiScope};
}
export function excludedEmbedKinds(poi,kindIds){
  const selected=poi?poi.split(','):[];
  const parent=kind=>['RWG2_LAVA_CAVE_GAME','RWG2_RIVER_CHAMBER_GAME','LOOTGAMES_DUNGEON_NORMAL'].includes(kind)?'LOOTGAMES_DUNGEON':null;
  return selected.length?kindIds.filter(kind=>!selected.some(id=>kind===id||parent(id)===kind||parent(kind)===id||id.startsWith(kind+'_')||kind.startsWith(id+'_'))):[];
}
