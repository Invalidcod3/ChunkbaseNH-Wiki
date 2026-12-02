# Wiki 托管的完整地图

2026-09-22 已发布版本 `c7685e26c8079521`。普通沙盒地址已验证完整地图、
结构／矿脉图层和坐标移动；618 项 Node 测试通过。此次仅更改 ChunkbaseNH
专用页面与沙盒地图区。独立的未登录浏览器会话仍需另行验证。

构建：`node tools/build-huiji-native.mjs`。输出在 `artifacts/huiji-native/`。
预览：`node tools/serve-huiji-native.mjs`，打开 `http://127.0.0.1:4179/`。

按顺序发布（具体版本化页面名见 `release.json`）：

1. `package.js` → `release.json` 的 `packageName`。
2. `loader.js` → `release.json` 的 `loaderName`。
3. `Html-ChunkbaseNH.html` → `Html:ChunkbaseNH`。
4. `Module-ChunkbaseNH.lua` → `Module:ChunkbaseNH`。
5. 合并 `Template-ChunkbaseNH.wikitext` 到 `Template:ChunkbaseNH`，保留线上其他编辑。
6. 在沙盒普通地址验证，不需要 `withgadget` 或 `debug`。

程序、Worker、JSON 数据、图片与字体都包含在压缩包中。加载器从本 Wiki
下载资源包并验证 SHA-256，解压后生成 `srcdoc` 隔离文档和 Blob Worker。
虚拟路径 `https://chunkbasenh.invalid/` 仅用于包内文件查找，不会发出网络请求。
外部源码和许可证链接仍可点击，但不参与地图启动和计算。

Html 页仅放容器和外部 script 标签。不要把复杂加载器直接放入 Html 页；
灰机的内联脚本压缩器会改写嵌入文档的脚本字符串。这个外部 script 仍托管于本 Wiki。
加载器使用 DOM 接口，不依赖 ChunkbaseNH 的 ResourceLoader 模块注册缓存。

维度、种子、图层、兴趣点和坐标参数只设置初始状态。未指定兴趣点时保留原版
默认筛选，避免自动扫描高密度灵气节点、祭坛和刷怪笼候选；可在筛选面板开启。
滚动离开地图会暂停计算。现代浏览器需支持 Worker、BigInt、Web Crypto 和
DecompressionStream；不支持时显示明确提示。

拖动点位修复：按 1024 格区域缓存结构和资源，按 256 格区域缓存地牢候选，
最多 128 区域／100000 条记录。不同世界、配置和查询类型不共用结果，取消或失败
的请求不进入缓存。补算期间保留上一组点位，完成后整体更新，避免批次覆盖闪烁。

保留旧零件和外部站作为历史回退；没有删除它们，也不修改站点全局 Common.js。
切换前保存模板修订；回滚仅需恢复模板 includeonly 和原来的使用说明。
