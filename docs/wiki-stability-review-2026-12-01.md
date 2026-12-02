# ChunkbaseNH Wiki 稳定性与可维护性复核

2026-12-01，针对 [Gemini Neon 审计报告](project-review-2026-12-01.md) 和当前工作区。按部署记录，灰机正式入口使用 `wiki-source-v2`，Native 整包用于回退，通用 MediaWiki 扩展另行交付。下文的浏览器结果均来自本机匿名预览和本地资源。生产版本、CDN、移动设备和其他浏览器未实测。[部署记录](../mediawiki/huiji/SOURCE-DEPLOYMENT.md)

审计时，工作区通过了全部 733 项 Node 测试，Native 回退包的 2.9.1+ 出生点和刷怪笼查询仍会失败。灰机源码版的基准示例工作正常，一次等价格式修改就能让构建和部署测试接受无法启动 Worker 的产物。这两次复现决定了本轮修复的优先级。

## 本地修复复验

以下为同日审计后的本地变更。灰机 Source 与 Native 共用显式 Worker 工厂入口，两个 Smooth provider 的出生点和刷怪笼使用各自带查询参数的字面量模块导入。Native 每次从新建的暂存目录打包。匿名控件脚本超过 30 秒时，页面显示可操作的刷新入口，重试在新文档中启动。

通用扩展已接通 `worldgen`、`coords` 和 `layer=biome`。固定模式不会覆盖读者偏好。复验中还修复了完整地图链接按默认生成器解析群系、随后清空群系高亮的问题，Native 回退入口也可传入初始模式。

默认套件只需冻结安装的依赖。需要校准数据的 4 项检查迁入 `tests/release/`。`pnpm run verify:huiji` 会先重建两个包，再执行产物和浏览器检查。Chrome 实测匿名地图返回 1 个标记，Source 和 Native 均在 (−11771, 5377) 找到高度 64 的目标。两版 Smooth 的出生点及刷怪笼查询均成功。Native 完整页面也恢复了链接指定的 2.9.0 模式和作物群系高亮。[本地验收入口](../mediawiki/huiji/SOURCE-DEPLOYMENT.md)

目录搬迁、其余源码切片测试的改写和 TeaVM 实例合并留待独立任务。前两项没有阻碍本次发布验证，实例合并则需要先量到内存压力，并验证种子隔离。

## 审计时的发现

| 顺序 | 已核实的问题 | 建议的完成条件 |
| --- | --- | --- |
| 1 | **灰机源码版能构建出不可计算的地图。** 构建器按完整字符串识别 Worker 构造式。在副本里仅删除 `new URL("./worker.js", import.meta.url)` 逗号后的空格，186 个页面照常生成，源码部署和匿名加载两组测试 8/8 通过。Chrome 收到目录后页面已经标为已挂载，随后创建 Worker 却抛错，目标地址为 `https://chunkbasenh.invalid/engine/worker.js`。原样构建的同一例子返回 1 个位置。 | 先给这处改写加命中数和产物检查，再抽出可直接选择的 Worker 工厂。用最终生成的页面，在浏览器里等待一个已知种子返回预期标记。仅等待 iframe、目录或 mounted 状态都会漏检。[构建器](../tools/build-huiji-source.mjs) · [部署测试](../tests/wiki-source-deployment.test.mjs) |
| 2 | **Native 回退包漏接新版引擎。** Native 构建器只为 `packs/rwg2/provider.js` 改写隔离导入。全新构建后，2.9.1+ 的 `predictSpawn` 和刷怪笼查询仍导入虚拟域名下的 `rwg2-209/selection.js`。用包内运行时和真实 Chrome Worker 分别调用，两项均报动态导入失败。同一环境下，2.9.0、种子 −47 的出生点查询返回 (145, 63)。 | 若继续保留 Native 回退，按已注册的两个 Smooth 版本构建隔离入口，验收出生点与刷怪笼。应单独验证回退包版本及其支持范围。灰机正式源码版有独立的 URL 映射，本项复现在 Native。[Native 构建器](../tools/build-huiji-native.mjs) · [新版 provider](../dist/packs/rwg2-209/provider.js) |
| 3 | **默认测试依赖历史产物，还能把缺失验收计作通过。** 保留已安装依赖，拿掉运行时和旧产物后，3 项 Wiki 测试因缺文件失败。另一个检查模块引用与资源预测数据的测试，读取或解析 `release.json` 失败就直接返回。当前 CI 流程还缺少安装开发依赖的步骤。 | 普通 CI 用锁文件安装依赖，运行自包含的测试。Wiki 发布验收从已标明版本的校准运行时重新构建，再测本次产物。发布验收缺输入应失败，其他有意不执行的场合应明确显示 skip。[CI 定义](../.github/workflows/ci.yml) · [源码部署测试](../tests/wiki-source-deployment.test.mjs) · [匿名加载测试](../tests/wiki-guest-loader.test.mjs) |
| 4 | **正式源码版最早的加载阶段缺少超时恢复。** 页面依次等待四个控件脚本，随后才启动 bootstrap。用生成的 loader 模拟首个脚本请求一直没有 load/error，重复执行 loader 后仍只有一个请求，loading 标志为真，没有注册计时器，也没有挂载地图。iframe 的 30 秒超时和计算的 120 秒超时此时均未启动。 | 为前置脚本链设置截止时间，给未挂载的地图显示恢复入口，并测试迟到的旧脚本不会重复挂载。此项验证的是可触发的等待状态，尚无当前线上发生频率。[入口加载器](../mediawiki/huiji/source-loader.js) · [iframe 超时](../mediawiki/ChunkbaseNH/resources/bootstrap.js) |
| 5 | **通用扩展的模板、PHP 和 OOUI 参数已分叉。** 常规模板会忽略未转交的 `worldgen` 和 `coords`；直接调用 PHP 解析器则明确拒绝这两个参数，也拒绝 `layer=biome`。OOUI 遍历 iframe 给出的图层目录，却没有 biome 的中文标签。已有 PHP 契约测试通过。灰机 Source 的 Lua、HTML、参数解析和控件均有相应入口。 | 明确各交付形态支持的参数，对固定模式、坐标优先级、群系标签做跨入口契约测试。若某项只支持灰机，文档应标清适用端，避免文章迁移后位置或世界生成模式悄然变化。[通用模板](../mediawiki/Template-ChunkbaseNH.wikitext) · [PHP](../mediawiki/ChunkbaseNH/Hooks.php) · [OOUI](../mediawiki/ChunkbaseNH/resources/loader.js) · [灰机参数](../mediawiki/huiji/integration.js) |

## 对原报告其余判断的校正

| 线索 | 复核结果与 Wiki 影响 |
| --- | --- |
| 源码、生成文件与校准运行时混放 | 属实。`dist` 包含维护源码和 TeaVM 输出，完整发布显式合并 `runtime`。缺运行时构建失败符合发布契约；普通测试也必须依赖它才是日常维护负担。先标识维护入口与可复现输入，整体搬迁目录排在后面。[发布构建](../tools/build-release.mjs) |
| 多目标与历史文件 | 正式 Source、旧 Native、托管 iframe 与通用扩展的支持范围不同。复用两个旧页面标题有部署记录，现代 provider 还兼容旧 registry。改标题或归档脚本前应查回退用途。文件数量本身不能说明运行故障。[源码构建](../tools/build-huiji-source.mjs) · [部署记录](../mediawiki/huiji/SOURCE-DEPLOYMENT.md) |
| 文本改写、重复 provider 与全局状态 | 改写脆弱性已有浏览器对照。通用模块路径改写已使用 `es-module-lexer`，精确字符串主要集中在环境适配。两个 RWG2 wrapper 大量重复，Native 漏处理新版正是按路径枚举带来的维护成本。独立页与 embed 都会原地替换主世界元数据；灰机每张地图各有 iframe，尚未发现此处导致跨地图串种子。[依赖图](../tools/huiji-source-graph.mjs) · [嵌入入口](../dist/embed.js) |
| TeaVM 三实例与重编译 | 地形、出生点、刷怪笼需要隔离可变种子和缓存。两个 replay 均为按需动态导入，“每个 Worker 首屏固定下载且编译三份”超出证据。Java 源码插桩和生成 JS 优化器确实依赖固定形状，多处断言会在输入改变时阻止继续构建。应保留隔离与 JVM 对照，升级或准备做实例合并时再量峰值内存和耗时。[provider](../dist/packs/rwg2/provider.js) · [Java 插桩](../tools/compile-rwg2.py) · [JS 优化器](../tools/cpu-optimizer.mjs) |
| WebGPU 与 WebGL2 | 3.4 ms 对 0.4 ms 是历史 Lovelace 设备的一项计算测量，程序记录了 CPU 更快并回退。灰机源码构建剔除相关计算依赖。WebGL2 的每帧错误检查和视口外纹理删除都存在，但 MapView 初始 GPU 绘制模式为 off，当前 embed 入口没有开启它。没有证据把这些现象列为灰机拖动卡顿的根因。[历史基准](rwg2-gpu-verification-2026-11-01.json) · [绘制器](../dist/gpu-biome-renderer.js) · [MapView](../dist/map.js) |
| FIFO、刷怪笼与隐藏结构 | 原始区块和部分地标缓存按插入顺序淘汰，光栅和 Wiki 标记区域缓存命中会刷新顺序。刷怪笼确有 144 格邻域和线性邻近检查，隐藏的村庄等也必须参与排除。Wiki 另行分批发出地牢查询，`dungeonOnly` 会跳过首遍常规结构扫描。下界要塞、部分行星结构缺少按种类提前退出，页面末端仍会筛选标记。这些是可测的计算开销，未复现错图或超时。[RWG provider](../dist/engine/rwg-provider.js) · [地牢查询](../dist/engine/dungeon-query.js) · [原生结构](../dist/engine/native.js) · [标记缓存](../dist/engine/marker-cache.js) |
| 精度、生成器常量与配置 | 多处维护生成器名及别名属实，入口支持范围已有可观察差异。三角函数和幂函数存在于实现中，本次没有找到与 JVM 不一致的具体种子或坐标。`oreSeed` 进入随机数实现时已有 64 位收敛。算法语义变更应以能复现的差例及黄金对照为依据。[生成器表](../dist/engine/overworld.js) · [资源种子](../dist/engine/prospecting.js) |
| 切片测试、伪 DOM 与静态检查 | 17 个 Node 测试文件导入 `node:vm`，其中 12 个也出现 `slice` 或 `substring`；两类计数都不能直接等同于按源码切函数的数量。已看到以相邻函数名划界执行 `apply` 的具体用例，也有通过完整 bootstrap 消息交互的用例。静态检查会检查 HTML 本地引用与重复 ID，但 JS 中的 DOM ID 对照仅覆盖独立页，默认 CI 缺生成后的灰机页面在浏览器中的查询验收。[切片实例](../tests/wiki-audit-fixes.test.mjs) · [Wiki 测试环境](../tests/wiki-harness.mjs) · [静态检查](../tools/check.mjs) |
| Python 测试、压缩写法与 fixtures | Python 未进入该 CI。部分用例依赖构建好的 Java agent，其他用例会自建临时 JAR 或临时 `private-packs`，不能一概视为需要私有游戏数据。紧凑的调度代码会增加评审成本；现有黄金样本能识别算法回归，本次没有测到其体积造成稳定性问题。[导出测试](../tests/test_exporter.py) · [临时运行时测试](../tests/test_runtime_tools.py) |

## 验证记录

- 当前工作区，Node 24.22.3，默认 Node 套件 **733/733**。`check` 通过 501 个静态文件。Wiki 性能检查通过，Worker 首次静态依赖 10 个文件、52,415 字节，bootstrap 为 8,658 字节。该检查量的是源码体积。
- 同一源码的隔离副本可解析相同开发依赖，起始时不含 `runtime`、`artifacts`、`private-packs`。在同样允许本机回环连接的条件下，**730/733**，3 项失败、0 项标记为跳过。失败输入分别是 `runtime/`、生成的 `wiki/integration.js` 和 `release.json`。当前网页文件在这个工作树中含未跟踪内容，所以采用源码副本，未把结果当作远程 Actions 运行记录。
- 补齐本机校准运行时，生成贴图候选并重建，灰机 Source 的 186 个页面与现有本地发布目录逐页哈希一致。未提供匹配的已上传图集记录，完整本地预览包报告 `readyToPublish=false`。正式站按已部署清单做差异发布。标准灰机托管适配本地构建通过，完整静态发布及三个 ZIP 的完整性检查通过，164 组资源分片对照一致。
- Chrome 158 无头浏览器使用独立临时配置。灰机匿名 Source 场景使用种子 −47、2.9.1+、中心 (−11771, 5377)、缩放 4，以及未激活暮色传送池的固定 POI。基线收到包含 1 个位置的结果，格式改动副本收到 Worker 创建错误。Native 验证直接查询新包内的浏览器 Worker，分别覆盖出生点及刷怪笼。PHP 使用项目便携运行时调用真实解析函数。

此前记录的筛选重算、历史缓存恢复、挂起 Worker 占用整页许可已有对应修复或保护。当前代码仍保留同世界筛选复用、页面恢复、计算截止时间与离屏释放。这里复现的是其他边界上的失败。下一轮发布最小且可验证的收益，是让新包必须通过“匿名加载 → 返回已知标记”和“回退版本 → 执行隔离查询”这两项验收。[历史修复](wiki-audit-fixes-0.2.0.md) · [部署前检查](wiki-preflight-2026-09-24.md)
