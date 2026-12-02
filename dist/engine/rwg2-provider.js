import {createRwgProvider} from './rwg-provider.js';
import {createRwg2Structures} from './rwg2-structures.js';

export function createProvider(engine,profile,{prepareSamples,predictSeed,loadSpawnEngine,loadCaveEngine}={}) {
  const base = createRwgProvider(engine, {noise:'perlin', groups:{snow:[],cold:[],hot:[],wet:[],small:[]}}, profile.keys, {
    compactSampling: true,
    prepareSamples,
    villageProfile: {...profile.villages, algorithm:'village-names', generatorClass:'astrotibs.villagenames.village.MapGenVillageVN', biomes:profile.villages.biomeNamesById},
    villageDiscoveryBiome:(x,z)=>engine.previewSamples(x,z,1,1,1)[0],
    surfaceProfile: profile.surface,
    spawnProfile: profile.spawn,
    loadSpawnEngine,loadCaveEngine,dungeonProfile:profile.structures,
    predictAdditionalStructures:createRwg2Structures(engine,profile.structures,profile.villages.biomeNamesById),
  });
  return {
    apiVersion: 1,
    verifyStructurePoint: base.verifyStructurePoint,
    sampleBiomes: (query, options) => base.sampleBiomes(query, options),
    async predictSpawn(query,options) {
      return {...await base.predictSpawn(query,options),source:'RWG2'};
    },
    async predictStructures(query, options) {
      // The ordinary LootGames subtype is specific to RWG2. Its visibility must
      // not suppress the Alpha marker or alter RWG2 lava/river decoration choices.
      if(query.excludedKinds?.includes('LOOTGAMES_DUNGEON_NORMAL'))query={...query,config:{...query.config,
        modStructures:{...query.config?.modStructures,lootGamesEnabled:false}}};
      const result = query.structureGroup==='seed' && predictSeed?await predictSeed(query,options):await base.predictStructures(query, options);
      return result.map(point => point.kind==='LOOTGAMES_DUNGEON'&&!point.subtype?{...point,subtype:'RWG2_STANDARD'}
        :point.source === 'RWG' ? {...point, source:'RWG2'}
        :point.kind==='VANILLA_SPAWNER_DUNGEON'?{...point,source:'Minecraft / RWG2',y:Number(point.subtype)}:point);
    },
  };
}
