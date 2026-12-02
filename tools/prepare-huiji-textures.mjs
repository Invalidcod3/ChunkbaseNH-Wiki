import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resourceIconCatalog} from '../dist/assets/resources/catalog.js';
import {dimensions} from '../dist/engine/catalog.js';
const profile=JSON.parse(await readFile(new URL('../runtime/packs/resources/profile.json',import.meta.url)));
const registry=JSON.parse(await readFile(new URL('../runtime/packs/registry.json',import.meta.url)));
const ids=Object.fromEntries([...dimensions,...registry.packs.flatMap(p=>p.dimensions)].filter(d=>Number.isInteger(d.id)).map(d=>[d.key,d.id]));
const candidates={};
function add(file,title){if(file&&!candidates[file])candidates[file]=title;}
for(const [dimension,modes] of Object.entries(resourceIconCatalog))for(const [mode,entries] of Object.entries(modes))for(const [id,shapes] of Object.entries(entries)) {
  const dimensionRecord=profile.dimensions.find(d=>d.id===ids[dimension]);
  const name=mode==='ORES'?profile.ores[ids[dimension]+':'+id]?.name:dimensionRecord?.fluids.find(f=>f.display.id===id)?.display.name;
  if(!name)continue;
  const title='File:'+name.split(' & ')[0]+(mode==='ORES'?'矿石':'')+'.png';
  // Material item pages provide isometric block renders. They must never be
  // substituted for the flat terrain textures used by the Wiki ore layer.
  for(const [shape,file] of Object.entries(shapes)) {
    if(mode==='ORES'&&shape==='flat')continue;
    add('assets/resources/'+file+'.png',title);
  }
}
for(const [name,title] of Object.entries({ender_eye:'末影之眼',vanilla_spawner_dungeon:'刷怪箱',draconic_chaotic_core:'混沌核心',minecraft_iron_block:'铁块',minecraft_bricks:'砖块',minecraft_stonebrick_mossy:'苔石砖',gregtech_platinum_dust:'铂粉',gregtech_scheelite_dust:'白钨矿粉',gregtech_naquadah_dust_highlighted:'硅岩粉'}))add('assets/'+name+'.png','File:'+title+'.png');
await mkdir(new URL('../artifacts/huiji-source/',import.meta.url),{recursive:true});
await writeFile(new URL('../artifacts/huiji-source/texture-candidates.json',import.meta.url),JSON.stringify(candidates,null,2));
console.log(JSON.stringify([...new Set(Object.values(candidates))]));
