import org.objectweb.asm.*;
import org.objectweb.asm.commons.ClassRemapper;
import org.objectweb.asm.commons.SimpleRemapper;
import org.objectweb.asm.tree.*;
import java.lang.reflect.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.jar.JarFile;

/** Execute original VN selector and config parser instructions with controlled, save-free APIs.
 * Usage: java -cp <classes-and-ASM> VillageNamesOracle <VN-runtime.jar> <village_gen.cfg> [config-commit]
 * Writes JSON to stdout. No Minecraft initialization, structure assembly, or saved name data. */
public class VillageNamesOracle {
    public static class Biome { public String field_76791_y = "Plains"; }
    public static class World {
        public long seed;
        public final Biome biome = new Biome();
        public Random func_72843_D(int x,int z,int salt) {
            return new Random((long)x*341873128712L+(long)z*132897987541L+seed+salt);
        }
        public Biome func_72807_a(int x,int z) { return biome; }
    }
    public static class BiomeManager { public static void addVillageBiome(Biome biome,boolean allowed) {} }
    static class Loader extends ClassLoader {
        Class<?> define(byte[] code) { return defineClass(null,code,0,code.length); }
    }
    static final Loader loader = new Loader();
    static Class<?> extract(Path jar,String name,Set<String> methods,boolean world) throws Exception {
        ClassNode original = new ClassNode();
        try(JarFile file=new JarFile(jar.toFile());var in=file.getInputStream(file.getJarEntry(name+".class"))) {
            new ClassReader(in.readAllBytes()).accept(original,0);
        }
        ClassNode isolated=new ClassNode();isolated.version=Opcodes.V1_8;
        isolated.access=Opcodes.ACC_PUBLIC;isolated.name=original.name;isolated.superName="java/lang/Object";
        for(FieldNode f:original.fields) if(world||Set.of("newVillageSpacingMedian","newVillageSpacingSpread","noVillagesRadius","spawnBiomesNames").contains(f.name)) isolated.fields.add(f);
        if(world) isolated.fields.add(new FieldNode(Opcodes.ACC_PUBLIC,"field_75039_c","Lnet/minecraft/world/World;",null,null));
        for(MethodNode m:original.methods) if(methods.contains(m.name)&&(!m.name.equals("<init>")||m.desc.equals("()V"))) isolated.methods.add(m);
        Map<String,String> aliases=Map.of("net/minecraft/world/World","VillageNamesOracle$World",
            "net/minecraft/world/biome/BiomeGenBase","VillageNamesOracle$Biome",
            "net/minecraft/world/gen/structure/MapGenVillage","java/lang/Object",
            "net/minecraftforge/common/BiomeManager","VillageNamesOracle$BiomeManager");
        ClassWriter writer=new ClassWriter(ClassWriter.COMPUTE_MAXS);
        isolated.accept(new ClassRemapper(writer,new SimpleRemapper(aliases)));
        return loader.define(writer.toByteArray());
    }
    static String json(Object v) {
        if(v==null) return "null";
        if(v instanceof String) return "\""+((String)v).replace("\\","\\\\").replace("\"","\\\"").replace("\n","\\n").replace("\r","\\r").replace("\t","\\t")+"\"";
        if(v instanceof Map) { StringJoiner j=new StringJoiner(",","{","}");for(var e:((Map<?,?>)v).entrySet()) j.add(json(e.getKey())+":"+json(e.getValue()));return j.toString(); }
        if(v instanceof Iterable) {StringJoiner j=new StringJoiner(",","[","]");for(Object x:(Iterable<?>)v)j.add(json(x));return j.toString();}
        return String.valueOf(v);
    }
    static String sha(Path path) throws Exception { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(path))); }
    static int cfgInt(String cfg,String key) {
        var m=java.util.regex.Pattern.compile("I:\\Q\""+key+"\"\\E=(\\d+)").matcher(cfg);
        if(!m.find())throw new IllegalArgumentException("Missing config "+key);return Integer.parseInt(m.group(1));
    }
    static List<?> names(Class<?> config,String[] entries) throws Exception {
        return (List<?>)((Map<?,?>)config.getMethod("unpackBiomes",String[].class).invoke(null,(Object)entries)).get("BiomeNames");
    }
    public static void main(String[] args) throws Exception {
        Path jar=Path.of(args[0]),cfgPath=Path.of(args[1]);String cfg=Files.readString(cfgPath);
        if(!cfg.contains("B:\"Activate New Village Generator\"=true"))throw new IllegalArgumentException("VN snapshot not enabled");
        String marker="S:\"Spawn Biome Names\" <";int start=cfg.indexOf(marker),end=cfg.indexOf('>',start);
        if(start<0||end<0)throw new IllegalArgumentException("Missing biome list");
        String[] packEntries=cfg.substring(start+marker.length(),end).strip().split("\\R");
        int median=cfgInt(cfg,"Village Spacing: Median"),spread=cfgInt(cfg,"Village Spacing: Range"),radius=cfgInt(cfg,"Village Spacing: Village-Free Radius");
        Class<?> config=extract(jar,"astrotibs/villagenames/config/village/VillageGeneratorConfigHandler",Set.of("unpackBiomes"),false);
        config.getField("newVillageSpacingMedian").setInt(null,median);config.getField("newVillageSpacingSpread").setInt(null,spread);
        config.getField("noVillagesRadius").setInt(null,0);config.getField("spawnBiomesNames").set(null,new String[]{"Plains"});
        Class<?> vn=extract(jar,"astrotibs/villagenames/village/MapGenVillageVN",Set.of("<init>","func_75047_a"),true);
        Object selector=vn.getConstructor().newInstance();World world=new World();vn.getField("field_75039_c").set(selector,world);
        Method check=vn.getDeclaredMethod("func_75047_a",int.class,int.class);check.setAccessible(true);
        Field distance=vn.getDeclaredField("field_82665_g"),separation=vn.getDeclaredField("field_82666_h");distance.setAccessible(true);separation.setAccessible(true);
        Map<String,Object> pack=new LinkedHashMap<>();pack.put("schemaVersion",1);pack.put("algorithm","village-names");pack.put("generatorClass",vn.getName());
        pack.put("distance",distance.getInt(selector));pack.put("separation",separation.getInt(selector));pack.put("originRadius",radius);pack.put("biomeNames",names(config,packEntries));
        pack.put("source",Map.of("kind","explicit-config-snapshot","configSha256",sha(cfgPath),"selectorJarSha256",sha(jar),"configCommit",args.length>2?args[2]:"unspecified"));
        List<Object> cases=new ArrayList<>();long scanned=0;
        long[] seeds={0,1,-1,5942749603128060499L,Long.MIN_VALUE,Long.MAX_VALUE};
        int[][] scenarios={{50,30,0,-256,-256,512,512},{24,8,0,-64,-64,128,128},{73,21,80,-128,-128,256,256},
            {50,30,5,-128,-128,256,256},{50,30,50000,-128,-128,256,256},{50,30,0,1874400,-1874988,512,512}};
        for(long seed:seeds)for(int[] s:scenarios)for(String biome:new String[]{"Plains","plains","Unlisted"}) {
            distance.setInt(selector,s[0]);separation.setInt(selector,s[1]);config.getField("noVillagesRadius").setInt(null,s[2]);
            String[] entries={" Plains |savanna|oak", "", " |taiga", "(Forest)"};config.getField("spawnBiomesNames").set(null,entries);
            world.seed=seed;world.biome.field_76791_y=biome;List<Object> villages=new ArrayList<>();
            for(int z=s[4];z<s[4]+s[6];z++)for(int x=s[3];x<s[3]+s[5];x++) {
                if((Boolean)check.invoke(selector,x,z))villages.add(List.of(x*16+4,z*16+4));scanned++;
            }
            Map<String,Object> c=new LinkedHashMap<>();c.put("seed",String.valueOf(seed));c.put("distance",s[0]);c.put("separation",s[1]);c.put("originRadius",s[2]);
            c.put("biomeNames",names(config,entries));c.put("biome",biome);c.put("bounds",Map.of("minX",s[3]*16+4,"minZ",s[4]*16+4,"maxX",(s[3]+s[5])*16+4,"maxZ",(s[4]+s[6])*16+4));c.put("villages",villages);cases.add(c);
        }
        System.out.println(json(Map.of("schemaVersion",1,"referenceJarSha256",sha(jar),"scannedChunks",scanned,"packProfile",pack,"cases",cases)));
    }
}
