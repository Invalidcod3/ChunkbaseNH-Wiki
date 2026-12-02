# OreUI 本地预览（2026-11-16）

## 地图右键与点位核查（2026-12-01）

在地图上右键可复制坐标或 TP 指令、缩放、返回原点、重载和冻结渲染。键盘可将焦点移到地图后按 Shift+F10，用方向键选操作。触屏可先点选图标，再点详情中的「⋯」。

在结构或矿脉图标上选择「核查点位」可打开结果面板。候选最多五项，按当前核查依据的出现频次排序。面板会说明依据是种子计算、地形估算还是实机样本。点选候选可定位，水平位置发生变化的结构会在地图上标蓝框。地图冻结时可从原菜单恢复。

本地样例使用 RWG-Alpha、种子 `2777967236474336022`，筛选邪术祭坛并定位到 `49, -393`。该点通过地基检查，面板依次列出「概率不刷新」和候选坐标 `49, 116, -393`。树木与结构生成顺序仍会影响实机结果。

灰机外层输入、下拉菜单和按钮调用 [站点 OreUI](https://gtnh.huijiwiki.com/wiki/Project:OreUI)；源码嵌入版的缩放按钮、详情框同步使用公共样式。底部显示中心坐标和“复制 / 网格 / 重载”按钮；坐标按 Enter 或离开输入框时定位，不再显示火箭按钮。网格默认开启，按钮显示按下状态；手机宽度下坐标和操作按钮分行。普通 MediaWiki OOUI 扩展与独立完整版页面尚未换肤。

初稿按照用户参考图整合为同一张地图卡片，去除参考图中属于 PS 的深色外围背景。左上标题“ChunkbaseNH / 种子地图”，右上按两行显示“维度 + 维度图标 + 名称”和“图层 + 图层图标 + 名称”，沿用现有系统字体。维度图标复用原项目贴图，图层图标使用原有 SVG。筛选、维度及图层下拉菜单使用紧凑宽度，群系输入在宽屏优先与它们同排，窄屏自然换行。生成模式菜单按最长选项确定宽度；当筛选、维度和图层均不可编辑时，移动到上方工具栏，否则留在底部。下方菜单最后一行始终显示“如需要更完整的种子地图体验，请前往 ChunkbaseNH”，链接至完整版站点。字体使用 Segoe UI / 苹方 / 微软雅黑的系统字体组合，覆盖 OreUI 的字体变量，不复制库源码。

地图右上角的“图例”保留原生展开/折叠操作，源码嵌入版通过公共 OreUI 按钮和面板样式绘制外观。面板仅保留当前筛选对应的图标或色块和名称；移除维度、图层、生成模式、网格间距与说明段落，折叠时不加载图例图片。点击或右键空白地图可查看方块坐标、群系名称和稳定 ID，并复制点位坐标；宽屏下详情与图例在地图顶端左右排列，手机上详情位于折叠图例下方。下界额外显示对应主世界坐标。触屏轻点使用相同入口，拖动不会触发选点。

## 模板参数

- `coords=271,-311` 指定初始地图中心；两个坐标均为 ±29,999,000 内的整数，允许逗号两侧留空格。优先于独立的 `x`、`z`，不锁定后续导航，重载保留读者当前视野。
- 复制中心坐标或任意选点时统一输出 `x ~ z`，可接在 `/tp` 后执行。
- 流体选点高亮实际点击的 16×16 区块，详情及复制使用该区块中心，并显示初始产量。流体图例保留贴图，外圈使用预测配置中与地图绘制完全相同的颜色。

图例默认按实际显示的种类数展开：1–3 项自动展开，超过 3 项或没有条目时收起。切换筛选、维度、图层或生成模式后重新计算默认状态；拖动、缩放和网格切换保留读者手动展开/收起的选择。作物筛选按匹配后的群系图例数计算，而非输入的作物 ID 数。

- `worldgen=rwg2` 固定为 RWG2 Smooth；`worldgen=rwg` 固定为 RWG-Alpha，优先于读者本地偏好且不覆盖偏好。参数留空时，仅主世界显示生成模式选择；切到其他维度隐藏，切回来恢复。
- `layer=biome` 使用原项目的群系高亮：`poi` 指定区域保留原色，其他区域变暗；省略 `poi` 显示全部。此图层不扫描结构或资源位置。
- `poi` 接受当前维度和生成模式目录中的群系、植被或作物稳定 ID、完整中英文名称；可用逗号组合，最多 32 项，结果取并集。植被沿用 ChunkbaseNH 网页版的 150 项数据，并补充 61 种潘马斯菜园作物，根据维度及 RWG/RWG2 生成规则转换为候选群系。未收录、当前模式不生成或名称不唯一的输入会明确报错，保留原地图。
- 可编辑的 `biome` 图层显示“群系 / 植被”输入框，输入完整 ID 或名称后按 Enter / 筛选，也可使用下拉菜单。空输入恢复全部（有文章范围时恢复文章指定范围）。图例显示匹配群系的颜色；筛选只表示可能生成，不定位单株。
- `filter=true` 保留文章指定的筛选范围，并允许读者在其中切换；未填写 `poi` 时可从全部目录选择。

```wikitext
{{ChunkbaseNH|dim=0|worldgen=rwg2|layer=biome|poi=Bamboo Forest,Woodland|filter=true}}
{{ChunkbaseNH|dim=0|worldgen=rwg|layer=biome|poi=Bamboo Forest}}
{{ChunkbaseNH|dim=0|worldgen=rwg2|layer=biome|poi=harvestcraft:watergarden|filter=true}}
{{ChunkbaseNH|dim=0|layer=biome|poi=ic2:rubber,minecraft:flower:4|filter=true}}
{{ChunkbaseNH|dim=0|layer=biome|poi=harvestcraft:tomatoItem,harvestcraft:riceItem|filter=true}}
```

模块与源码占位 HTML 都已传递 `worldgen`，构建输出同时包含更新后的 Module 和 Template 文件。

## 库与部署边界

- `Gadget_definition-ChunkbaseNH.json` 声明 `ext.gadget.OreUI` 依赖，基础 CSS 由该库的 `ext.gadget.OreUICSS` 依赖提供。
- 源码加载器优先使用已存在的 `window.OreUI`；可用时通过站点 ResourceLoader 加载公共模块。匿名环境缺少完整加载器时保留原生控件，不阻塞地图。嵌入页面通过本站 `/load.php?modules=ext.gadget.OreUICSS&only=styles` 引用样式。
- 项目仅维护控件调用、布局、图标和主题变量映射，不复制组件绘制和交互代码。动态选项和状态同步调用公开 `OreUI.init(root)`，不派发额外 change，不重复提交地图查询。
- 发布清单 `externalLibraries` 明确列出两个公共模块。XML 导入清单不包含任何 OreUI 库源码页面；不要重提或覆盖站点现有 OreUI 源码及零件定义。

## 本地启动

本地预览使用三份未修改的站点资源缓存：`.test-work/oreui-preview/OreUI.js`、`OreUI.css`、`OreUITheme.css`。它们来自 `Gadget:` 命名空间的 `action=raw&ctype=text/plain`，属于忽略目录，不进入 Git、Wiki 导入清单或发布归档。此缓存只替代本地服务器上的公共库请求。

```sh
node tools/build-huiji-source.mjs
node tools/serve-huiji-source.mjs --port=4189 --offline-assets --oreui
```

打开 http://127.0.0.1:4189/ 。可用查询参数模拟模板，例如 `/?seed=0&dim=0&worldgen=rwg2&layer=biome&poi=Bamboo%20Forest,Woodland&filter=true`。页顶不再提供配色或预览宽度菜单；本地评审可使用 `previewWidth=320` 或 `previewWidth=390` 模拟窄容器。`tools/oreui-preview.css` 提供预览宿主的颜色变量；正式 Wiki 使用自己的主题变量。本次没有上线。

## 检查范围

验证种子输入、下拉菜单、动态筛选、RWG2/Alpha 切换、状态回传、网格、坐标导航、宽屏及 390/320px 容器、浅色/深色/护眼显示。公共库适配的回归测试确认相机状态回传不会重复初始化、模式回滚会同步菜单、部署包不包含公共库源码。新增规则验证覆盖不同维度、同名 Oasis 标签、规则否定条件、组合 ID、文章范围、链接/重载恢复以及空白地图选点和复制。

## 植被规则来源

2026-11-16 对照 [ChunkbaseNH 已部署 v0.2.1](https://chunkbasenh.beyomoes.com/)；线上 `harvestcraft:watergarden` 返回 13 个候选群系，本地结果一致。移植同源 Web 项目的 `dist/biome-search.js` 和 `dist/data/vegetation-catalog.js`，植被规则及来源信息原样保留；搜索模块随后接入下述作物索引。不包含其独立侧栏或植被贴图。

- `biome-search.js` 原始移植快照 SHA-256：`762a536644401234f42d8f52cf0fe0fe1115856015779c802b77adfefd5a81b5`
- `vegetation-catalog.js` SHA-256：`6f86d4de56d4167288b7c53c9e9f8092a2787227cc1888a6e14cf87573f78d4f`

## 潘马斯作物 ID

`dist/data/harvestcraft-crops.js` 从 GTNH 2.9.0 随包 HarvestCraft 1.3.15-GTNH 的 `BlockGarden.getDropList` 提取作物到菜园的关系，再复用现有菜园生成规则。当前 12 类菜园共 61 种植物产物，包含 181 个真实产物、种子、作物方块 ID（忽略大小写）。同一作物的别名统一保存为产物 ID，链接、重载、文章范围筛选保持一致。产出菜园显示在筛选选项中，图例只保留群系色块。

| 输入示例 | 规范产物 ID | 产出菜园 |
| --- | --- | --- |
| `harvestcraft:tomatoItem`、`harvestcraft:tomatoseedItem`、`harvestcraft:pamtomatoCrop` | `harvestcraft:tomatoItem` | 茎秆菜园 |
| `harvestcraft:riceItem`、`harvestcraft:riceseedItem`、`harvestcraft:pamriceCrop` | `harvestcraft:riceItem` | 水生菜园 |
| `harvestcraft:cottonItem`、`harvestcraft:cottonseedItem` | `harvestcraft:cottonItem` | 纺织菜园 |
| `harvestcraft:coffeeseedItem` | `harvestcraft:coffeebeanItem` | 香草菜园 |
| `harvestcraft:teaseedItem` | `harvestcraft:tealeafItem` | 香草菜园 |

菜园默认掉落产物，种子 ID 在此作为同种作物的检索别名，不表示菜园直接掉落种子。食用根与香料叶虽共用种植方块，仍保留独立产物；种子和方块 ID 对应香料叶。无菜园产出的物品（例如果树果实、熟食和向日葵籽）不猜测菜园来源；果树仍可用原有树种 ID 筛选。水生菜园的水产掉落不归入作物索引。地图显示的是可能生成这些菜园的群系，实际菜园位置及随机掉落需在游戏确认。

复现命令：`node tools/import-harvestcraft-crops.mjs <vegetation-audit目录> <ItemRegistry.java路径>`。审计输入是 CFR 0.152 的反编译结果（`BlockGarden.java`、`BlockRegistry.java`、`ItemRegistry.java`）、模组中英文语言文件及默认 `harvestcraft.cfg`。生成器校验原版 JAR SHA-256 为 `c5f5c10bca3448c65749b7bd5adb9fa803d40cabc4e07fd3a401a01eff3ac732`，并在输出中记录所有输入哈希；游戏 JAR 和反编译全文留在忽略目录。配置依据 [GTNH 2.9.0 配置](https://github.com/GTNewHorizons/GT-New-Horizons-Modpack/blob/2.9.0/config/harvestcraft.cfg)：`gardensdropSeeds=false`、`enablecropspecialplanting=false`。
