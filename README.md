# ChunkbaseNH-Wiki

面向 MediaWiki 文章嵌入的 GTNH 种子地图工作区，继承关系为：

`Amidst-GTNH → Amidst-GTNH-Web（Chunkbase-GTNH）→ ChunkbaseNH-Wiki`

当前已实现 MediaWiki 模板、薄扩展、原生 OOUI 控件和独立地图嵌入入口；本地 Demo 使用 MediaWiki 1.43.9 的 Vector 2022 皮肤。原独立网页保留作为引擎验证与 UI 重绘参考。尚未部署到生产。

调用方式：

```wikitext
{{ChunkbaseNH|dim=[维度ID]|layer=[图层]|poi=[结构名/流体名/矿脉名]|zoom=[放大倍数]}}
```

上面的方括号表示占位说明。显式填写 `dim`、`layer`、`poi`（以及可选 `seed`）后隐藏对应控件；省略或留空时允许读者选择。POI 优先使用英文 ID，兼容中文名称，多项用逗号分隔；`filter=true` 显示限定于这些 POI 的筛选菜单。未指定种子时随机初始化。放大倍数输入框始终隐藏，地图可直接拖动，使用加减按钮或滚轮缩放。

## 部署准备（0.2.0）

执行 `npm run build:release` 和 `npm run verify:release`，得到独立 Wiki 安装包、匹配的静态地图包、完整可重建源码包及校验和。详见 [Wiki 部署、验收与回滚](docs/wiki-deployment.md)。生产不需要运行本地 Demo 或上传整个源码工作区。

源码职责：`mediawiki/` 负责解析函数、控件与模板；`dist/` 是地图维护源码；`tests/` 是回归检查；`tools/` 保留构建、校准与维护工具；`docs/` 区分当前部署说明和历史审计。`runtime/` 是本机校准运行时，`.demo/` 是本地演示和临时验证，`artifacts/` 是可重新生成的交付物，后三者不进入 Git。安装包通过明确文件清单与源码、演示环境隔离。

## Demo Wiki

当前本地演示入口：[ChunkbaseNH Demo](http://127.0.0.1:8088/index.php?title=Main_Page)。

```sh
npm run demo:setup
npm run demo
```

首次在 Windows 安装演示环境时，先执行 `tools/download-demo.ps1`，从官方来源下载便携 PHP 和 MediaWiki。依赖、SQLite 数据库及本地账户信息位于被 Git 忽略的 `.demo/`。演示仅监听本机，不更改系统 PHP 或生产 Wiki。

安装、参数和操作说明见 [MediaWiki 接入文档](docs/mediawiki-migration.md)。

- [本次清理与来源记录](docs/workspace-cleanup.md)
- [导入文件校验清单](docs/upstream-snapshot.json)
- [继承的 Web 文档索引](docs/index.md)
- [村庄预测算法同步](docs/village-prediction.md)
- [RWG2 Smooth 移植与底部模式选择](docs/rwg2-wiki-port.md)

## 本工作区使用方法

需要 Node.js 22 或以上版本，无需安装第三方 npm 运行依赖：

```sh
npm run dev
npm run check
npm test
```

`npm run dev` 在 `http://127.0.0.1:4173/` 提供 `dist/` 基础引擎。完整环境的函数包保存在本地 `runtime/`，不纳入 Git；基础引擎不能替代完整环境。

```sh
npm run build:release
npm run verify:release
```

完整构建会将当前 `dist/` 与 `runtime/` 合并到 `artifacts/release-build-*/cloudflare/`，具体路径写入 `artifacts/release-report.json`。构建不会发布网站。当前 ZIP 文件名沿用上游的 `chunkbase-gtnh-*`，Wiki 专用打包将在嵌入入口实现后调整。

本地已从 Web 工作区复制 GTNH 2.9.0-beta-3 对应的浏览器函数包；新克隆本工作区时，仍需取得匹配的 `runtime/`。完整构建源码 ZIP 会携带它。

## 继承的 Web 基础

面向 GregTech: New Horizons 的浏览器种子地图。提供生物群系、结构、矿脉与流体筛选；地图计算在浏览器内完成，无需应用后端。

- 完整校准包包含 GTNH 2.9.0-beta-3 环境的 42 个维度底图与 41 个资源维度。
- 兴趣点、矿脉、流体、生物群系筛选，Roguelike 地牢按八种类型独立筛选。
- Amidst 风格图标、坐标网格与点位信息；双击 X/Z 编辑坐标并跳转。
- GPU 加速、计算线程数与算力分配设置；中文和英文界面。
- 深色界面、可折叠筛选面板、浏览器本地偏好保存；窄屏仅作基础适配。

预测基于所附环境的生成规则，不能保证与不同模组版本、配置、已生成区块或存档修改一致。部分结构显示候选位置。导出与存档导入的底层代码保留，当前界面暂不提供入口。

改变游戏环境需要重新采集与校准，见 [环境重建](docs/local-delivery.md)；继承的打包流程见 [发布说明](docs/release.md)。

## 目录

Wiki 嵌入的按需加载、版本缓存、线程生命周期和对照验证见 [Wiki 性能说明](docs/wiki-performance.md)。

| 目录 | 内容 |
| --- | --- |
| `dist/` | 手工维护的网页源码、引擎和界面素材，不是可删除的构建缓存 |
| `tests/` | 可独立运行的 Node.js 回归测试与固定参考数据 |
| `tools/` | 构建、验证、采集和素材导入工具；采集工具的外部依赖见对应文档 |
| `deploy/cloudflare/` | Cloudflare 响应头和 404 页面 |
| `docs/` | 架构、功能、验证与历史开发记录 |
| `runtime/` | 完整源码发布附件中附带的已编译浏览器函数及必要环境数据 |

游戏 JAR、存档、原始采集会话、连接凭据、编译缓存和本机诊断文件不进入发布包。

## 制作与许可

网页作者：**InvalidCode**。基于 [Amidst-GTNH](https://github.com/Invalidcod3/Amidst-GTNH) 与 Amidst 的工作；Amidst 原作者为 Skidoodle（skiphs），并包含其他贡献者的工作。感谢 GTNH、各模组作者及维护团队，矿物译名参考 Kiwi 的 [Translation-of-GTNH](https://github.com/Kiwi233/Translation-of-GTNH)。

网页代码遵循 [GPL-3.0](LICENSE)。第三方代码、素材与译文保留各自来源及许可，详见 [来源说明](dist/NOTICE.md)。
