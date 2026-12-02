# 项目可维护性、底层算法与测试技术债调查报告

> **使用说明与定位**  
> 本报告基于 2026-12-01 对工作区源码、构建脚本、编译器链路与测试体系的**只读静态审阅**整理而成，主要用途是作为移交下一位协作者（如 GPT）继续深入排查、验证并制定演进方案的**线索清单**。
>
> 请将本报告视为“问题线索与观察假设”，而非僵硬的整改命令：  
> - 文中提及的不少做法（例如灰机 Wiki 的特殊打包映射、对部分旧引擎行为的保守复刻）背后往往带有历史环境约束或特定权衡；  
> - **建议接手者在给出修改方案前，先结合本地实际构建/测试表现与项目接下来的产品方向（独立站 vs 通用 MediaWiki 扩展 vs 灰机 Wiki、以及是否需要跟进 GTNH 2.10+）自行核实、补充甚至反驳本报告的判断，并自主决定处理优先级与重构边界。**

---

## 项目现状速览

| 目录 | 总文件数 | 代码文件数 | 代码行数（估算） | 体积 | 当前定位 |
| --- | ---: | ---: | ---: | ---: | --- |
| `dist/` | 501 | 86 | ~45,917（含 35,929 行 TeaVM 编译产物） | 2.92 MB | 网页/嵌入源码 + 编译后的 RWG2 包 |
| `mediawiki/` | 40 | 29 | ~4,280 | 0.29 MB | 通用 MediaWiki 扩展 + 灰机 Wiki 多套适配 |
| `tests/` | 94 | 86 | ~5,799 | 4.90 MB | Node/Python/PHP 测试 + 黄金对照 Fixtures |
| `tools/` | 234 | 201 | ~10,297 | 1.00 MB | 编译、采集、校准、基准、验证、打包脚本 |
| `docs/` | 67 | — | — | 0.51 MB | 架构文档 + 历史审计报告与基准 JSON |
| `runtime/` | 116 | 12 | ~27,301 | 2.48 MB | 未入库的本机校准运行时产物 |

### 值得保留与肯定的既有设计

在动手重构之前，有几项底层工程原则非常扎实，建议在后续演进中继续守住：
1. **清晰的运行时边界**：`UI → MapView → WorkerClient/ComputePool → Provider` 的分层思想明确（见 `docs/architecture.md`），Provider 与 DOM 解耦，群系使用 `namespace:path` 稳定标识而非硬编码数字 ID。
2. **极轻量的运行依赖**：核心前端与 Worker 基于原生 ESM 运行，零重型框架依赖，对嵌入型 Wiki 场景非常友好。
3. **高保真的 Java 语义复刻**：64 位种子、`JavaRandom`、`XstrRandom`、`forgeRandom`、`regionRandom` 全程采用 `BigInt` 处理（见 `dist/engine/random.js`、`dist/engine/prospecting.js`），避开了 JS 53 位安全整数截断。
4. **严谨的跨引擎黄金对照意识**：`tests/fixtures/` 中保存了来自真实 JVM 的回归数据与 SHA-256 校验，Worker 侧也做到了基于 `epoch` 与 `AbortController` 的取消隔离以及 Transferable 缓冲区拷贝保护（如 `dist/engine/biome-raster-cache.js` 中的 `.slice()`）。

---

## 一、可维护性与架构观察

### 1. `dist/` 目录语义倒置：手写源码、编译产物与运行时碎片混杂
- **现状线索**：
  - `dist/` 既是开发者日常手工修改的前端与引擎源码目录，同时又直接存放了两份庞大的 TeaVM 编译产物：`dist/packs/rwg2/selection.js`（17,614 行，~812 KB）和 `dist/packs/rwg2-209/selection.js`（18,315 行，~845 KB）。
  - 与此同时，完整运行还依赖 `.gitignore` 忽略的 `runtime/`（由 `tools/build-release.mjs#L57-L70` 在打包阶段与 `dist/` 合并）。
- **潜在影响**：新环境拉取仓库后，`dist/` 既不是“纯粹的可读源码”，也不是“自包含的可运行产物”，容易让开发者或自动化工具误判哪些文件可手改、哪些属于生成物。
- **建议核实与权衡的方向**：是否值得将手写源码拆到 `src/`，让 `dist/` 回归纯粹构建产出？或评估迁移成本与现有 `tools/check.mjs`、Wiki 发布脚本的耦合度。

### 2. 一仓维护多套平行目标形态，且已出现实质性功能漂移
- **现状线索**：仓库同时维护了四类对外形态：
  1. 独立网页版（`dist/app.js`，1,151 行）
  2. 通用 MediaWiki 扩展（`mediawiki/ChunkbaseNH/Hooks.php` + `mediawiki/ChunkbaseNH/resources/loader.js`）
  3. 灰机 Wiki 的三套适配变体（标准 / Native / Source，分布在 `mediawiki/huiji/`、`tools/build-huiji*.mjs` 与三套 `Template-ChunkbaseNH*.wikitext`，其中 `mediawiki/huiji/Template-ChunkbaseNH.source.wikitext` 达 2,310 行 / 131 KB）
- **已观察到的漂移**：
  - `dist/embed-options.js#L18-L25` 与 `mediawiki/huiji/controls.js#L3` 已支持 `biome` 图层与 `worldgen` 参数；
  - 但 `mediawiki/ChunkbaseNH/Hooks.php#L34-L39` 仍硬性拒绝 `layer=biome` 与 `worldgen` 参数；`mediawiki/ChunkbaseNH/resources/loader.js#L12` 的图层映射表也缺少 `biome`（遇到可能显示 `undefined`）。
- **建议核实与权衡的方向**：调查当前实际在生产环境使用的到底是哪几套目标形态？如果通用 MediaWiki 扩展或旧版灰机方案已不再作为主力维护目标，明确收口或废弃比持续同步成本低得多；若仍需并行，建议排查能否让参数白名单与图层定义从单一数据源生成。

### 3. 灰机源码构建链依赖大量“脆性字符串/正则源码手术”
- **现状线索**：
  - `tools/huiji-source-graph.mjs#L18-L27` 中的 `wikiSourceVariant()` 使用精确字符串 `.replace(...)` 剥离 `gpu-compute.js` 和 `rwg2-gpu-blend.js` 的依赖。任何格式化改动（空格、换行、引号）都可能导致替换静默失效。
  - `tools/build-huiji-source.mjs#L64-L146` 对 `embed.js`、`worker-client.js`、`lazy-marker-images.js`、`resource-icons.js`、`bootstrap.js` 做了二十余处硬编码文本/正则改写，并在 `#L130`、#L145 执行全局 `source.replaceAll('mw.', 'window.chunkbaseNHWikiRuntime.')`——注释、字符串或局部标识符一旦命中 `mw.` 就会被误改。
  - **页面标题借壳映射**：`tools/huiji-source-graph.mjs#L54-L57` 与 `tools/build-huiji-source.mjs#L64-L88` 为了复用灰机 Wiki 上既有的页面标题，把 2.0.6 的 provider+engine 打包进了名为 `packs/rwg2/selection.js` 的页面，又把 2.0.9 的 provider+engine（附带动态回指 `./selection.js` 的路由壳）打包进了 `packs/rwg2/provider.js`。
- **建议核实与权衡的方向**：先核实灰机 Wiki 线上是否仍强约束页面标题数量（以及新建页面权限成本）；如果页面数限制是硬约束，至少可以探讨将构建期的“源码字符串替换”改成显式环境适配接口或基于 `esbuild` alias/define 的无损切换，避免每次改业务代码都要提心吊胆对齐构建脚本里的正则。

### 4. `tools/` 与 `docs/` 历史资产堆积，缺乏主干/归档分层
- **现状线索**：`tools/` 平铺了 201 个代码文件（横跨 JS / Python / Java / PowerShell，加上 `mediawiki/` 的 PHP / Lua 共 6 种语言），其中夹杂大量 `verify-*.mjs`、`benchmark-*.mjs`、`calibrate-*.mjs`、以及带日期的一次性排查脚本（如 `audit-followup-2026-09-15.mjs`、`experiment-cpu-hotspots.mjs`）；`docs/` 也有 67 份文档，现役部署文档与历史审计记录混排。
- **建议核实与权衡的方向**：梳理哪些工具属于日常构建/验证主链路、哪些只是一次性取证脚本，探索做目录归类或归档的可行性。

### 5. 巨石模块、全局可变状态与缺少静态约束
- **现状线索**：
  - `dist/app.js`（1,151 行）和 `dist/map.js`（679 行）职责过重。
  - `dist/app.js#L45-L50` 与 `dist/embed.js#L123-L125` 均通过 `for (const key of Object.keys(d)) delete d[key]; Object.assign(d, ...)` 原地修改共享数组 `dimensions` 中的对象。
  - `dist/packs/rwg2/provider.js` 与 `dist/packs/rwg2-209/provider.js` 几乎完全重复（仅个别配置不同），尚未提取共享工厂函数。
  - 全仓尚无 TypeScript、JSDoc 类型检查（`checkJs`）或 ESLint/Prettier 约束。
- **建议核实与权衡的方向**：调查哪些模块改动频率最高，评估从高频核心模块开始引入 JSDoc + `tsc --noEmit` 与拆分状态管理是否划算。

---

## 二、底层算法、性能与演进风险

### 1. TeaVM 静态全局单例导致 845 KB 引擎在单 Worker 内被加载/编译 3 次
- **现状线索**：
  - `tools/rwg2-compiler/src/amidst/web/Rwg2Exports.java#L16-L43` 中，`manager`、`generator`、`seed`、`caves`、`biomeCache`、`heightCache` 以及 `BlendCache`/`OceanCache` 均为 `private static` 单例。
  - 为隔离地形采样、出生点回放与刷怪笼洞穴回放的状态，`dist/packs/rwg2/provider.js#L18-L26`（以及 `rwg2-209/provider.js`）通过 `import('./selection.js?instance=spawn')` 和 `import('./selection.js?instance=dungeons')` 强制浏览器加载三份独立模块实例。
- **潜在风险**：同一份 812~845 KB 的编译脚本在单 Worker 内被重复下载、解析、JIT 编译和驻留内存 3 次；若 `ComputePool` 开启多 Worker，内存与启动开销成倍放大。
- **建议核实与权衡的方向**：检查 `Rwg2Exports.java` 改为多实例 Context（或轻量 slot 槽位切换）的改造成本；若只在独立站或 Wiki 端出现明显首屏/内存瓶颈，这可能是收益最大的一笔底层优化。

### 2. RWG2 编译脚本与 CPU 优化器对上游版本升级高度脆弱
- **现状线索**：
  - `tools/compile-rwg2.py#L28-L120` 使用正则匹配和固定断言次数（如 `assert count == 2`、`assert prefix.count(weight) == 1`、`assert mixes == 6`、`assert copies == 1`）来切割与插桩 RWG2 Java 源码。
  - `tools/cpu-optimizer.mjs#L4-L27` 通过精确多行文本匹配替换 TeaVM 生成的 `ru_CellNoise_valueNoise2D`。
- **潜在风险**：未来 GTNH / RWG2 升级或 TeaVM 版本变更，极易触发文本匹配失败，导致无法平滑重编译。
- **建议核实与权衡的方向**：评估当前项目近期是否还有重编译 RWG2 2.1+ 的计划。如果有，思考如何减少对脆弱源码文本切片的依赖（例如改用独立的适配器/Hook 类）。

### 3. WebGPU 计算加速存在实测“负收益”，维护成本与收益失衡
- **现状线索**：
  - 项目维护了完整的 WebGPU 计算管线（`dist/engine/gpu-compute.js`、`dist/engine/gpu-compute-plans.js`、`dist/engine/rwg2-gpu-blend.js` 及 Java 端 `GpuBlendBatch.java`），甚至在 WGSL 中手写了三段 16-bit limb 48 位 LCG 与整数模拟 binary32 精确加法。
  - 但仓库自带的实测报告 `docs/rwg2-gpu-verification-2026-11-01.json#L126-L133` 显示：即便在 **NVIDIA Ada Lovelace（RTX 40 系）** 显卡上，受限于缓冲区往返与 `mapAsync` 开销，`gpuMs = 3.40 ms` vs `cpuMs = 0.40 ms`（GPU 比 CPU 慢约 8.5 倍），自适应逻辑直接判定 `"state": "cpu-faster"` 并回退。
  - 此外，启用后每次初始化需执行 10 轮 GPU dispatch + CPU 逐像素比对自检（`dist/engine/gpu-compute.js#L62-L86`），且 Wiki 端并未启用它，还要专门在构建期通过字符串替换剔除。
- **建议核实与权衡的方向**：结合更多真实设备（核显/中端卡/大视口场景）的基准数据，评估 WebGPU 计算（注意区别于 WebGL2 渲染器）是否还有保留价值，还是作为实验分支冻结/剥离以显著降低维护复杂度。

### 4. WebGL2 生物群系渲染器的同步阻塞与缓存失效疑点
- **现状线索**：
  - `dist/gpu-biome-renderer.js#L145` 在每次 `frame()` 结尾调用 `gl.getError()`，WebGL 规范下该调用常迫使渲染进程与 GPU 同步等待。
  - `dist/gpu-biome-renderer.js#L124` 虽实现了 32 MB / 1,024 纹理的 LRU 淘汰，但 `render()` 的 `#L166` 在每帧直接清理所有当前视野外的纹理：
    ```js
    for (const tile of this.textures.keys()) if (!keep.has(tile)) this.deleteTexture(tile);
    ```
    使跨视口往返拖动时的 GPU 纹理缓存基本失效。
- **建议核实与权衡的方向**：实测拖动地图时的帧耗时与 `texImage2D` 频次，核实第 166 行是否是有意为之（例如防显存泄漏）还是可放心交由 LRU 容量上限接管，以及 `gl.getError()` 是否可收敛到开发/自检阶段。

### 5. 缓存淘汰语义与局部热点算法可优化空间
- **伪 LRU（实际 FIFO）**：`dist/engine/rwg-provider.js#L38-L46`、`#L150-L163` 及 `dist/engine/rwg2-structures.js#L42-L78` 在命中缓存时未刷新 Map 键顺序，实质为先进先出而非最近最少使用。
- **刷怪笼分支的重复扫描与复杂度退化**：
  - `dist/engine/rwg-provider.js#L83-L98` 在开启原版刷怪笼时，先算一次 `q.bounds` 的 `rwgStructures`，随后又扩边 `margin = 144` 再算一次完整的 `rwgStructures`。
  - `dist/engine/dungeons.js#L41-L42` 在最多 262,144 次区块遍历内对 `nearby` 数组做线性 `some()` 检查，存在 $O(N \times M)$ 退化风险（可用空间网格索引降为 $O(1)$）。
- **部分结构缺少 `excludedKinds` 短路**：`dist/engine/native.js#L72-L174` 中 `netherFortresses`、行星地牢、`MOON_VILLAGE`、`MARS_CAVERN` 未跳过被筛选隐藏的类型，仍会执行完整的 `BigInt` 随机计算。

### 6. 隐含精度边界与分散硬编码
- **跨浏览器超越函数差异**：`dist/engine/native.js#L87-L88`（要塞 `Math.cos`/`Math.sin`）、`dist/engine/surface-structures.js#L54`（Roguelike）、`dist/engine/extra-provider.js#L67`（Mehen `Math.pow`）依赖宿主 JS 数学库，在极少数边界点上理论上可能与 JVM 存在 1 ULP 差。
- **散落的配置硬编码**：生成器枚举（`rwg2-smooth-291` 等）和维度键列表分散在 `dist/engine/overworld.js#L1`、`dist/engine/packs.js#L101`、`dist/embed.js#L89`、`dist/embed-options.js#L9-L25`、`mediawiki/huiji/controls.js#L144`、`mediawiki/ChunkbaseNH/resources/loader.js#L70` 等 6 处以上。
- **隐式语义细节**：例如 `dist/engine/prospecting.js#L112` 的 `oreSeed` 拼接未显式包裹 `long(...)`（目前依赖下游 `XstrRandom` 内部的 `long(seed)` 掩盖，但阅读时易误解）；`dist/engine/extra-provider.js#L80-L82` 的 Ross128b 模 4 跳跃重设种子缺少注释说明其对应上游模组逻辑。

---

## 三、测试流程与历史写法的技术债

尽管现有的**黄金对照测试**（如 `tests/parity.test.mjs`、`tests/rwg2-provider.test.mjs`、`tests/rwg2-209.test.mjs`）以及并发取消单测（如 `tests/compute-pool.test.mjs`）非常扎实，但测试写法与执行流程中累积的技术债已经开始反噬重构能力：

### 1. 【高影响】“源码字符串切片 + `vm.runInContext`”测试泛滥（13+ 个文件）
- **现状线索**：全仓至少 13 个 `.test.mjs` 文件通过读取源码文本、用 `indexOf` 截取某段函数、构造局部 mock 上下文并交给 `node:vm` 执行，例如：
  - `tests/wiki-audit-fixes.test.mjs#L51`、`#L92`
  - `tests/compute-pool.test.mjs#L115-L121`
  - `tests/viewport-scheduling.test.mjs#L11-L104`（对 `worker.js` 删 `import` 行，对 `app.js` 切片 6 次）
  - 同类还有 `embed-biome.test.mjs`、`embed-multi-poi.test.mjs`、`embed-resume.test.mjs`、`embed-vegetation.test.mjs`、`export-navigation-preferences.test.mjs`、`saved-spawn.test.mjs`、`uniform-biomes.test.mjs`、`world-state.test.mjs`、`wiki-resource-lifecycle.test.mjs`、`wiki-integration.test.mjs`。
- **技术债体现**：
  1. 严重锁死源码结构——调整函数顺序、改引号、重命名内部辅助函数都会批量破坏测试；
  2. 人工拼装的 `ctx` 可能与真实模块闭包脱节，制造“测试绿但线上少变量/行为不一致”的盲区。

### 2. 【高影响】默认测试集耦合未入库本地产物，干净 CI 环境存在失效与静默跳过风险
- **现状线索**：`.github/workflows/ci.yml#L16-L22` 在干净检出环境下执行 `npm test`（即 `node --test tests/*.test.mjs`），而 `.gitignore` 排除了 `runtime/`、`artifacts/`、`private-packs/`。但：
  - `tests/wiki-source-deployment.test.mjs#L11` 依赖 `runtime/packs/registry.json`，`#L52-L53` 直接读取 `artifacts/huiji-source/release.json`（无异常兜底）；
  - 同文件 `#L28` 存在 `try { ... } catch { return; }` 的静默跳过写法（缺失构建产物时直接绿灯返回，而非明确标记 `skip`）；
  - `tests/wiki-guest-loader.test.mjs#L26-L30` 直接读取 `artifacts/huiji-source/pages/wiki/*.js`；
  - 4 个 Python 测试（`tests/test_*.py`）依赖预编译 JAR 与 `private-packs/`，且未接入 CI。
- **建议核实与权衡的方向**：先在干净目录模拟跑一次 CI 全流程确认实际失败点，考虑将测试明确拆分为「纯源码单元测试（CI 必跑）」与「依赖本地校准运行时/构建产物的集成验收测试」。

### 3. 极简伪 DOM 与 `globalThis` 篡改缺少真浏览器集成保底
- **现状线索**：`tests/wiki-harness.mjs` 用 47 行代码模拟了 `Element` 和 `OO.ui.Widget`；多个单测临时覆写 `globalThis.document` / `globalThis.Worker` / `globalThis.fetch`。真正的 WebGL2、Web Worker Transferable、iframe 跨域 `postMessage` 与 OreUI 交互目前只能靠 `tools/verify-*.mjs` 手动运行。
- **建议核实与权衡的方向**：是否需要补充少量最小化的真浏览器烟测（如 Playwright），而保持底层逻辑单测继续使用依赖注入而非篡改全局对象。

### 4. `tools/check.mjs` 静态检查较粗糙
- **现状线索**：`tools/check.mjs#L34-L62` 基于正则扫描 `import` 和 DOM ID（未使用仓库已安装的 `es-module-lexer`），其中 `#L39-L44` 与 `#L46-L50` 重复检查了 `index.html`，资产检查只覆盖了 `hee_` / `galacticraft_` / `galaxyspace_` 三个前缀，且未覆盖 `embed.html ↔ embed.js` 与 `mediawiki/` 契约。

### 5. “压缩单行补丁风格”与 Fixtures 膨胀
- **现状线索**：后期新增的不少代码（如 `dist/engine/packs.js` 后半段、`dist/embed.js`、`dist/engine/compute-pool.js`、`tools/check.mjs`、部分 `tests/*.test.mjs`）存在把多个语句和条件分支压缩在一行、缺少空格的写法，明显拉高了阅读与 review 门槛；此外 `tests/fixtures/` 已占 4.9 MB（单个 `mod-structures.json` 达 2.28 MB），随着 GTNH 版本增加还会持续膨胀。

---

## 四、给接手者的调查与推进建议（开放参考）

为避免陷入无意义的推倒重来，建议你按以下步骤先做验证和判断，再形成自己的行动方案：

1. **先用实测校准事实**：
   - 在本机和模拟“无 `runtime/`、无 `artifacts/`”的干净环境下分别执行 `npm run check`、`npm test`、`npm run build:release`、`npm run build:huiji` 等命令，确认哪些测试/脚本在干净 CI 下确实报错或被静默跳过。
   - 核对一下历史演进记录（例如 `docs/development-history.md`、`docs/wiki-performance.md`、`docs/huiji-deployment.md`），理解那些看似别扭的设计（如灰机页面名称复用、WebGPU 实验开关）最初是为了解决什么具体问题。
2. **明确“保留线”与“止损线”**：
   - 结合项目主人的目标，确认通用 MediaWiki 扩展（`mediawiki/ChunkbaseNH/`）、独立网页（`dist/app.js`）、灰机 Wiki（`mediawiki/huiji/`）三条线接下来的优先级，以及是否需要兼容未来的 GTNH 2.10+。
3. **优先考虑性价比最高、最能解锁后续开发的手脚架改造**：
   - 例如：先分离「源码单元测试」与「构建产物测试」让 CI 真正可信；把 `app.js` / `embed.js` 被切片测试的控制器逻辑抽成可注入依赖的纯模块以告别 `vm` 切片；再决定是否整理 `src/` vs `dist/`、精简 WebGPU、消除 TeaVM 三重加载与字符串改写式构建链。
4. **守住底线**：
   - 任何涉及地形/结构/资源计算、缓存策略或导出格式的重构，**务必继续以 `tests/fixtures/` 中的 JVM 黄金对照为底线约束**，不要为了代码整洁而破坏 64 位整数或浮点舍入的 bit-exact 语义。
