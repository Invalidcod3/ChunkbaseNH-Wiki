package amidst.web.profile;

import static amidst.web.profile.ResourceCapture.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Snapshot the actual Forge-selected generator. Never prepare structure starts or name records. */
final class VillageProfileCapture {
    static int declaredInt(Object generator, String name) throws Exception {
        Field f = generator.getClass().getDeclaredField(name);
        f.setAccessible(true);
        return f.getInt(generator);
    }

    static void capture(Object server, ClassLoader loader, Path out) throws Exception {
        Object sampler = invoke(server, "getSampler", Long.valueOf(0), Integer.valueOf(0));
        // getVillageGenerator is an interface default method in the updated Worker.
        Method getter = loader.loadClass("amidst.gtnh.worker.SurfaceBiomeSampler").getMethod("getVillageGenerator");
        getter.setAccessible(true);
        Object generator = getter.invoke(sampler);
        if (generator == null) throw new IllegalStateException("Missing selected village generator");
        String type = generator.getClass().getName(), algorithm;
        int radius = 0;
        List<?> names = null;
        if (type.equals("net.minecraft.world.gen.structure.MapGenVillage")) algorithm = "rwg";
        else if (type.equals("astrotibs.villagenames.village.MapGenVillageVN")) {
            algorithm = "village-names";
            Class<?> config = loader.loadClass("astrotibs.villagenames.config.village.VillageGeneratorConfigHandler");
            radius = ((Number)field(config,"noVillagesRadius")).intValue();
            String[] entries = (String[])field(config,"spawnBiomesNames");
            names = entries == null ? Collections.emptyList() :
                (List<?>)((Map<?,?>)invoke(config,"unpackBiomes",(Object)entries.clone())).get("BiomeNames");
            if (names == null) throw new IllegalStateException("Unknown VN biome parsing API");
        } else throw new IllegalStateException("Unsupported selected village generator: " + type);
        int distance = declaredInt(generator,"field_82665_g"), separation = declaredInt(generator,"field_82666_h");
        if (separation < 1 || distance <= separation || distance > 100000 || radius < 0)
            throw new IllegalStateException("Unsupported village parameters");
        Map<String,Object> profile = map("schemaVersion",1,"algorithm",algorithm,"generatorClass",type,
            "distance",distance,"separation",separation,"originRadius",radius,"source","selected runtime generator; seed preview; no saved records");
        if (names != null) {
            profile.put("biomeNames",names);
            Class<?> base = loader.loadClass("net.minecraft.world.biome.BiomeGenBase");
            Object biomes;
            try { biomes = invoke(base,"getBiomeGenArray"); }
            catch (NoSuchMethodException e) { biomes = invoke(base,"func_150565_n"); }
            Map<String,Object> registry = new LinkedHashMap<>();
            for (int i=0;i<Array.getLength(biomes);i++) {
                Object b=Array.get(biomes,i);
                if(b!=null) registry.put(String.valueOf(SurfaceStructureCapture.mcField(b,"biomeID","field_76756_M")),
                    SurfaceStructureCapture.mcField(b,"biomeName","field_76791_y"));
            }
            profile.put("biomes",registry);
        }
        Files.write(out.resolve("village-profile.json"),RuntimeProfileAgent.json(profile).getBytes(StandardCharsets.UTF_8));
    }
}
