# ChunkbaseNH MediaWiki 接入与本地 Demo

已实现：`Template:ChunkbaseNH → #chunkbasenh 解析函数 → OOUI 控件 → embed.html → 原 Web 引擎`。计算在浏览器完成，PHP 只校验模板参数并输出容器。当前环境为 MediaWiki 1.43.9、PHP 8.3.33、SQLite、Vector 2022；尚未部署生产。

## 模板参数

```wikitext
{{ChunkbaseNH|dim=0|layer=structure|poi=AE2_METEORITE,VILLAGE|zoom=1}}
{{ChunkbaseNH|dim=0|layer=ore|zoom=2}}
{{ChunkbaseNH|dim=0|layer=fluid|poi=oil|zoom=2}}
{{ChunkbaseNH}}
```

| 参数 | 取值与缺省行为 |
| --- | --- |
| `dim` | 数字维度 ID，默认 `0`；包含负数，按安装的环境目录解析 |
| `layer` | `structure`、`ore`、`fluid`、`biome`，支持复数和中文别名，默认结构 |
| `coords` | 初始中心坐标，如 `271,-311`，优先于单独的 x 和 z |
| `worldgen` | `rwg`、`rwg2`、`rwg2-291` 分别固定 RWG-Alpha、2.9.0 和 2.9.1+ 主世界生成模式 |
| `poi` | 当前维度、图层的英文 ID 优先（不区分大小写），兼容精确中英文名称；多个 POI 用逗号分隔，显示并集并去重，最多 32 项。省略为全部；任意未知项或歧义名称报错 |
| `zoom` | 相对于每方块 0.25 CSS 像素的倍数，默认 `1`，范围 `0.125–32` |
| `seed` | 可选初始种子；未指定时由浏览器为每张地图随机生成，显式 `seed=0` 保持为 0；保留完整有符号 64 位整数精度 |
| `x`、`z` | 可选初始中心，默认 `0`；支持 ±29,999,000 内的整数 |

**明确填写了非空 `dim`、`layer`、`poi`、`seed` 时，对应控件隐藏。**添加 `filter=true` 可显示 POI 筛选控件，选择全部指定 POI 或其中一种；“全部”不会超出模板指定范围。适用于结构、矿脉、流体，兼容中文别名。默认 `filter=false` 保持原行为，省略 POI 时照常显示全部可用选项。省略与空值使用默认值并保留控件。`zoom` 数字输入框始终不显示，只设置初始缩放，不限制之后缩放。`x`、`z` 同样只决定初始位置，不锁定相机。

例如陨石模板已指定维度、图层与 POI，顶部只显示种子输入和骰子按钮。矿脉模板没有指定 `poi`，因此仍提供矿脉选择。全部四项控件均固定时，整个表单栏隐藏。

## 交互与生命周期

- 鼠标可直接拖动地图和点击位置，不需要先进入操作模式。
- 未指定种子时，首次挂载使用同一个安全随机数生成器初始化；不会在 PHP 解析缓存中固定随机结果。离屏恢复与刷新地图保留当前种子，重新打开页面才重新随机。`seed=0` 与省略 seed 区分处理。
- 桌面端右下角显示鼠标所指位置的生物群系，移出后显示中心位置；沿用已加载底图，不新增查询，窄屏隐藏。
- 种子输入框旁的 `Reroll` 使用浏览器安全随机数生成有符号 64 位种子并立即载入；种子由模板固定时一并隐藏。
- 鼠标位于地图上时滚轮直接缩放；移到地图外时滚动文章。也可使用加减按钮。触屏保留单指纵向阅读滚动，可横向拖动和使用加减按钮。
- 地图获得键盘焦点后，方向键与加减键可用，Esc 把焦点交回文章。
- 每张地图独立保存本次页面会话状态，不读写独立站偏好，不使用本地存储保存种子。
- 接近可视区域才加载，每张地图独立 Worker；整页按任务分配一个或两个计算名额，不限制可显示的地图数量。离屏暂停渲染并保留最后画面，最近离屏引擎最多保留 15 秒；页面隐藏立即释放。容器移除时销毁 iframe。
- `wikipage.content` 重复触发不会重复挂载。跨窗口消息同时检查发送窗口、来源和协议名称。
- UI 使用 MediaWiki 随附的 OOUI；画布独立在 iframe 中，原网站全局样式不会进入 Wiki。

## 本地 Demo

Windows PowerShell：

```powershell
./tools/download-demo.ps1
node tools/setup-demo.mjs
node tools/start-demo.mjs
```

第一步下载 [MediaWiki 官方发行包](https://releases.wikimedia.org/mediawiki/1.43/)和 [PHP 官方 Windows 二进制](https://downloads.php.net/~windows/releases/releases.json)，PHP 包按固定 SHA-256 校验。不需要 Docker，也可自行准备指定版本到 `.demo/`。

- Wiki：[首页](http://127.0.0.1:8088/index.php?title=Main_Page)，提供结构、矿脉、流体、多地图、错误参数演示。
- 地图资源：`http://127.0.0.1:4174/`，开发服务器叠加 `dist/` 与 `runtime/`，不暴露整个工作区。
- 数据库：`.demo/data/`；本地管理员 `DemoAdmin`，随机密码在 `.demo/admin-password.txt`。默认禁止匿名编辑与注册。
- 停止：在启动演示的终端按 Ctrl+C，不删除数据。
- 修改扩展或模板后运行 `npm run demo:setup` 再刷新。此命令会覆盖演示页及演示模板，保留用户自建页面和原账户，并处理模板缓存。

`.demo/`、数据库、LocalSettings.php 和本地密码不进入 Git 或发布源码 ZIP。

## 部署接入（本轮未执行）

当前交付以 [Wiki 部署说明](wiki-deployment.md) 为准；0.2.0 已提供独立的 `chunkbasenh-mediawiki.zip`，其中配置示例自动固定匹配的地图资源版本。

1. 执行 `npm run build:release` 和 `npm run verify:release`。源码包含 `mediawiki/` 与匹配的 `runtime/`，网页包包含 `embed.html`。
2. 将整个静态包放到固定 HTTPS 来源，保留 `v/<内容摘要>/` 下的相对布局及根目录入口。根入口自动进入对应版本；版本资源使用长期缓存。更新时保留仍被旧页面使用的历史版本，详见 [加载与缓存](wiki-performance.md)。
3. 将 `mediawiki/ChunkbaseNH/` 复制到目标 Wiki 的 `extensions/ChunkbaseNH/`。
4. 管理员在 LocalSettings.php 添加：

```php
wfLoadExtension( 'ChunkbaseNH' );
$wgChunkbaseNHEmbedUrl = 'https://maps.example.org/v/<构建摘要>/embed.html';
```

5. 将 `mediawiki/Template-ChunkbaseNH.wikitext` 导入 `Template:ChunkbaseNH`。该模板依赖本扩展。
6. 先在测试 Wiki 核验来源许可、主题、移动端和文章预览，再考虑生产。响应头和 Wiki CSP 应允许实际部署来源。

模板编辑者只能设置数据参数，不能覆盖嵌入地址或运行时 URL。入口由管理员配置，地图资源版本与 GTNH 环境应共同固定。

## 验证

```sh
npm test
npm run check
php tests/mediawiki-parser.test.php
npm run build:release
npm run verify:release
```

本机便携 PHP 为 `.demo/php/php.exe`。参数测试覆盖维度映射、长种子、POI 别名/重名/跨图层、缩放和坐标边界；PHP 测试覆盖转义、参数限制、显式值与缺省值的区分、ResourceLoader 登记。

参考：[模板命名参数](https://www.mediawiki.org/wiki/Help:Templates)、[命令行安装](https://www.mediawiki.org/wiki/Manual:Install.php)。目标是 Minecraft Wiki 一类文章内地图体验，不承诺与其数值协议逐项兼容。

