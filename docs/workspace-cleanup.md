# 工作区清理记录

日期：2026-09-21。

## 起点与来源

此永久工作树登记为 `ChunkbaseNH-Wiki`，原目录名仍为 `Amidst-GTNH`。开始整理时，HEAD 为桌面版提交 `c5e09fedf99ee211b8073d38060b048fb4e03179`，工作区干净，处于 detached HEAD。本次没有切换分支、修改远端、提交或改动其他工作树。

本地 `Amidst-GTNH-Web` 项目中，同名子目录才是独立的 Web 仓库，其上游为 `Invalidcod3/Chunkbase-GTNH`，HEAD 为 `9b0119740ea16a1dc1b4f947d64874ae3a11bbb6`。本次按其 Git 跟踪文件清单复制当前工作副本，没有复制嵌套 `.git`。

Web 来源有 7 个未提交修改，均随副本保留：`dist/app.js`、`dist/index.html`、`dist/map.js`、`dist/theme-ui.js`、`dist/theme.css`、`docs/theme-layout.md`、`tests/device-compatibility.test.mjs`。因此本工作区的基础并不等同于该 Web 提交的纯净快照。

[upstream-snapshot.json](upstream-snapshot.json) 记录导入的 719 个 Web 文件、32 个本地运行时文件的 SHA-256，以及排除项。清单中的哈希对应导入瞬间，后续 Wiki 文档与项目元数据编辑会与它不同。运行时文件仍按上游规则被 Git 忽略。

## 已移除

移除当前工作树中的 917 个桌面版跟踪文件：

- `src/`：Java 桌面程序、Swing 界面、旧图标副本及桌面测试数据。
- `gtnh-worker/`：游戏内 Forge Worker 和对应构建、测试、诊断工具。
- `gradle/`、Gradle/Maven 根构建、Java 启动器与 `BUILDING.md`。
- `.settings/`、`.classpath`、`.project`、Eclipse 偏好及旧 Travis 配置。
- 桌面版 `docs/`、`tools/`、`biome/` 和配色示例；其中 `docs/`、`tools/` 由 Web 内容替代。

这些历史内容仍能从桌面版 Git 提交或上游项目取得。仅清理此工作树，未删除上游文件。

## 保留与导入

| 路径 | 原因 |
| --- | --- |
| `dist/` | 手工维护的 Web 源码；包括地图、Provider、Worker、素材、原界面和许可，不能按构建缓存删除 |
| `tests/` | 引擎、资源预测、渲染与调度的现有回归测试和参考数据 |
| `tools/` | 构建、检查、采集、校准和素材生成工具；保留后续更新环境的维护能力 |
| `docs/` | Web 架构、算法、历史校验依据，以及本次新增的 Wiki 迁移说明 |
| `deploy/`、`.github/` | 现有本地打包与持续检查需要的文件；不含部署凭据 |
| `runtime/` | 从校准预览只提取 `packs/` 和四个元数据文件，支持独立重建完整环境 |
| `LICENSE`、`dist/NOTICE.md` 等 | 上游与第三方来源、许可和归属信息 |

没有复制 `node_modules/`、旧 `artifacts/`、`.test-work/`、`reference/`、原始 `private-packs/`，也没有继承 `.openai/hosting.json` 的旧站点绑定。验证过程产生的新 `artifacts/` 为本工作区的可再生构建输出，受 `.gitignore` 管理。

`runtime/` 仅包含 28 个函数包文件及 `environment.json`、`build-info.json`、`display-revision.json`、`cpu-optimization.json`。它不是游戏实例或采集工作区副本。当前环境 ID 为 `041af20538180b0c6c3d034f0ce57278aa4502d3f773444f0576e8659aa609f7`。

## 后续清理边界

当前 `app.js` 依赖原页面的固定 DOM，地图也仍有全局节点查询；先保留页面与样式，待新 UI 和嵌入初始化器可运行后再删除旧控件。采集工具中的外部 Java、游戏路径与私有参考数据仅用于重新校准，不是浏览器运行依赖。此次未运行这些采集流程。
