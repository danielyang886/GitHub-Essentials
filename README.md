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

**Active Development** · **Current development version 0.6.7** · **Last updated 2026-12-04**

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
2. Try `task queue in:description stars:>=5` or `数据库备份 in:description stars:>=5` and select **Repositories**. Additional matches appear in GitHub’s results list as you browse. Click the language toggle again to return to standard GitHub search.

This version adds matches between English and Simplified Chinese only. GitHub’s standard results remain available for Japanese and other languages, and for short queries whose language is unclear.

The model translates only search keywords. GitHub supplies the repository names, descriptions and other content in their original language. If the browser has already translated the page, use its **Show original** control. Search qualifiers and quoted phrases retain their syntax. Hyphenated phrases such as `event-driven architecture` are translated as a unit, while standalone names such as `node-fetch` use standard GitHub search.

GitHub counts and sorts the original and translated searches separately. The displayed count and page links belong to the original search, and each set of results follows GitHub’s order. The extension skips duplicate cards on the same page and requests more public results as needed, within GitHub’s available pages.

Cross-language search is off by default. The extension bundles about 92 MB of translation files, and translation runs on your device. Both queries go to GitHub. GitHub’s standard results remain available if translation fails or GitHub limits requests.

### Download scope and permissions

- The file picker shows the original filenames for the latest compatible stable release or the release tag you are viewing. When matching files mainly differ in how they install, it recommends the easiest option for most users. Equally suitable files stay visible. Expand **Other files** for alternatives, or open **All releases on GitHub** for older versions.
- Quick Download filters out auxiliary assets such as checksums, signatures, debug symbols, and group policy configurations. If release files are unavailable, it offers recognized root-level scripts and links to the official download page or a source ZIP when available.
- File and folder downloads are pinned to the selected revision’s commit. When the REST API is available, the extension verifies each file’s size and Git hash. When using directory pages, it checks the revision, directory listing, and transfer completeness. Each download supports up to 1,000 files and 32 MiB in total. The page explains issues such as symlinks, submodules, Git LFS pointers, or unreadable directories. Your browser may adjust saved names, for example from `.editorconfig` to `editorconfig`.
- The extension reads from GitHub’s public API, web pages, and raw file service. If the REST API rate limits requests, it switches to release and directory pages without a sign-in or token. Browser session storage keeps track of when the REST limit resets. If GitHub pages are also unavailable, Quick Download still offers release and source ZIP links when possible. Device operating system and architecture are used locally for matching.

### Recent updates

- **0.6.7 · 2026-12-04** Cross-language matches now follow consecutive searches. Quick Download recommends one file when an installation option is clearly easier.
- **0.6.6 · 2026-12-03** Cross-language matches now appear in the GitHub results list in their original languages, and Quick Download shows fewer choices.
- **0.6.5 · 2026-12-03** The extension now bundles English–Chinese search. The language toggle opens the preview, and the setup page is simpler.

[View commit history](../../commits/main/)

### Project status

- **Download improvements are complete.** Quick Download and individual file and folder downloads passed manual acceptance in version 0.3.3. Both features use rule-based logic.
- **AI-powered cross-language search is in development.** The current scope is public repository search between English and Simplified Chinese.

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

**持续开发** · **当前开发版 0.6.7** · **最新更新 2026-12-04**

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
2. 在 GitHub 搜索框中输入 `task queue in:description stars:>=5` 或 `数据库备份 in:description stars:>=5`，选择「仓库」。补充结果会随浏览进度加入 GitHub 的结果列表。再次点击语言切换按钮即可恢复 GitHub 原生搜索。

当前只在英语和简体中文之间补充结果。日语、其他语言和语种不明确的短查询仍可查看 GitHub 原生结果。

模型只翻译搜索关键词。仓库名称、描述和其他内容使用 GitHub 提供的原文。如果浏览器已经翻译了网页，请使用浏览器的「显示原文」。搜索限定符和带引号短语保留原有语法。像 `event-driven architecture` 这样含连字符的短语会整体翻译。单独搜索 `node-fetch` 之类的名称时，沿用 GitHub 原生搜索。

GitHub 对原查询和译后查询分别计数和排序。页面显示的数量和分页链接属于原查询，两组结果各自沿用 GitHub 的顺序。扩展在同一页跳过重复卡片，并在 GitHub 提供的页数内按需加载公开结果。

跨语言搜索默认关闭。扩展随包提供约 92 MB 的翻译文件，翻译在设备本机运行。原查询和补充查询均发送给 GitHub。遇到查询无法翻译或 GitHub 限流时，仍可查看原生结果。

### 下载范围与权限

- 选择弹窗显示最新兼容稳定版或当前发布标签的原始文件名。适配文件主要只有安装方式差异时，优先推荐最便于普通用户使用的一项。适用性相当的文件会同时显示。展开 **Other files** 可查看其他文件，历史版本可通过 **All releases on GitHub** 查看。
- 快速下载过滤校验、签名、调试符号及组策略配置等辅助附件。缺少发布成品时，会提供可识别的根目录脚本，以及项目的官方下载页或源码 ZIP。
- 指定下载固定到所选版本的提交。REST 接口可用时逐个校验文件大小和 Git 哈希，通过目录网页下载时核对版本、目录清单和文件传输是否完整。每次最多 1,000 个文件、合计 32 MiB。遇到符号链接、子模块、Git LFS 指针或无法完整读取的目录时，页面会说明原因。浏览器可能调整实际保存名，例如将 `.editorconfig` 保存为 `editorconfig`。
- 扩展通过 GitHub 的公开接口、网页和原始文件服务读取数据。REST API 限流时自动切换到 GitHub 的发布页和目录页，无需登录或配置令牌。扩展用浏览器会话存储记住限流结束时间。GitHub 网页也无法读取时，仍会尽可能提供发布页和源码 ZIP 入口。系统和架构信息只在扩展内用于匹配。

### 最近更新

- **0.6.7 · 2026-12-04** 连续切换关键词时，跨语言补充结果会跟随当前查询。安装方式有明确优先项时，快速下载默认推荐一个文件。
- **0.6.6 · 2026-12-03** 跨语言搜索结果以原文加入 GitHub 列表，快速下载减少了需要手动选择的文件。
- **0.6.5 · 2026-12-03** 英中跨语言搜索随扩展安装，点击语言切换按钮即可打开预览，启用页也已简化。

[查看提交历史](../../commits/main/)

### 阶段进度

- **第一阶段下载优化已完成。** 0.3.3 的快速下载和指定下载均已通过人工验收。下载功能均采用普通程序规则。
- **AI 跨语言搜索开发中。** 当前范围是英语和简体中文之间的公开仓库检索。

扩展沿用 GitHub 原生界面和操作习惯，只增加必要的入口和提示，尽量减少操作、资源占用和依赖。更多浏览器与操作系统的支持情况将随验证结果更新。

使用问题和建议可通过 [GitHub Issues](../../issues) 反馈。

### 许可证

项目自有代码采用 MIT 许可，附带的翻译引擎、模型及其组件适用各自许可。

[MIT 许可证](./LICENSE) · [第三方许可与来源说明](./src/search/translation/vendor/NOTICE.md)
