# AI-MarkDone 6.5.5 发版准备记录

2026-12-25 · 本地候选包，基于 `codex/performance-investigation-20261111` 当前未提交工作区。未合并、打标签、上传或提交审核。

## 文案和版本

- 内置中英文更新日志各八条。第 2 条感谢 @岁月不言 和 @花花有点坏，第 6 条感谢 @Jesse，第 8 条感谢 @夜间光合作用。
- 已同步中英文 README、CHANGELOG、RELEASE_NOTES 和[商店文案草稿](AI-MarkDone-v6.5.5-STORE_NOTES.md)。FAQ 与关于页面已核对。
- package.json、锁文件根包、双端源码及构建清单、包内清单均为 6.5.5。

## 本地验证

- release:verify 通过。冒烟 80 项，验收 616 项。Chrome MV3 和 Firefox MV2 均通过生产构建、入口和内容边界检查。全量测试 358 个文件共 3,859 项通过。图片导出结构和包体积检查通过。
- 最新版本公告内置，历史记录按语言从安装包读取。两端延迟加载代码 gzip 411.28 kB，预算 465 kB。历史 Markdown 与源文件逐字核对。在临时 Chromium 加载构建并通过模拟页面打开设置中的更新日志，确认 38 个版本，首条 6.5.5，末条 3.0.0。
- [Chrome](AI-MarkDone-v6.5.5-chrome.zip) 与 [Firefox 未签名包](AI-MarkDone-v6.5.5-firefox.zip) 各 149 个文件。已核对 ZIP 完整性、逐文件内容和 [SHA-256](AI-MarkDone-v6.5.5-SHA256SUMS.txt)。
- 发布前仍需维护者审阅文案、登录态长对话实测及 Firefox 安装验收。正式发布提交应与候选包源码一致，若有变更则重新构建及校验。
