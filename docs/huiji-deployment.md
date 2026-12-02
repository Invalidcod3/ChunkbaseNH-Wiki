# 灰机 Wiki 零件适配

此路径无需安装 PHP 扩展，与原 MediaWiki 扩展部署方式分别使用。外层控件使用原生 HTML，并调用目标站已有的 OreUI 紧凑组件。当前本地预览与依赖边界见 [OreUI 第一版预览](oreui-preview.md)。

依据（2026-09-22 阅读）：

- [灰机帮助：零件](https://www.huijiwiki.com/wiki/帮助:零件)：代码存储于 Gadget 命名空间，JSON 定义登记脚本、样式及依赖。
- [灰机帮助：使用 SPA](https://www.huijiwiki.com/wiki/帮助:使用SPA)：按需加载功能设置 default=false；注意零件解析器语法兼容。本文页面含历史建议，实际字段名以目标站现用定义为准。
- [目标站 Common.js](https://gtnh.huijiwiki.com/p/93691)：onDemandGadgets 配置、wikipage.content 动态内容钩子。
- [矿物生成器零件定义](https://gtnh.huijiwiki.com/p/358384)：settings/module、scripts/styles、supportsUrlLoad=true。
- [AsyncRequester 定义](https://gtnh.huijiwiki.com/p/94174)及其公共 CSS。
- [模板:渲染器](https://gtnh.huijiwiki.com/wiki/模板:渲染器)：参考紧凑标题栏、独立画布和文章内自适应布局；公共计算器色彩沿用 AsyncRequester，不修改原渲染器。

## 构建

先构建并验证静态地图发布包，部署后取得 wiki-release.json 中的不可变 embed 路径：

```sh
npm run build:release
npm run verify:release
node tools/build-huiji.mjs https://实际域名/v/实际摘要/embed.html
```

产物在 artifacts/huiji/。URL 固定在受维护者控制的 JS 中；文章不能指定 iframe 来源。构建器拒绝含凭据、查询串、片段或非版本路径的生产地址。`--local` 仅供本地演示，标记 localOnly=true，禁止当作上线包。

## 最小发布范围

1. 先确认同名页面是否存在；已有内容须读取并保留修订，不整页覆盖无关代码。
2. 创建 `零件:ChunkbaseNH.js`、`零件:ChunkbaseNH.css`，分别使用 Gadget-ChunkbaseNH.js/.css。
3. 创建 `零件定义:ChunkbaseNH`，内容来自 Gadget_definition-ChunkbaseNH.json。default=false。声明 AsyncRequester、OreUI、mediawiki.api、mediawiki.util 依赖，复用已存在的公共组件。不要创建、覆盖或重新提交 OreUI.js、OreUI.css、OreUITheme.css、OreUIWiki.css 及其零件定义。
4. 创建 `模板:ChunkbaseNH`，内容来自 Template-ChunkbaseNH.wikitext。模板只输出 data-* 容器，不包含自定义 PHP 解析函数、iframe 或脚本标签。
5. 先创建维护者自己的 `用户:用户名/ChunkbaseNH测试`，使用 Test.wikitext。用 `?withgadget=ChunkbaseNH&debug=1` 显式加载测试（supportsUrlLoad=true）；也可在用户零件设置启用。确认实际目标站支持 URL 加载。
6. 测试通过后，仅向 Common.js 现有 onDemandGadgets 数组添加 Common.onDemandGadgets.entry.json 中的一个对象。不要把整个 Common.js 替换掉。新增选择器 `.chunkbasenh-huiji` 不匹配旧计算器。

生产 iframe 需要 Wiki 的 frame-src 和静态站 frame-ancestors/X-Frame-Options 允许嵌入。此为部署时核验项，不预先假定灰机允许或禁止。

## 验收

检查匿名读者、缓存和 debug=1 两种加载路径；初次视野加载、参数固定、64 位种子（含 0）、重新随机、筛选、坐标跳转、键盘焦点、窄屏、同页多地图、动态插入/移除/重挂载、故障重载。确认原有计算器仍可用。模板和独立地图预测应一致。

静态公共样式本地快照仅用于演示，不包含在零件 CSS 中；线上只维护功能专属样式。不要把本文的本地测试结果当成真实灰机生产验证。

## 回滚

先移除 Common.js 新增的这一个配置对象，再恢复本功能页面的上一修订。保留旧静态版本，避免已打开的地图补载失败。不改其他零件、文章或站点配置。

## 已发布：桌面地图加高三分之一

按用户要求，`mediawiki/huiji/ChunkbaseNH.css` 的桌面地图高度由 420px 改为 560px；540px 以下容器仍为 340px。已重新生成 `artifacts/huiji/Gadget-ChunkbaseNH.css`，引擎 URL 和脚本摘要未变化。浏览器本地实测地图及 iframe 高度均为 560px，320px 容器下地图高度为 340px。恢复登录后，线上 `Gadget:ChunkbaseNH.css` 仅修改这一高度值，已保存为修订 721402。首次提交返回 502，检查修订历史和编辑页仍为旧值后重试成功。沙盒调试入口实测三个地图容器高度均为 560px，已挂载 iframe 同为 560px，地图正常渲染。普通入口在本次已登录会话中仍停留零件未启动占位，因此普通资源路径的问题也不限于匿名状态；此次未改动其加载机制。

## 2026-09-22 测试部署

- 模板说明补充：修订 721406 在 noinclude 文档区域新增兴趣点 ID、中文名、英文名、适用维度四列对照。按实际嵌入目录列出 63 项结构、144 项矿脉、30 项流体；结构按维度分组，资源表默认折叠。使用与线上资源版本一致的 registry（本地与发布包 SHA256 相同），不列未提供给嵌入地图的类型。已验证页面表格行数和四列结构，includeonly 模板调用部分保持不变。

- 静态资源： https://chunkbasenh-huiji-test.oaken-grove-4848.chatgpt.site/v/0d4a82a8d952a6c248de/embed.html
- 用户指定在 Project:沙盒追加测试区，保留原有内容。正常入口为 https://gtnh.huijiwiki.com/wiki/Project:沙盒#ChunkbaseNH_地图测试 ，无需 withgadget 或 debug。Common.js 按模板容器自动加载零件；无需在个人设置启用。
- 脚本修订 721299；样式 721293；定义 721294；模板初始修订 721296。Common.js 修订 721301 仅向 onDemandGadgets 添加五行配置。
- 实测结构与矿脉渲染、维度/图层切换、坐标定位及完整地图链接同步。修复离开视野暂停计算时误报连接超时；609 项自动测试通过。
- 发布初期普通模式 startup 返回的旧注册清单中无 ChunkbaseNH，调试模式能加载。[灰机缓存文档](https://www.huijiwiki.com/wiki/帮助:Huiji缓存)说明 CSS/JS CDN 缓存约 1 小时；页面 purge 与脚本 CDN 缓存不同。随后用户确认普通地址可用；沙盒已移除要求 debug/withgadget 的测试入口。debug=1 仅保留为排查发布缓存时的可选工具，不是地图的启用条件。
- 后续修复已发布：脚本 721320、样式 721321。修复重复提交、下拉选项重建、旧回调重复挂载，移除网格样式的 `:has()` 依赖，增加缺少浏览器 API 时的说明。613 项自动测试通过；线上调试页验证结构/矿脉渲染、筛选、负坐标定位和重新载入。本轮内置浏览器普通地址仍显示未启动占位文字，新版本正常缓存路径尚未验证。详见 [性能与兼容性记录](huiji-performance-compatibility-audit-2026-09-22.md)。
- UI 对齐更新：脚本 721337、样式 721340，资源版本 `8ff74c6117521332f780`。按原 MediaWiki 任务恢复深色、顶部可两行/底部单行布局，补火箭定位及统一网格图标，移除标题与状态底栏；三个群系配色和原版地牢图标已更新。详见 [对齐与手动同步记录](huiji-ui-alignment-2026-09-22.md)。
- 图标更正：原版地牢恢复原图，要塞改为末影之眼。脚本修订 721385 指向资源版本 `49b6cf22a9c90b34033f`，样式仍为 721340；Sites 版本 5 发布成功。
- 灰机恢复后复核（2026-09-22）：内置浏览器未登录状态，重新加载调试沙盒后，iframe 确认使用 `49b6cf22a9c90b34033f` 与 `theme=dark`；结构地图渲染完成，种子 0 矿脉返回 2310 个位置，定位控件可操作。截图确认深色底栏、火箭定位、复制、网格及右侧刷新布局。普通无参数沙盒重新加载后仍停留占位文字，控制台明确报 `[OnDemandGadget] ... Unknown module: ext.gadget.ChunkbaseNH`，因此本次只确认新资源和调试入口可用，普通入口尚未通过；错误发生在零件注册/加载阶段，尚未证实是否为缓存。此次未修改线上页面或重复部署。
- 匿名加载原因调查（2026-09-22）：在浏览器直接读取页面实际引用的两个公开 startup 脚本，普通 `load.php?lang=zh-hans&modules=startup&only=scripts&raw=1` 返回 51257 字符且不含 `ext.gadget.ChunkbaseNH`；`load.php?debug=1&lang=zh-hans&modules=startup&only=scripts&raw=1` 返回 146168 字符且包含该模块。提取并比较零件名称，调试清单比普通清单多出的唯一零件为 ChunkbaseNH（脚本长度差异包含调试格式化，不能单独作为缓存证据）。新开匿名沙盒仅带 `?debug=1`，没有 `withgadget`，仍通过 Common.js 按需入口正常渲染地图。因此匿名读者有执行权限，失败直接原因是普通模式 startup 注册清单未包含新零件，符合旧缓存未同步；不是模板未输出或引擎拒绝匿名用户。公开 HTTP 请求被 Cloudflare 验证拦截，未取得缓存响应头，尚不能进一步区分浏览器、CDN 节点与源站注册缓存。依据灰机缓存文档，JS/CSS CDN 缓存通常 1 小时，匿名 HTML 缓存通常 24 小时；该文档不是本次具体响应的剩余 TTL。应优先刷新/核查普通 startup 资源的缓存，避免反复发布相同地图资源。此次仅调查，未修改线上配置。
