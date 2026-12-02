# Wiki 专用调用层部署（2026-09-22）

此版本按用户确认的范围部署：原有 Wiki 参数、控件和地图调用层。完整网页 `app.js`、`index.html`、侧栏、设置、导出界面、字体、维度立体图标均不在发布清单内。旧 `NATIVE-DEPLOYMENT.md` 所述整包版本仅用于回退。

## 本地回归

普通开发使用 `pnpm install --frozen-lockfile` 和 `pnpm test`。已有校准 `runtime/` 时运行 `pnpm run verify:huiji`，该命令重建源码版与 Native 回退包，检查资源清单和矿物纹理，再用独立的无头 Chrome 访问本机匿名预览。可通过 `CHROME_BIN` 指定 Chromium 或 Chrome 可执行文件。

验收等待种子 −47 的地图返回标记，并在两种包中检查 (−11771, 5377) 的未激活暮色传送池，以及两个 Smooth 版本的出生点与刷怪笼查询。构建结果在本地 `artifacts/`。

## 2026-12-02 点位核查和地图右键菜单

灰机正式入口已启用 `20261201-point-verification`。本次通过 Chrome 保存了 103 个 v2 资源页和 1 个 HTML 入口，沿用线上图集及清单中已有的 v1 资源。旧 HTML 入口为修订 1093918。源码页采用原位更新，回退时还需恢复相应依赖页的前一修订。[资源清单修订 1322314](https://gtnh.huijiwiki.com/wiki/Special:Diff/1322314) · [正式入口修订 1322320](https://gtnh.huijiwiki.com/wiki/Special:Diff/1322320)

普通沙盒已加载新版地图。在 Wiki 文章预览中，以种子 `2777967236474336022`、`worldgen=rwg`、中心 `49,-393`、缩放 `4` 右键核查邪术祭坛，面板列出“概率不刷新”和 `49, 116, -393`。两个图标实际复制出 `49, 116, -393` 和 `/tp 49 116 -393`。关闭叉号在按钮中水平、垂直居中，与 TP 图标同列，点击后面板关闭。[Wiki 沙盒](https://gtnh.huijiwiki.com/wiki/Project:沙盒)

## 2026-11-22 主世界生成与传送池速查表

正式站继续使用 v2 的现有源码页。两个 Smooth 版本各自按需加载，2.9.1+ 使用 RWG2 2.0.9。新用户默认选择 2.9.1+，保存过的生成模式优先。固定参数 `worldgen=rwg2` 仍指向 2.9.0，`worldgen=rwg2-291` 指向 2.9.1+。

正式模板的主世界结构表列出了两种暮色传送池。在线上模板预览中，用示例种子 `-47` 点选 `(-11771, 5377)`，地图返回“未激活暮色传送池”，高度为 64。更新复用了已有的 Wiki 页面和图集。

## 2026-11-18 正式站原位更新

正式入口使用 `Gadget:ChunkbaseNH/wiki-source-v2/`。性能更新直接编辑该路径下的 11 个已有源码页，修订号为 1075186–1075196。正式模板的嵌入入口现加载 `embed.js&…&version=20261118-map-performance`。线上示例已验证群系、缩放和下界要塞标记。

日常更新使用现有页面标题。先以线上清单为准匹配资源路径，包括仍复用的 v1 文件，然后核对当前修订，只保存实际改动的源码。先更新兼容的依赖，再更新调用方。模板、HTML、Lua 和图集只在相应内容发生变化时更新。`node tools/build-huiji-source.mjs` 生成完整本地预览，正式站按差异发布。本次 `artifacts/chunkbasenh-huiji-map-performance.zip` 仅含线上 11 页的原位更新和修订清单。

## 2026-09 部署记录

- 普通测试地址：https://gtnh.huijiwiki.com/wiki/Project:沙盒
- 入口：`Html:ChunkbaseNH` → `Gadget:ChunkbaseNH/wiki-source-v1/loader.js`
- 参数传递：`Module:ChunkbaseNH`，包括 `filter`。
- 原 Wiki 控件：`wiki/integration.js`、`wiki/controls.js`、`wiki/bootstrap.js`，分别保存。独立命名空间避免与旧零件同时加载时互相覆盖。
- 地图：`embed.html`、`embed.css`、`embed.js`；同源隔离文档与原 `chunkbasenh-v1` 消息协议。
- 计算：独立 ES module Worker；函数包及维度/图层 JSON 按需读取本站源码页。
- 共 170 个运行所需源码、数据、样式和许可页面：71 个 JS、91 个 JSON、2 个 CSS、1 个 HTML、1 个 SVG、4 个许可/来源文件。
- 复用 34 个本站文件（流体和结构图标）；矿脉平面纹理不再替换成物品立方渲染图。173 个原尺寸图标使用 `File:ChunkbaseNH-supplement-5f6edc4437a4.png`（125,433 字节），不包含完整网页素材。图标读取为 Blob，程序和数据无 Base64 整包。
- 发布资源版本为 `20260924-4`，同一次发布的入口、模块和资源目录使用一致的版本参数，避免浏览器混用旧脚本。
- Wiki 控件使用私有事件总线和原生 DOM，不依赖匿名页面中可能尚未就绪的 `mw.loader.using`、`mw.hook` 或 jQuery；通过 MutationObserver 处理后插入的模板。
- 排除 219 个发行目录文件；完整清单和依赖理由见 `artifacts/huiji-source/release.json`。许可证/来源说明虽非运行依赖，仍保留。

### 2026-09 首次完整部署步骤

1. `node tools/prepare-huiji-textures.mjs` 生成贴图名称匹配清单；维护 `wiki-textures.json` 中已通过 Wiki imageinfo 核实的文件。矿物物品名称仅用于立方图，不可用于 flat 纹理。重定向文件必须保留 imageinfo 返回的实际文件名。
2. `node tools/build-huiji-source.mjs` 追踪 Wiki 入口依赖，保留静态和延迟导入，生成独立页面及导入 XML。原文件结构、注释和函数保留；仅修改 Wiki 路径、图片来源、入口参数和无法由 Wiki 控件启用的 GPU 计算通道。原 CPU 算法保持一致。
3. 若补充图标发生变化，在 Wiki 上传生成的 PNG，将真实 URL 写入 `artifacts/huiji-source/atlas-upload.json` 后重新构建。
4. `source-pages.xml` 是 MediaWiki 批量导入的传输文件，不是浏览器执行的合并脚本。使用 Special:Import 导入至默认位置，各文件形成独立可编辑源码页。只导入本次 release 清单；不要上传整个输出目录（可能包含旧构建文件）。
5. 验证后用 `Html-ChunkbaseNH.source.html` 的构建结果切换 Html 入口。模板继续通过 Lua 传入参数；现有参数和中英对照表保留。文章可能需要刷新解析缓存。

## 验证记录

- 2026-09-24 部署前检查：632 项自动检查通过；修复离屏区域缓存回收、启动资源并行下载、资源正文超时、重载/移除时取消旧页面请求、节点替换后的安全清理和窄屏占位空白。72 项更新成功导入；普通沙盒确认版本 `20260924-4`，要塞筛选及重新载入正常。详情见 `docs/wiki-preflight-2026-09-24.md`。

- 2026-09-24：626 项自动检查通过；覆盖无 MediaWiki 运行库/不完整加载器启动、重复模板、256px 图片按原始标记尺寸显示、平面矿石纹理逐像素一致、入口依赖裁剪和预测数据不变。
- Wiki 独立源码验证页：种子 0、主世界 AE2 筛选显示 21 个位置；矿脉图层显示 4,600 个位置（与当时视口有关），无地图控制台错误。
- 普通沙盒已确认引用 `wiki-source-v1`，没有启用 flag；固定参数隐藏对应控件，筛选及火箭定位可用。
- 图片 CDN 确认 `Access-Control-Allow-Origin: *`，绘图图片在设置 src 前启用 anonymous CORS。
- 旧程序包未删除，可通过恢复 Html 修订 721438 回退。当前版本运行不再读取旧 package 页面。
- 2026-09-24 经用户同意退出内置浏览器 Wiki 账号；退出页确认成功，页面显示登录/注册。重新打开无 flag 沙盒，地图、要塞筛选及小尺寸末影之眼正常；匿名测试页切换矿脉和缩放正常，显示平面纹理。
- 对旧映射的 123 张公开图片完整读取检查，均为 256×256 单图；修复 13 项重定向文件名错误。当前不再使用其中的矿石立方渲染图。
