// Generate documentation from the same catalog and validation used by the map.
// Pass a deployed source registry, environment file, and output section path.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {dimensions, registerDimension, biomeRegistry} from '../dist/engine/catalog.js';
import {registerPackBiomes} from '../dist/engine/packs.js';
import {overworldMetadata} from '../dist/engine/overworld.js';
import {createEmbedCatalog, resolveEmbedOptions} from '../dist/embed-options.js';
import {vegetation} from '../dist/data/vegetation-catalog.js';
import {harvestcraftCrops} from '../dist/data/harvestcraft-crops.js';

const [registryFile, environmentFile, outputFile] = process.argv.slice(2);
if (!registryFile || !environmentFile || !outputFile) {
  throw Error('Usage: node tools/build-biome-poi-reference.mjs registry.json environment.json section.wikitext');
}
const packs = JSON.parse(await readFile(registryFile, 'utf8')).packs;
const config = JSON.parse(await readFile(environmentFile, 'utf8'));
const base = structuredClone(dimensions.find(d => d.key === 'overworld'));
// Match embed.js initialization, including shared catalogs and uniform biomes.
for (const pack of packs) {
  const registered = registerPackBiomes(pack);
  for (const entry of pack.dimensions) {
    const d = registerDimension(entry);
    d.map ||= entry.capabilities.includes('biomes');
    d.structures ||= entry.capabilities.includes('structures');
    d.resources ||= entry.capabilities.includes('resources');
    for (const key of ['resourceModes', 'resourceOptions', 'biomePreview', 'uniformBiome']) {
      if (entry[key]) d[key] = entry[key];
    }
    if (entry.structureKinds) d.structureKinds = [...new Set([...(d.structureKinds || []), ...entry.structureKinds])];
    if (entry.capabilities.includes('biomes') && registered.length) {
      const scoped = registered.filter(b => b.legacy?.some(a => a.dimension === d.key));
      d.biomeKeys = (scoped.length ? scoped : registered).map(b => b.key);
    }
  }
}

const records = new Map(), catalogs = new Map();
let validatedInputs = 0;
for (const [worldgen, generator] of [['rwg2', 'rwg2-smooth'], ['rwg', 'rwg-alpha']]) {
  const catalog = createEmbedCatalog(dimensions.map(d => d.key === 'overworld'
    ? overworldMetadata(base, packs, generator) : d), {...config, overworldGenerator:generator});
  catalogs.set(worldgen, catalog);
  for (const d of catalog) for (const entry of d.options.biome) {
    const state = resolveEmbedOptions({dim:d.id, worldgen, layer:'biome', poi:entry.id}, catalog);
    assert.equal(state.poi, entry.id);
    assert.ok(state.biomeKeys.length);
    validatedInputs++;
    let record = records.get(entry.id);
    if (!record) {
      record = {...entry, scopes:[]};
      records.set(entry.id, record);
    }
    assert.equal(record.kind, entry.kind);
    record.scopes.push({dim:d.id, name:d.label, worldgen, count:state.biomeKeys.length});
  }
}

const plants = new Map(vegetation.map(v => [v.id, v]));
const crops = new Map(harvestcraftCrops.map(v => [v.id, v]));
const rows = [...records.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
const biomes = rows.filter(r => r.kind === 'biome');
const plantRows = rows.filter(r => r.kind === 'vegetation');
const cropRows = rows.filter(r => r.kind === 'crop');
for (const record of cropRows) {
  for (const scope of record.scopes) {
    const catalog = catalogs.get(scope.worldgen);
    const expected = resolveEmbedOptions({dim:scope.dim, worldgen:scope.worldgen, layer:'biome', poi:record.id}, catalog);
    for (const alias of crops.get(record.id).aliases.filter(a => a.startsWith('harvestcraft:'))) {
      const actual = resolveEmbedOptions({dim:scope.dim, worldgen:scope.worldgen, layer:'biome', poi:alias}, catalog);
      assert.deepEqual(actual, expected);
      validatedInputs++;
    }
  }
}

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('|', '&#124;').replaceAll('[', '&#91;').replaceAll(']', '&#93;');
const code = s => '<code>' + esc(s) + '</code>';
const table = (id, headers, body) => '{| id="' + id + '" class="wikitable sortable mw-collapsible mw-collapsed" style="width:100%"\n! '
  + headers.join(' !! ') + '\n' + body.map(row => '|-\n| ' + row.join(' || ')).join('\n') + '\n|}\n';
const dimensionIds = record => [...new Set(record.scopes.map(s => s.dim))].join('、');
const modeLabel = values => ['rwg2', 'rwg'].filter(v => values.includes(v)).map(code).join(' / ');
function scopeLabel(record) {
  const grouped = new Map();
  for (const scope of record.scopes) {
    if (!grouped.has(scope.dim)) grouped.set(scope.dim, {name:scope.name, modes:[]});
    grouped.get(scope.dim).modes.push(scope.worldgen);
  }
  return [...grouped].map(([dim, entry]) => esc(entry.name) + '（' + dim + '）'
    + (dim === 0 ? '：' + modeLabel(entry.modes) : '')).join('<br>');
}
const biomeGroups = [
  ['主世界：RWG2 Smooth（worldgen=rwg2）', 'chunkbasenh-biome-rwg2', biomes.filter(r => r.scopes.some(s => s.dim === 0 && s.worldgen === 'rwg2'))],
  ['主世界：RWG-Alpha（worldgen=rwg）', 'chunkbasenh-biome-rwg', biomes.filter(r => r.scopes.some(s => s.dim === 0 && s.worldgen === 'rwg'))],
  ['其他维度', 'chunkbasenh-biome-dimensions', biomes.filter(r => r.scopes.every(s => s.dim !== 0))],
];
assert.equal(new Set(biomeGroups.flatMap(g => g[2].map(r => r.id))).size, biomes.length);
let text = '<!-- ChunkbaseNH biome reference begin -->\n\n';
text += '=== 生物群系（layer=biome）ID 速查表 ===\n\n';
text += '以下列出当前部署目录中全部 ' + biomes.length + ' 个可查询的生物群系 ID。各表沿用矿脉、流体速查表的排序与默认折叠形式，点击“展开”查看。名称沿用地图目录，未有中文译名的条目保留英文。\n\n';
text += '* 将完整 ID 填入 ' + code('poi') + '，并设置 ' + code('layer=biome') + '；这里的 ID 是地图筛选标识，不是游戏中的数字群系 ID。\n';
text += '* 主世界的 RWG2 与 RWG 使用不同的群系 ID，请搭配表中对应的 ' + code('worldgen') + '。其他维度无需填写此参数。\n';
text += '* “可查询维度”表示当前筛选目录接受该 ID 的维度。部分维度共用群系目录；可输入某个 ID 不代表该维度一定生成该群系，实际高亮结果仍取决于维度与种子。\n\n';
text += '<pre>{{ChunkbaseNH|dim=0|worldgen=rwg2|layer=biome|poi=rwg2:bamboo_forest_43,rwg2:woodland_121|filter=true}}</pre>\n\n';
for (const [label, id, entries] of biomeGroups) {
  text += '==== ' + label + ' ====\n\n共 ' + entries.length + ' 项。\n\n';
  text += table(id, ['POI ID', '地图名称', '可查询维度（dim）', '主世界生成模式（worldgen）'], entries.map(r => [
    code(r.id), esc(biomeRegistry.get(r.id).zh === biomeRegistry.get(r.id).en ? biomeRegistry.get(r.id).en
      : biomeRegistry.get(r.id).zh + ' / ' + biomeRegistry.get(r.id).en), dimensionIds(r),
    r.scopes.some(s => s.dim === 0) ? modeLabel(r.scopes.filter(s => s.dim === 0).map(s => s.worldgen)) : '不适用',
  ])) + '\n';
}

text += '=== 植被（layer=biome）ID 速查表 ===\n\n';
text += '以下列出当前可查询的全部 ' + plantRows.length + ' 种植被，分为花卉、树木、菜园和果树。输入 ID 后高亮符合生成条件的生物群系，不定位单株植物，也不保证每处群系都有该植物。\n\n';
text += '植被 ID 是筛选目录中的完整标识，部分含末尾的数据值（例如 ' + code('minecraft:flower:0') + '），请完整复制。多项以英文逗号分隔；可与生物群系 ID、下方的作物 ID 混用，最多 32 项。\n\n';
text += '<pre>{{ChunkbaseNH|dim=0|worldgen=rwg2|layer=biome|poi=ic2:rubber,harvestcraft:watergarden|filter=true}}</pre>\n\n';
const categories = [['Flowers', '花卉', 'flowers'], ['Trees', '树木', 'trees'], ['Gardens', '菜园', 'gardens'], ['Fruit trees', '果树', 'fruit-trees']];
for (const [category, label, id] of categories) {
  const entries = plantRows.filter(r => plants.get(r.id).category === category);
  text += '==== ' + label + ' ====\n\n共 ' + entries.length + ' 项。\n\n';
  text += table('chunkbasenh-vegetation-' + id, ['植被 ID', '中文名称', 'English name', '模组', '可查询维度 / 主世界生成模式'], entries.map(r => {
    const v = plants.get(r.id);
    return [code(r.id), esc(v.zhName), esc(v.name), esc(v.mod), scopeLabel(r)];
  })) + '\n';
}

text += '=== 潘马斯作物（layer=biome）ID 速查表 ===\n\n';
text += '以下列出全部 ' + cropRows.length + ' 种可查询作物，同时列出对应的种子与作物方块 ID。输入任一兼容 ID 都会自动匹配能产出该作物的菜园，并高亮这些菜园对应的生物群系。此表覆盖当前菜园掉落表中的植物产物；果树请查上方“果树”表。\n\n';
text += '<pre>{{ChunkbaseNH|dim=0|worldgen=rwg2|layer=biome|poi=harvestcraft:tomatoItem|filter=true}}</pre>\n';
text += '例如 ' + code('harvestcraft:tomatoseedItem') + '、' + code('harvestcraft:pamtomatoCrop') + ' 与 ' + code('harvestcraft:tomatoItem') + ' 的筛选结果相同，均来自茎秆菜园。\n\n';
text += table('chunkbasenh-crop-ids', ['作物 ID', '中文 / English name', '种子 / 作物方块 ID（兼容）', '对应菜园', '可查询维度 / 主世界生成模式'], cropRows.map(r => {
  const crop = crops.get(r.id);
  return [code(r.id), esc(crop.zhName) + '<br>' + esc(crop.name),
    crop.aliases.filter(a => a.startsWith('harvestcraft:')).map(code).join('<br>') || '—',
    crop.gardens.map(id => esc(plants.get(id).zhName) + '<br>' + code(id)).join('<br>'), scopeLabel(r)];
})) + '\n';
text += '<!-- ChunkbaseNH biome reference end -->\n';

const counts = {biomes:biomes.length, vegetation:plantRows.length, crops:cropRows.length,
  cropRegistryIds:cropRows.reduce((n, r) => n + 1 + crops.get(r.id).aliases.filter(a => a.startsWith('harvestcraft:')).length, 0),
  categories:Object.fromEntries(categories.map(([category, label]) => [label, plantRows.filter(r => plants.get(r.id).category === category).length])),
  validatedInputs, tables:biomeGroups.length + categories.length + 1};
await mkdir(path.dirname(outputFile), {recursive:true});
await writeFile(outputFile, text);
await writeFile(outputFile + '.json', JSON.stringify({counts, registryFile, environmentFile, records:rows}, null, 2) + '\n');
console.log(JSON.stringify(counts, null, 2));
