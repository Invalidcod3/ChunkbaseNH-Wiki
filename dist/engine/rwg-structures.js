import { regionRandom } from "./random.js";
import { validateBounds } from "./native.js";
import { gpuCompute } from './gpu-compute.js';
import { validateVillageProfile, villageAccepts } from './village-rules.js';

export async function rwgStructures(q, sample, { signal, villageProfile, yieldTask = () => new Promise(r => setTimeout(r, 0)) } = {}) {
  if (q.dimension !== "overworld") throw new Error("RWG 结构只支持主世界");
  validateBounds(q.bounds);
  if (signal?.aborted) throw new Error("CANCELLED");
  const villagesEnabled = q.config?.villagesEnabled !== false && !q.excludedKinds?.includes('VILLAGE');
  const rules = villagesEnabled ? validateVillageProfile(villageProfile) : null;
  const result = await gpuCompute.structures(q,{signal});
  if (!villagesEnabled) return result;
  const b = q.bounds;
  const spacing = rules.distance * 16;
  let deadline = performance.now() + 16;
  for (let rz = Math.floor((b.minZ - 4) / spacing); rz <= Math.floor((b.maxZ - 5) / spacing); rz++) {
    for (let rx = Math.floor((b.minX - 4) / spacing); rx <= Math.floor((b.maxX - 5) / spacing); rx++) {
      const random = regionRandom(q.seed, rx, rz, 10387312);
      const cx = rx * rules.distance + random.nextInt(rules.distance - rules.separation),
        cz = rz * rules.distance + random.nextInt(rules.distance - rules.separation);
      const x = cx * 16 + 4, z = cz * 16 + 4;
      if (x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ && villageAccepts(rules, cx, cz, sample))
        result.push({ kind: "VILLAGE", subtype: "", x, z, certainty: "POSSIBLE", source: rules.algorithm === 'rwg' ? 'RWG' : 'Village Names' });
      if (performance.now() >= deadline) {
        await yieldTask();
        if (signal?.aborted) throw new Error("CANCELLED");
        deadline = performance.now() + 16;
      }
    }
  }
  if (signal?.aborted) throw new Error("CANCELLED");
  return result;
}
