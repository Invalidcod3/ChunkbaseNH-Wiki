import {twilightFeatures,roguelikeTypes} from './engine/catalog.js';
export const markerAssets = {
  WORLD_SPAWN:'spawn',
  LOOTGAMES_DUNGEON_NORMAL:'lootgames_dungeon',
  RWG2_LAVA_CAVE_GAME:'lootgames_lava_cave',
  RWG2_RIVER_CHAMBER_GAME:'lootgames_river_chamber',
  'LOOTGAMES_DUNGEON:RWG2_LAVA_CAVE':'lootgames_lava_cave',
  'LOOTGAMES_DUNGEON:RWG2_RIVER_CHAMBER':'lootgames_river_chamber',
  OCEAN_MONUMENT:'ocean_monument',
  RWG2_NETHER_PORTAL:'rwg2_nether_portal',
  RWG2_UNLIT_TWILIGHT_PORTAL:'rwg2_twilight_dandelion',
  RWG2_TWILIGHT_PORTAL:'rwg2_twilight_poppy',
  HOLLOW_ASTEROID:'minecraft_grass_side',ASTEROID_BASE_HUMAN:'galacticraft_decorative_tin',ASTEROID_BASE_MECHANICAL:'minecraft_iron_block',ASTEROID_BASE_BIRD:'galacticraft_moon_rock',
  MEHEN_DARK_MATTER_ASTEROID:"avaritia_stellar_fuel",
  ROSS_128B_RUIN:"minecraft_bricks",
  DEEP_DARK_DUNGEON:"minecraft_stonebrick_mossy",
  ANUBIS_ROBOT_VILLAGE:"galacticraft_solar_module_full",
  HORUS_OBSIDIAN_PYRAMID:"amunra_obsidian_brick",
  DRACONIC_CHAOS_ISLAND: "draconic_chaotic_core",
  END_NAQUADAH_ASTEROID: "gregtech_naquadah_dust_highlighted",
  END_SCHEELITE_ASTEROID: "gregtech_scheelite_dust",
  END_PLATINUM_ASTEROID: "gregtech_platinum_dust",
  MARS_CAVERN: "galacticraft_mars_cavern_vine",
  HEE_DUNGEON_TOWER: "ender_eye",
  INFESTED_FOREST: "hee_infested_endstone_side",
  BURNING_MOUNTAINS: "hee_burned_endstone_side",
  ENCHANTED_ISLAND: "hee_enchanted_endstone_side",
  STRONGHOLD: "ender_eye",
  MINESHAFT: "mineshaft",
  MOON_DUNGEON: "galacticraft_moon_dungeon_brick",
  MOON_VILLAGE: "galacticraft_alien_villager",
  VILLAGE: "village",
  VANILLA_SPAWNER_DUNGEON: "vanilla_spawner_dungeon",
  NETHER_FORTRESS: "nether_fortress",
  LOOTGAMES_DUNGEON: "lootgames_dungeon",
  TINKERS_SLIME_ISLAND: "tinkers_blue_slime_ball",
  TINKERS_NETHER_SLIME_ISLAND: "tinkers_blue_slime_ball",
  AUTOMAGY_NETHER_SPIRE: "thaumcraft_eldritch_altar",
  AE2_METEORITE: "ae2_certus_quartz",
  ROGUELIKE_DUNGEON: "village",
  THAUMCRAFT_AURA_NODE: "thaumcraft_aura_node",
  THAUMCRAFT_ELDRITCH_ALTAR: "thaumcraft_eldritch_altar",
  MARS_DUNGEON: "galacticraft_mars_dungeon_brick",
  CERES_DUNGEON: "galaxyspace_ceres_dungeon_brick",
  IO_DUNGEON: "galaxyspace_io_dungeon_brick",
  ENCELADUS_DUNGEON: "galaxyspace_enceladus_dungeon_brick",
  PROTEUS_DUNGEON: "galaxyspace_proteus_dungeon_brick",
  PLUTO_DUNGEON: "galaxyspace_pluto_dungeon_brick",
};
for(const [key,,,id] of twilightFeatures){
  const asset=`twilight_feature_${String(id).padStart(2,'0')}`;
  markerAssets[`TWILIGHT_FEATURE:${key}`]=asset;
  markerAssets[`TWILIGHT_${key}`]=asset;
}
for(const type of roguelikeTypes){
  markerAssets[`ROGUELIKE_DUNGEON:${type.subtype}`]=type.icon;
  markerAssets[type.key]=type.icon;
}
