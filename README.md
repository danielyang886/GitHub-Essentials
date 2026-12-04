[English](#github-essentials) · **[中文介绍见下方 ↓](#github-必装工具)**

# GitHub Essentials

> `Developer note`
>
> I'm a high school student independently developing this personal project. My dream schools are **Carnegie Mellon University (CMU), MIT, and Stanford University**. I hope this project will strengthen my future university applications.
>
> If you find this project useful, please consider **giving it a ⭐, sharing it, or providing feedback** to help it reach a wider audience. Every bit of support brings me one step closer to my dream.
>
> Thank you for being part of my journey!

GitHub Essentials is a lightweight browser extension that helps you find release files for your device and download individual files or folders from GitHub repositories.

**Active Development** · **Current development version 0.7.0** · **Last updated 2026-12-04**

The extension offers two ways to download from public repositories.

- Click the light blue **Quick Download** button. A clear device match starts downloading immediately. If you have a choice to make, the pop-up shows the closest matches first.
- On a repository home page or in a subdirectory, click the light blue download icon beside a file or folder. Downloads use the current branch, tag, or commit. Files keep their names, folders download as a ZIP with the folder’s name and contents, and the browser stays on the current page.

### Install the development version

1. Click **Code → Download ZIP**, then extract the archive.
2. Open your browser’s extensions page and enable developer mode.
3. Click **Load unpacked** and select the `src` folder.

Refresh GitHub to start using the extension in Chrome or Edge.

This build was verified on Chrome 158 and Edge 158 on Windows 11 x64. A browser store release is pending.

### Cross-language search

1. Click the language toggle to the right of GitHub’s search box, or enable cross-language search in the extension settings.
2. Select **Repositories** and try `task queue in:description stars:>=5`, `数据库备份 in:description stars:>=5`, or `タスクキュー in:description stars:>=5`. Open GitHub’s sort or filter controls, or move to the next page. Click the language toggle again to restore standard GitHub search.

Common software terms such as task queue and database backup can expand in any direction among English, Simplified Chinese, Spanish, Portuguese, Russian, Japanese, Korean, German, French, Indonesian, Hindi, Arabic, Italian, Turkish, Vietnamese, Thai, and Polish. For other wording, coverage depends on how clearly the source language can be identified and which local models are ready. When supported, use **Prepare local language packs** in the extension settings. Each click prepares the next available model.

The extension expands only search keywords. GitHub supplies repository names, descriptions, and other content in their original language. If your browser has translated the page, use **Show original**. The original query remains in the search box. Search qualifiers and quoted phrases retain their syntax, and standalone project names such as `node-fetch` use standard search.

One list combines unique repositories from all queries. GitHub applies the selected filters to every query. Explicit sorts compare repository values across the combined list. Best match combines the relevance order GitHub returns for each query. Pagination uses the same combined order. A count marked `≥` shows a lower bound while the full unique total is unknown. GitHub’s search limits still apply.

Cross-language search is off by default. The extension bundles about 92 MB of translation files. In the Chrome 158 test profile, browser model files for all 17 languages used about 1.2 GiB of browser storage. Expansion runs on your device, and only GitHub receives the search queries. Standard GitHub search remains available when expansions are unavailable or GitHub limits requests.

### Download scope and permissions

- The file picker shows the original filenames for the latest compatible stable release or the release tag you are viewing. When matching files mainly differ in how they install, it recommends the easiest option for most users. Equally suitable files stay visible. Expand **Other files** for alternatives, or open **All releases on GitHub** for older versions.
- Quick Download filters out auxiliary assets such as checksums, signatures, debug symbols, and group policy configurations. If release files are unavailable, it offers recognized root-level scripts and links to the official download page or a source ZIP when available.
- File and folder downloads are pinned to the selected revision’s commit. When the REST API is available, the extension verifies each file’s size and Git hash. When using directory pages, it checks the revision, directory listing, and transfer completeness. Each download supports up to 1,000 files and 32 MiB in total. The page explains issues such as symlinks, submodules, Git LFS pointers, or unreadable directories. Your browser may adjust saved names, for example from `.editorconfig` to `editorconfig`.
- The extension reads from GitHub’s public API, web pages, and raw file service. If the REST API rate limits requests, it switches to release and directory pages without a sign-in or token. Browser session storage keeps track of when the REST limit resets. If GitHub pages are also unavailable, Quick Download still offers release and source ZIP links when possible. Device operating system and architecture are used locally for matching.

### Recent updates

- **0.7.0 · 2026-12-04** Cross-language repository matches share one sorted list and pagination. Common software terms work in 17 languages.
- **0.6.7 · 2026-12-04** Cross-language matches now follow consecutive searches. Quick Download recommends one file when an installation option is clearly easier.
- **0.6.6 · 2026-12-03** Cross-language matches now appear in the GitHub results list in their original languages, and Quick Download shows fewer choices.

[View commit history](../../commits/main/)

### Project status

- **Download improvements are complete.** Quick Download and individual file and folder downloads passed manual acceptance in version 0.3.3. Both features use rule-based logic.
- **AI-powered cross-language search is in development.** Public repository search supports common software terms in 17 languages, with on-device translation for other queries where available.

The extension follows GitHub’s existing interface and workflows. It adds only the controls and messages needed for its features, with minimal extra steps, resource use, and dependencies. Browser and operating system support will be updated as verification progresses.

Report problems or suggest improvements in [GitHub Issues](../../issues).

### License

Project code is licensed under MIT. Bundled translation engines, models, and components are covered by their respective licenses.

[MIT License](./LICENSE) · [Third-party licenses and sources](./src/search/translation/vendor/NOTICE.md)

---

# GitHub 必装工具

> `开发者寄语`
>
> 我是一名高中生，正在独立开发这个个人项目。我的理想院校是**卡内基梅隆大学（CMU）、麻省理工学院（MIT）和斯坦福大学**。我希望这个项目能为将来的大学申请增添一份有分量的成果。
>
> 如果你觉得这个项目有用，欢迎**给它点一颗 ⭐、分享给朋友，或提供反馈**，让更多人了解它。每一份支持，都让我离梦想更近一步。
>
> 谢谢你陪我走过这段旅程！

GitHub 必装工具是一款轻量浏览器扩展，帮助你找到适配当前设备的发布文件，也可下载 GitHub 仓库中的指定文件或文件夹。

**持续开发** · **当前开发版 0.7.0** · **最新更新 2026-12-04**

扩展为公开仓库提供两种下载方式。

- 点击浅蓝色的快速下载按钮。设备适配明确时直接下载。需要选择时，弹窗优先列出最匹配的文件。
- 在仓库首页或子目录里，点击文件名或文件夹名右侧的浅蓝色下载图标。下载使用当前分支、标签或提交。扩展以原名发起文件下载，将文件夹及其下级内容打包为同名 ZIP，浏览器留在原页。

### 安装开发版

1. 打开仓库的代码菜单，选择下载 ZIP 并解压。
2. 打开浏览器的扩展管理页，开启开发者模式。
3. 点击「加载解压缩的扩展」，选择 `src` 文件夹。

在 Chrome 或 Edge 中刷新 GitHub 页面即可使用。

本开发版已在 Windows 11 x64 的 Chrome 158 和 Edge 158 验证。正式商店版待发布。

### 跨语言搜索

1. 点击 GitHub 搜索框右侧的语言切换按钮，或在扩展设置页开启跨语言搜索。
2. 选择「仓库」，试搜 `task queue in:description stars:>=5`、`数据库备份 in:description stars:>=5` 或 `タスクキュー in:description stars:>=5`，再尝试 GitHub 的排序、筛选和下一页。再次点击语言切换按钮即可恢复 GitHub 原生搜索。

任务队列、数据库备份等常见软件术语支持 17 种语言互搜，涵盖英语、简体中文、西班牙语、葡萄牙语、俄语、日语、韩语、德语、法语、印度尼西亚语、印地语、阿拉伯语、意大利语、土耳其语、越南语、泰语和波兰语。其他说法的覆盖范围取决于来源语种能否明确识别，以及本机已有的可用模型。浏览器支持时，可在扩展设置中使用 **Prepare local language packs**，每次点击准备下一个可用模型。

扩展只补充搜索关键词。仓库名称、描述和其他内容使用 GitHub 提供的原文。如果浏览器已翻译网页，请使用「显示原文」。搜索框保留原查询，搜索限定符和带引号短语保留原有语法。单独搜索 `node-fetch` 之类的项目名称时，沿用 GitHub 原生搜索。

所有查询命中的仓库去重后显示在同一列表。GitHub 对每条查询应用所选筛选。指定排序会比较合并列表中所有仓库的对应数据，最佳匹配综合 GitHub 返回的相关性顺序。分页沿用同一合并顺序。去重总数未知时，带 `≥` 的计数表示至少有这么多结果。GitHub 的搜索上限仍适用。

跨语言搜索默认关闭。扩展随包提供约 92 MB 的翻译文件。在 Chrome 158 的测试配置中，17 种语言的浏览器模型文件占用约 1.2 GiB 浏览器存储。查询扩展在本机处理，搜索请求只发送给 GitHub。无法扩展查询或遇到 GitHub 限流时，仍可查看 GitHub 原生结果。

### 下载范围与权限

- 选择弹窗显示最新兼容稳定版或当前发布标签的原始文件名。适配文件主要只有安装方式差异时，优先推荐最便于普通用户使用的一项。适用性相当的文件会同时显示。展开 **Other files** 可查看其他文件，历史版本可通过 **All releases on GitHub** 查看。
- 快速下载过滤校验、签名、调试符号及组策略配置等辅助附件。缺少发布成品时，会提供可识别的根目录脚本，以及项目的官方下载页或源码 ZIP。
- 指定下载固定到所选版本的提交。REST 接口可用时逐个校验文件大小和 Git 哈希，通过目录网页下载时核对版本、目录清单和文件传输是否完整。每次最多 1,000 个文件、合计 32 MiB。遇到符号链接、子模块、Git LFS 指针或无法完整读取的目录时，页面会说明原因。浏览器可能调整实际保存名，例如将 `.editorconfig` 保存为 `editorconfig`。
- 扩展通过 GitHub 的公开接口、网页和原始文件服务读取数据。REST API 限流时自动切换到 GitHub 的发布页和目录页，无需登录或配置令牌。扩展用浏览器会话存储记住限流结束时间。GitHub 网页也无法读取时，仍会尽可能提供发布页和源码 ZIP 入口。系统和架构信息只在扩展内用于匹配。

### 最近更新

- **0.7.0 · 2026-12-04** 跨语言仓库结果统一排序和分页，常见软件术语支持 17 种语言互搜。
- **0.6.7 · 2026-12-04** 连续切换关键词时，跨语言补充结果会跟随当前查询。安装方式有明确优先项时，快速下载默认推荐一个文件。
- **0.6.6 · 2026-12-03** 跨语言搜索结果以原文加入 GitHub 列表，快速下载减少了需要手动选择的文件。

[查看提交历史](../../commits/main/)

### 阶段进度

- **第一阶段下载优化已完成。** 0.3.3 的快速下载和指定下载均已通过人工验收。下载功能均采用普通程序规则。
- **AI 跨语言搜索开发中。** 公开仓库搜索支持 17 种语言的常见软件术语互搜，其他查询可使用设备上可用的翻译模型。

扩展沿用 GitHub 原生界面和操作习惯，只增加必要的入口和提示，尽量减少操作、资源占用和依赖。更多浏览器与操作系统的支持情况将随验证结果更新。

使用问题和建议可通过 [GitHub Issues](../../issues) 反馈。

### 许可证

项目自有代码采用 MIT 许可，附带的翻译引擎、模型及其组件适用各自许可。

[MIT 许可证](./LICENSE) · [第三方许可与来源说明](./src/search/translation/vendor/NOTICE.md)
