const generators = {
  rwg: 'net.minecraft.world.gen.structure.MapGenVillage',
  'village-names': 'astrotibs.villagenames.village.MapGenVillageVN',
};

export const rwgVillageProfile = Object.freeze({
  schemaVersion: 1, algorithm: 'rwg', generatorClass: generators.rwg,
  distance: 24, separation: 8, originRadius: 0,
});

// Profiles describe a selected generator, rather than inferring it from installed mods.
export function validateVillageProfile(input) {
  const p = structuredClone(input);
  if (p?.schemaVersion !== 1 || !Object.hasOwn(generators, p.algorithm)
      || p.generatorClass !== generators[p.algorithm]
      || !Number.isInteger(p.distance) || p.distance < 2 || p.distance > 100000
      || !Number.isInteger(p.separation) || p.separation < 1 || p.separation >= p.distance
      || !Number.isInteger(p.originRadius) || p.originRadius < 0 || p.originRadius > 2147483647)
    throw new Error('缺少或不支持的村庄生成器配置');
  if (p.algorithm === 'village-names') {
    if (!Array.isArray(p.biomeNames) || p.biomeNames.some(n => typeof n !== 'string')
        || !p.biomes || typeof p.biomes !== 'object' || Array.isArray(p.biomes)
        || Object.entries(p.biomes).some(([id, name]) => !/^\d+$/.test(id) || Number(id) > 65535 || typeof name !== 'string'))
      throw new Error('无效 Village Names 群系名单');
  } else if (p.originRadius !== 0) throw new Error('原版 RWG 不支持村庄原点半径');
  return p;
}

export function villageAccepts(profile, chunkX, chunkZ, sample) {
  if (profile.algorithm === 'village-names') {
    // The verified VN family uses signed Java int arithmetic even at distant coordinates.
    if (((Math.imul(chunkX, chunkX) + Math.imul(chunkZ, chunkZ)) | 0)
        < Math.imul(profile.originRadius, profile.originRadius)) return false;
    return profile.biomeNames.length > 0
      && profile.biomeNames.includes(sample(chunkX * 16 + 8, chunkZ * 16 + 8));
  }
  return sample(chunkX * 16 + 8, chunkZ * 16 + 8);
}
