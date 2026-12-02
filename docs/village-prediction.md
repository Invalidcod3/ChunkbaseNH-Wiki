# 村庄预测同步（2026-10-10）

本次将桌面项目“调查 Village Name 定位准确度”对话中确认的主世界修复同步到 Wiki 浏览器引擎。
主世界不再固定使用 RWG 的 24 / 8 间距和地形准入。月球生产公式保持原样。

## 当前规则

`rwg-provider.js` 读取环境自带的 `village-profile.json`，交给 `village-rules.js` 和
`rwg-structures.js`。配置明确记录算法族、最终生成器类、distance、separation、
原点禁生成半径、VN 解析后的群系名称和运行时数字 ID 对应的原始名称。

- 原版 `MapGenVillage`：读取明确提供的间距，继续调用 RWG 地形准入。
- `MapGenVillageVN`：使用自己的间距；在区块中心 `chunk*16+8` 采样最终地表群系，
  按原始名称精确匹配。保留 Java int 半径运算的溢出行为。
- 缺失配置、未知生成器子类、未知算法版本或缺少群系 ID 时明确报错。
  关闭生成或排除村庄显示层时跳过村庄采样。
- 村庄标记仍使用起始区块的 `+4` 坐标和 `POSSIBLE` 状态。
  原版地牢的邻近结构排除也使用同一配置；隐藏村庄图层不会改变其排除结果。

当前冻结浏览器环境通过显式配置快照迁移：Median=40、Range=10、Radius=0，
即 distance=50、separation=30、随机范围 nextInt(20)。群系数字 ID 对应的名称取自
该浏览器环境已有的最终地表群系目录；不根据网页译名或稳定命名空间推断。
迁移的来源是配置快照，并非本轮重新观测了游戏内最终 Forge 生成器。

配置来源为 GTNH 配置提交 `83b3fb26cd9979e0256c7568bdf8c6f87579b532`，
原文件 SHA-256 为 `84c5d077acf9a7441f351daf690d08c26cd1f929d70d3b9baf8a811c202ced30`。
该参数与名单不能自动代表使用不同配置、模组或生成器替换的实例。

## 验证

`VillageNamesOracle.java` 提取 Village Names 运行 JAR 的原始构造函数、选点函数和
`unpackBiomes` 指令，在受控群系输入下运行，不初始化完整模组或组装建筑。
固定结果保存在 `tests/fixtures/village-names-native.json`，供无游戏环境的回归测试使用。

- Village Names 4.5.18-GTNH JAR SHA-256：
  `7433fa393f513378bf359a8085a01044131b9f8eef20585c0c02041c1a235629`。
- 108 组参考输入、13,271,040 个区块：6 个 long 种子、50/30、24/8、73/21 间距，
  0、5、80、50000 半径，正负与远坐标，群系名称大小写和附加类型字段。
  浏览器返回的全部村庄坐标与原生结果一致。
- 集成测试覆盖最终群系 `+8` 采样、切换种子后清除缓存、未知接口拒绝、分割窗口、
  一格边界、取消、禁用开关，以及地牢邻近检查。
- `verify-village-runtime.mjs` 实际加载完整浏览器函数包，验证 3 个种子的最终群系路径、
  分割查询和开关，共 46 个村庄候选。此项不等于新增游戏实测。

本轮未验证实际建筑组装、存档记录或完整游戏生成流程。VN 的 `Valid`、名称告示牌坐标
与起始区块属于不同证据，网页仍显示候选。月球原生选点已在桌面调查中通过对照，
其“候选存在但建筑未放置”的流程疑点没有通过修改随机公式处理。

## 维护与重建

冻结运行包显式迁移与检查：

```sh
node tools/sync-village-runtime.mjs runtime
node --test tests/village-prediction.test.mjs tests/rwg-provider.test.mjs
node tools/verify-village-runtime.mjs runtime
node tools/build-release.mjs
node tools/verify-release.mjs
```

迁移工具使用固定参考配置；更换环境时应从更新后的 Worker 采集。
`VillageProfileCapture` 在已有 Worker 查询队列内读取种子预览实际选择的生成器，
直接读取该类声明的间距字段；VN 用运行版本自己的 `unpackBiomes` 解析名单。
不创建村庄起点、加载新区块或读取名称存储。旧 Worker 没有相应接口时会失败，需升级。

`capture-resources.py` 保存 `village-profile.json` 和来源哈希；
`calibrate-live-structures.mjs` 将新版 Worker 的村庄响应与浏览器逐项对照，并生成
`village-profile-validation.json`。预览构建绑定配置、代码、参考响应和地形引擎哈希，
旧 RWG 的离线对照保存在 `legacyRwgVillages`，不能当作 VN 的校准。
修改村庄配置后，地牢邻近结构参考也需重新采集。
环境指纹同时包含村庄配置与校准哈希；冻结运行包迁移也会更新各函数包和构建信息的环境 ID。

独立原生参考可用 JDK 17+ 和 ASM 9.8（asm、asm-tree、asm-commons）重跑：

```text
javac -encoding UTF-8 -cp <ASM classpath> -d <output> tools/worldgen-compiler/VillageNamesOracle.java
java -cp <output + ASM classpath> VillageNamesOracle <VillageNames.jar> <village_gen.cfg> <config commit>
```

标准输出为 JSON。更换 JAR 时先核对接口与算法族，再替换固定参考数据；
工具不会静默适配未知接口。

源码依据：

- [VN 选点与替换事件](https://github.com/GTNewHorizons/VillageNames/blob/134dd42e784261bd60e5b5242e34ff9b53f666c9/src/main/java/astrotibs/villagenames/village/MapGenVillageVN.java)
- [GTNH 村庄配置快照](https://github.com/GTNewHorizons/GT-New-Horizons-Modpack/blob/83b3fb26cd9979e0256c7568bdf8c6f87579b532/config/VillageNames4/newvillages/village_gen.cfg)
- [Galacticraft 月球选点](https://github.com/GTNewHorizons/Galacticraft/blob/26a472f9c7ae1f09e6d7149ae10aa4bbaa0e9e30/src/main/java/micdoodle8/mods/galacticraft/core/world/gen/MapGenVillageMoon.java)
