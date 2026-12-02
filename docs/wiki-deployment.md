# ChunkbaseNH 0.2.0：Wiki 部署与回滚

这是部署准备包，不代表已部署到生产。扩展声明要求 MediaWiki 1.43 及以上；当前实际验证环境为 MediaWiki 1.43.9、PHP 8.3、Vector 2022。其他皮肤与版本需在目标测试站验收。已有 Wiki 无需安装本地 Demo 的 PHP、数据库或账户。

## 交付内容

| 文件 | 用途 |
| --- | --- |
| chunkbasenh-mediawiki.zip | Wiki 安装包：ChunkbaseNH 扩展、模板、配置示例、release.json 与本说明 |
| chunkbase-gtnh-cloudflare.zip | 匹配的完整静态地图资源；保留文件相对路径，也可部署到其他静态服务器 |
| chunkbase-gtnh-source.zip | 可重建源码及校准运行时，供维护者保存，不要上传到 Wiki 公共目录 |
| RELEASE-SHA256SUMS.txt | 三个归档的 SHA-256 校验和 |

安装包中的 release.json 给出地图内容版本、准确的 embed 路径、扩展版本和环境标识。LocalSettings.example.php 已填入同一版本路径，只需把示例域名换成实际静态站域名；不要覆盖 Wiki 原有 LocalSettings.php。

## 安装

1. 备份现有 Wiki 配置、同名扩展和 Template:ChunkbaseNH 模板修订。确认有安装扩展和编辑模板的权限。
2. 部署完整静态地图包到 HTTPS 静态站。可使用专用子域名；保留 `v/<摘要>/` 目录，确保 JS、JSON、SVG、PNG 返回正确的类型，不要把资源 404 改成 HTML 首页。
3. 将安装包中的 `ChunkbaseNH` 文件夹放到目标 Wiki 的 `extensions/ChunkbaseNH`。本扩展只注册解析函数和前端资源，没有自定义数据库表。
4. 将配置示例中的两条设置合并进现有 LocalSettings.php，设置实际域名；始终引用示例中已固定版本的 embed.html。扩展升级与静态地图版本配套发布。
5. 将 Template-ChunkbaseNH.wikitext 的完整内容粘贴到 `Template:ChunkbaseNH`（中文 Wiki 可使用 `模板:ChunkbaseNH`）。这需要本扩展，不需要 Lua/Scribunto。
6. 先在测试文章执行下列验收，再切换正式文章。模板/扩展更新后按站点既有运维流程刷新相关解析缓存和 ResourceLoader 缓存；不要通过删除全站数据库表处理缓存。

若站点使用 CSP，Wiki 的 frame-src 应允许实际地图来源；地图来源需允许其同源脚本、模块 Worker、图片和资源请求，frame-ancestors 应允许目标 Wiki。不要为了嵌入而整体关闭 CSP。静态服务器的 X-Frame-Options 也不能拒绝目标 Wiki 的跨来源嵌入。

版本目录使用长期 immutable 缓存，入口和清单重新验证；生产服务器应启用 gzip/Brotli。随包 `_headers` 是静态主机配置文件，其他服务器需设置等效响应头。无需开放工作区、游戏实例、原始采集数据或服务器端种子计算接口。

## 验收文章

```wikitext
{{ChunkbaseNH|dim=0|layer=structure|poi=AE2_METEORITE,VILLAGE|filter=true}}
{{ChunkbaseNH|layer=fluid}}
{{ChunkbaseNH|dim=0|layer=ore|seed=0}}
```

- 第一张初始显示两类 POI；可选择村庄，再回到全部；只切换 POI 不应清空底图。刷新地图保留当前筛选，种子默认随机。
- 第二张只提供支持流体的维度，下界不应出现。固定种子 0 的第三张不显示种子控件。
- 检查网格鼠标点击与键盘焦点、坐标输入与复制、拖动和滚轮缩放、窄屏布局、同页多图、离屏返回以及浏览器后退恢复。
- 正在输入种子时，地图状态回传不应覆盖草稿；无效输入应给出错误并保留可修改内容。
- 初始配置/目录加载及已获准的计算请求超过 120 秒未完成，会终止对应操作；计算引擎先停止再归还名额，其他地图可以继续。地图保持最后画面并提示重载。该上限用于故障恢复，不是正常加载时长承诺；极慢设备可能需要重新载入或缩小查询范围。
- 生产验收使用普通页面地址，不带 `debug=1`；同时检查冷缓存与再次访问。记录地图资源之外的 Wiki/OOUI 开销。模拟网络失败后恢复，确认错误提示和重载可用。

## 更新与回滚

保留上一版扩展文件、配置入口和模板修订。先发布新的静态版本，再在测试站验证配套扩展/模板，最后切换正式 Wiki 的固定版本入口。**不要覆盖已有内容摘要目录中的文件。**

如果静态部署会替换整个站点，必须同时保留仍可能被打开页面使用的旧 `v/<摘要>/` 目录，或为每个版本使用稳定独立地址；否则旧页面懒加载资源时会遇到 404。只保存旧部署记录但让相同域名的旧路径消失，并不能保护已经打开的页面。

回滚时恢复上一版扩展、模板修订和对应 embed URL，然后按站点流程刷新受影响页面缓存。保留失败版本用于排查，不需要改动 Wiki 内容数据库结构。

## 维护者重建

在完整源码包根目录使用 Node.js 22+：`npm run check`、`npm test`、`php tests/mediawiki-parser.test.php`，然后 `npm run build:release`、`npm run verify:release`。校准运行时位于 runtime/，开发目录中的 dist/ 是维护源码，不是可删除的临时输出。

`.demo/`、账户密码、数据库、开发日志与旧构建 staging 不进入安装包。生产仅需要扩展安装包和匹配的静态地图包。
