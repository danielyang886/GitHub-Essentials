[English](#github-essentials) · **[中文介绍见下方 ↓](#github-必装工具)**

# GitHub Essentials

> `Developer note`
>
> I'm a high school student independently developing this personal project. My dream schools are **Carnegie Mellon University (CMU), MIT, and Stanford University**. I hope this project will strengthen my future university applications.
>
> If you find this project useful, please consider **giving it a ⭐, sharing it, or providing feedback** to help it reach a wider audience. Every bit of support brings me one step closer to my dream.
>
> Thank you for being part of my journey!

GitHub Essentials is a lightweight browser extension for translating GitHub pages, searching repositories across languages, downloading releases, files, or folders, and navigating the GitHub web app.

**Active Development** · **Current development version 0.11.0** · **Last updated 2026-12-11**

The extension offers two ways to download from public repositories.

- Click the light blue **Quick Download** button. A clear device match starts downloading immediately. If you have a choice to make, the pop-up shows the closest matches first.
- On a repository home page or in a subdirectory, click the light blue download icon beside a file or folder. Downloads use the current branch, tag, or commit. Files keep their names, folders download as a ZIP with the folder’s name and contents, and the browser stays on the current page.

### Install the development version

1. Click **Code → Download ZIP**, then extract the archive.
2. Open your browser’s extensions page and enable developer mode.
3. Click **Load unpacked** and select the `src` folder.

Refresh GitHub to start using the extension in Chrome or Edge.

This build was verified on Chrome 158 and Edge 158 on Windows 11 x64. Page translation, repository search, and individual file downloads were also verified on Chrome for macOS and Ubuntu and on Brave, Opera, and Firefox for Windows. A browser store release is pending.

After editing the background or search content script sources, run `npm ci` and `npm run build:background` from the repository root to update the bundled scripts.

### Cross-language search

1. Click **文/A** to the right of GitHub’s search box. Cross-language search is off by default.
2. Search as usual and select **Repositories** if needed. Try `数据库备份`, `タスクキュー`, `aprendizado de máquina`, or `タスクキュー in:description stars:>=5`. Use GitHub’s sort, filters, and pagination. Click **文/A** again to restore standard GitHub search.

English, Simplified Chinese, Spanish, Portuguese, Russian, Japanese, Korean, German, French, Indonesian, Hindi, Arabic, Italian, Turkish, Vietnamese, Thai, and Polish can each be searched in the other 16 languages. Common software terms such as task queue, database backup, and machine learning work immediately. For other wording, when it can identify the input language, the extension uses any ready browser translation models and automatically downloads and caches the remaining language packs. You can keep browsing GitHub’s original matches while the extension searches. If the original query has zero matches, a short status message appears while the search is running.

Cross-language search expands search keywords and shows the original repository names and descriptions. The original query remains in the search box. Search qualifiers and quoted phrases retain their syntax, and standalone project names such as `node-fetch` use standard search.

One list combines unique repositories from all queries. GitHub applies the selected filters to every query. Explicit sorts compare repository values across the combined list. Best match combines the relevance order GitHub returns for each query. Pagination uses the same combined order. A count marked `≥` shows a lower bound while the full unique total is unknown. GitHub’s search limits still apply.

The installed extension is about 7 MB. A glossary search needs no model downloads. Other first-time searches across all 17 languages can download roughly 400 MB if no models are ready. Later searches reuse cached model files, including identical files shared by different language pairs. Mozilla's model storage receives only requests for model files. Translation runs on your device, and the extension sends search queries to GitHub. Standard GitHub search remains available when expansions are unavailable or GitHub limits requests.

### Page translation preview

On a GitHub page, open **Translate page** in the lower-right corner, select one of the 17 target languages, and click **Translate**. The extension detects languages sentence by sentence, including when several languages share a paragraph. Use **Show original** to restore the page. Opening another GitHub page also ends the current translation. Code blocks, editable fields, account names in navigation, and text marked to stay in its original language are preserved.

Translation runs on your device and requires no account or API key. Your first use may download model files. The extension reuses the same model cache as cross-language search. If any passages remain in the original language, use **Retry** to try them again.

### Web app navigation

In a standalone Chrome or Edge app window, **Go back** and **Go forward** sit before the GitHub logo and after the GitHub menu where that menu is available. Each button is disabled when its direction is unavailable.

### Download scope and permissions

- The file picker shows the original filenames for the latest compatible stable release or the release tag you are viewing. When matching files mainly differ in how they install, it recommends the easiest option for most users. Equally suitable files stay visible. Expand **Other files** for alternatives, or open **All releases on GitHub** for older versions.
- Quick Download filters out auxiliary assets such as checksums, signatures, debug symbols, and group policy configurations. If release files are unavailable, it offers recognized root-level scripts and links to the official download page or a source ZIP when available.
- File and folder downloads are pinned to the selected revision’s commit. When the REST API is available, the extension verifies each file’s size and Git hash. When using directory pages, it checks the revision, directory listing, and transfer completeness. Each download supports up to 1,000 files and 32 MiB in total. The page explains issues such as symlinks, submodules, Git LFS pointers, or unreadable directories. Your browser may adjust saved names, for example from `.editorconfig` to `editorconfig`.
- The extension reads from GitHub’s public API, web pages, and raw file service. If the REST API rate limits requests, it switches to release and directory pages without a sign-in or token. Browser session storage keeps track of when the REST limit resets. If GitHub pages are also unavailable, Quick Download still offers release and source ZIP links when possible. Device operating system and architecture are used locally for matching.

### Recent updates

- **0.11.0 · 2026-12-11** Translate mixed-language paragraphs and restore original text. Improve search language detection and recover matches when translated phrases return no results.
- **0.10.3 · 2026-12-08** Fix intermittent background script loading errors when reloading the extension.
- **0.10.2 · 2026-12-08** Restore page translation when an open GitHub page loses its extension connection after a reload.

[View commit history](../../commits/main/)

### Project status

- **Download improvements are complete.** Quick Download and individual file and folder downloads passed manual acceptance in version 0.3.3. Both features use rule-based logic.
- **AI-powered cross-language search is in development.** It searches public repositories in 17 languages with an offline software glossary and on-device translation that prepares its models on demand.
- **Page translation is available as a development preview.** It translates mixed-language text using the same on-device engine.

The extension follows GitHub’s existing interface and workflows. It adds only the controls and messages needed for its features, with minimal extra steps, resource use, and dependencies. Browser and operating system support will be updated as verification progresses.

Report problems or suggest improvements in [GitHub Issues](../../issues).

### License

Project code is licensed under MIT. Bundled translation engines, downloaded models, and third-party components use their respective licenses.

[MIT License](./LICENSE) · [Translation licenses and sources](./src/search/translation/vendor/NOTICE.md) · [Octicons license](./src/navigation/LICENSE)

---

# GitHub 必装工具

> `开发者寄语`
>
> 我是一名高中生，正在独立开发这个个人项目。我的理想院校是**卡内基梅隆大学（CMU）、麻省理工学院（MIT）和斯坦福大学**。我希望这个项目能为将来的大学申请增添一份有分量的成果。
>
> 如果你觉得这个项目有用，欢迎**给它点一颗 ⭐、分享给朋友，或提供反馈**，让更多人了解它。每一份支持，都让我离梦想更近一步。
>
> 谢谢你陪我走过这段旅程！

GitHub 必装工具是一款轻量浏览器扩展，可翻译 GitHub 网页、跨语言搜索仓库、下载发布文件及指定文件或文件夹，并在 GitHub 网页应用中前进或返回。

**持续开发** · **当前开发版 0.11.0** · **最新更新 2026-12-11**

扩展为公开仓库提供两种下载方式。

- 点击浅蓝色的快速下载按钮。设备适配明确时直接下载。需要选择时，弹窗优先列出最匹配的文件。
- 在仓库首页或子目录里，点击文件名或文件夹名右侧的浅蓝色下载图标。下载使用当前分支、标签或提交。扩展以原名发起文件下载，将文件夹及其下级内容打包为同名 ZIP，浏览器留在原页。

### 安装开发版

1. 打开仓库的代码菜单，选择下载 ZIP 并解压。
2. 打开浏览器的扩展管理页，开启开发者模式。
3. 点击「加载解压缩的扩展」，选择 `src` 文件夹。

在 Chrome 或 Edge 中刷新 GitHub 页面即可使用。

本开发版已在 Windows 11 x64 的 Chrome 158 和 Edge 158 验证。网页翻译、仓库搜索和指定文件下载也已在 macOS 与 Ubuntu 的 Chrome，以及 Windows 的 Brave、Opera 和 Firefox 验证。正式商店版待发布。

修改后台或搜索内容脚本源码后，在仓库根目录运行 `npm ci` 和 `npm run build:background`，更新随扩展交付的脚本。

### 跨语言搜索

1. 点击 GitHub 搜索框右侧的 **文/A**。跨语言搜索默认关闭。
2. 照常搜索，需要时选择「仓库」。可试搜 `数据库备份`、`タスクキュー`、`aprendizado de máquina` 或 `タスクキュー in:description stars:>=5`，并使用 GitHub 的排序、筛选和分页。再次点击 **文/A** 即可恢复 GitHub 原生搜索。

英语、简体中文、西班牙语、葡萄牙语、俄语、日语、韩语、德语、法语、印度尼西亚语、印地语、阿拉伯语、意大利语、土耳其语、越南语、泰语和波兰语均可搜索其余 16 种语言。任务队列、数据库备份和机器学习等常见软件术语开箱即用。遇到其他说法且能辨认输入语言时，扩展优先复用浏览器已就绪的翻译模型，再自动下载和缓存其余所需语言包。期间可继续查看 GitHub 原生结果。原查询零命中时，搜索期间会显示简短的等待提示。

跨语言搜索补充搜索关键词，显示仓库名称和描述的原文。搜索框保留原查询，搜索限定符和带引号短语保留原有语法。单独搜索 `node-fetch` 之类的项目名称时，沿用 GitHub 原生搜索。

所有查询命中的仓库去重后显示在同一列表。GitHub 对每条查询应用所选筛选。指定排序会比较合并列表中所有仓库的对应数据，最佳匹配综合 GitHub 返回的相关性顺序。分页沿用同一合并顺序。去重总数未知时，带 `≥` 的计数表示至少有这么多结果。GitHub 的搜索上限仍适用。

扩展安装目录约 7 MB。命中术语表的搜索无需下载模型。其他查询首次需要调动全部 17 种语言翻译时，如果没有可复用的模型，下载量约 400 MB。后续查询复用已缓存的模型文件，多个语种共用的相同文件只需保存一份。Mozilla 的模型存储仅接收模型文件请求。翻译在本机完成，扩展将搜索词发给 GitHub。无法扩展查询或遇到 GitHub 限流时，仍可查看 GitHub 原生结果。

### 网页翻译预览

在 GitHub 网页右下角打开 **Translate page**，从 17 种目标语言中选择一种，再点击 **Translate**。扩展逐句判断语言，可处理同一段落中的多种语言。点击 **Show original** 可恢复原文。打开其他 GitHub 页面也会结束当前翻译。代码块、可编辑字段、导航中的账号名和标记为保留原文的文字会保留。

翻译在本机运行，无需账号或 API Key。首次使用可能需要下载模型，扩展与跨语言搜索共用模型缓存。仍有原文段落时，可点击 **Retry** 重试。

### 网页应用导航

在 Chrome 或 Edge 的独立应用窗口中，返回和前进按钮位于 GitHub Logo 前方。页面有 GitHub 菜单时，两个按钮紧随其后。相应方向没有可访问页面时，按钮会禁用。

### 下载范围与权限

- 选择弹窗显示最新兼容稳定版或当前发布标签的原始文件名。适配文件主要只有安装方式差异时，优先推荐最便于普通用户使用的一项。适用性相当的文件会同时显示。展开 **Other files** 可查看其他文件，历史版本可通过 **All releases on GitHub** 查看。
- 快速下载过滤校验、签名、调试符号及组策略配置等辅助附件。缺少发布成品时，会提供可识别的根目录脚本，以及项目的官方下载页或源码 ZIP。
- 指定下载固定到所选版本的提交。REST 接口可用时逐个校验文件大小和 Git 哈希，通过目录网页下载时核对版本、目录清单和文件传输是否完整。每次最多 1,000 个文件、合计 32 MiB。遇到符号链接、子模块、Git LFS 指针或无法完整读取的目录时，页面会说明原因。浏览器可能调整实际保存名，例如将 `.editorconfig` 保存为 `editorconfig`。
- 扩展通过 GitHub 的公开接口、网页和原始文件服务读取数据。REST API 限流时自动切换到 GitHub 的发布页和目录页，无需登录或配置令牌。扩展用浏览器会话存储记住限流结束时间。GitHub 网页也无法读取时，仍会尽可能提供发布页和源码 ZIP 入口。系统和架构信息只在扩展内用于匹配。

### 最近更新

- **0.11.0 · 2026-12-11** 改进混合语言段落翻译和原文恢复。改善搜索语种识别，在翻译短语无结果时补回相关仓库。
- **0.10.3 · 2026-12-08** 修复重新加载扩展时偶发的后台脚本加载错误。
- **0.10.2 · 2026-12-08** 修复扩展重载后，已打开的 GitHub 页面无法恢复翻译连接的问题。

[查看提交历史](../../commits/main/)

### 阶段进度

- **第一阶段下载优化已完成。** 0.3.3 的快速下载和指定下载均已通过人工验收。下载功能均采用普通程序规则。
- **AI 跨语言搜索开发中。** 公开仓库搜索支持 17 种语言互搜，使用离线软件术语表和按需准备模型的本机翻译。
- **网页翻译已提供开发预览。** 使用同一本机引擎翻译混合语言文字。

扩展沿用 GitHub 原生界面和操作习惯，只增加必要的入口和提示，尽量减少操作、资源占用和依赖。更多浏览器与操作系统的支持情况将随验证结果更新。

使用问题和建议可通过 [GitHub Issues](../../issues) 反馈。

### 许可证

项目自有代码采用 MIT 许可。随包翻译引擎、下载的模型和第三方组件适用各自许可。

[MIT 许可证](./LICENSE) · [翻译组件许可与来源](./src/search/translation/vendor/NOTICE.md) · [Octicons 许可证](./src/navigation/LICENSE)
