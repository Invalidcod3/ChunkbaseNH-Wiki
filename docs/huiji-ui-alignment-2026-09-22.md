# 灰机地图 UI 与原项目对齐

参考任务：`01a0c45e-a18d-76b3-bb4d-b83d6aa47d3b`《整理文件并拆分为MediaWiki模块》。以该任务最后确认的 MediaWiki 布局为准。

## 最终界面

- 顶部：种子、随机图标、筛选、维度、图层；固定参数继续隐藏对应控件，窄屏允许两行。
- 底部：X、Z、火箭定位、复制坐标、网格图标，刷新靠右；保持单行。
- 控件为 40px，图标为 22px；保留原项目深蓝配色与较柔和的高亮。
- 移除品牌标题、版本标题、完整地图链接和位置数量底栏。错误提示仍可显示，Esc 从地图回到可聚焦的操作栏。
- 网格采用桌面/窄屏统一图标，亮色背景与边框表示开启。
- 原版独立网页也增加火箭定位按钮；鼠标及键盘操作不会在提交前因失焦丢失正在编辑的坐标。

## 配色与图标

| 项目 | 最终值 |
| --- | --- |
| Shield | `#214E3A`（墨绿色） |
| Lush Swamp | `#39998B`（青绿色） |
| Bayou | `#68B02D`（用户指定） |
| 原版地牢 / VANILLA_SPAWNER_DUNGEON | `vanilla_spawner_dungeon.png`（恢复原图标） |
| 要塞 / STRONGHOLD | `ender_eye.png`（末影之眼） |

配色在生物群系注册时统一覆盖，地图、图例及使用同一调色板的导出保持一致；不修改世界生成算法或校准数据。

## 手动同步到其他项目

- 配色：`dist/engine/biome-registry.js`。
- 地牢与要塞图标映射：`dist/marker-assets.js`，复用已有的原地牢图标和 `dist/assets/ender_eye.png`。
- 独立网页定位按钮：`dist/index.html`、`dist/theme.css`、`dist/theme-ui.js`、`dist/assets/ui/rocket.svg`。
- 原 MediaWiki 扩展定位及网格：`mediawiki/ChunkbaseNH/resources/loader.js`、`style.css`、`icons/rocket.svg`。
- 灰机专用适配：`mediawiki/huiji/controls.js`、`ChunkbaseNH.css`、`integration.js` 和 `tools/build-huiji.mjs`。构建器把小型 SVG 图标内嵌到样式，避免跨域 CSS mask 的资源依赖。

以上修改均位于当前工作树；未操作其他两个项目的仓库。

## 发布与检查

- 公开测试站沿用原 Sites 项目，最新版路径为 `/v/8ff74c6117521332f780/embed.html`。保留旧版本资源，便于缓存中的旧零件继续运行。
- 灰机脚本修订 `721337`，样式修订 `721340`；未改 Common.js、模板或沙盒正文。线上调试入口已确认加载上述版本资源，结构/矿脉渲染、X=-1024 火箭定位及图标网格切换成功，标题和常规底栏不再显示。
- Sites 已发布版本 4，源码提交 `9380c970130de137ce4d10c4a6be374ccfc57dc1`。普通地址的缓存更新仍由维基控制，本次线上验收使用调试入口。
- 自动测试 613 项通过，启动资源预算与发布包校验通过。
- 本地浏览器检查了鼠标定位、Tab/Enter 定位、图标网格切换、无品牌/底栏，以及 320px 容器内底部单行且无横向溢出。
- 320px 为桌面浏览器中的文章容器宽度检查，不代表手机真机测试。

## 图标更正

按用户后续确认，原版地牢恢复 `vanilla_spawner_dungeon.png`，要塞改用 `ender_eye.png`。两条映射及图片文件已核验，发布包校验通过。

此次资源版本为 `49b6cf22a9c90b34033f`，Sites 版本 5、源码提交 `567f9290e192f9993981298a8c513d5bca027fa2`；维基脚本修订 `721385` 仅替换版本地址，样式保持 `721340`。
