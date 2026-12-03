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

**Active Development** · **Current development version 0.6.5** · **Last updated 2026-12-03**

The extension offers two ways to download from public repositories.

- Click the light blue **Quick Download** button. If the latest stable release has one clear match for your device, the download starts immediately. If the match is ambiguous, choose a file in the pop-up.
- On a repository home page or in a subdirectory, click the light blue download icon beside a file or folder. Downloads use the current branch, tag, or commit. Files keep their names, folders download as a ZIP with the folder’s name and contents, and the browser stays on the current page.

### Install the development version

1. Click **Code → Download ZIP**, then extract the archive.
2. Open your browser’s extensions page and enable developer mode.
3. Click **Load unpacked** and select the `src` folder.

Refresh GitHub to start using the extension in Chrome or Edge.

This build was verified on Chrome 158 and Edge 158 on Windows 11 x64. A browser store release is pending.

### Cross-language search preview

1. Click the language toggle to the right of GitHub’s search box, or enable cross-language search in the extension settings.
2. Try `task queue in:description stars:>=5` in GitHub’s search box, or replace `task queue` with its Simplified Chinese equivalent. Select **Repositories** to see combined results from both queries and their sources above GitHub’s results. Click the language toggle again to turn off the preview.

The extension translates hyphenated phrases such as `event-driven architecture` as a unit. Searching for a standalone hyphenated name such as `node-fetch` uses GitHub’s standard search.

When you’re signed out, the preview reuses the original results from the current page when possible and searches separately for the translated query. If the page data cannot be verified, it retrieves the original results through GitHub’s public API.

The preview is off by default. The extension bundles about 92 MB of translation files, so translation is ready once enabled. Translation runs in the browser, and both queries use GitHub. The preview covers the first page of best-match results for public repositories. GitHub’s standard results remain available if translation fails or GitHub rate limits requests.

### Download scope and permissions

- The file picker shows the original full filenames. It opens the latest stable release or the current release tag and lists up to one additional version in a collapsed section. Files that match your device appear first. Files for other systems or architectures and unrecognized attachments are also selectable. For paired Windows installers of the same version, per-user installers appear first. The picker links to GitHub’s full list.
- Quick Download filters out auxiliary assets such as checksums, signatures, debug symbols, and group policy configurations. If release files are unavailable, it offers recognized root-level scripts and links to the official download page or a source ZIP when available.
- File and folder downloads are pinned to the selected revision’s commit. When the REST API is available, the extension verifies each file’s size and Git hash. When using directory pages, it checks the revision, directory listing, and transfer completeness. Each download supports up to 1,000 files and 32 MiB in total. The page explains issues such as symlinks, submodules, Git LFS pointers, or unreadable directories. Your browser may adjust saved names, for example from `.editorconfig` to `editorconfig`.
- The extension reads from GitHub’s public API, web pages, and raw file service. If the REST API rate limits requests, it switches to release and directory pages without a sign-in or token. Browser session storage keeps track of when the REST limit resets. If GitHub pages are also unavailable, Quick Download still offers release and source ZIP links when possible. Device operating system and architecture are used locally for matching.

### Recent updates

- **0.6.5 · 2026-12-03** The extension now bundles English–Chinese search. The language toggle opens the preview, and the setup page is simpler.
- **0.6.4 · 2026-12-03** Chrome can use an already available English–Chinese translation component, with the local service as a fallback.
- **0.6.3 · 2026-12-03** Cross-language search translates hyphenated technical phrases as a unit and preserves the original query and filters.

[View commit history](../../commits/main/)

### Project status

- **Download improvements are complete.** Quick Download and individual file and folder downloads passed manual acceptance in version 0.3.3. Both features use rule-based logic.
- **AI-powered multilingual search is in development.** The English and Simplified Chinese preview is available for public repositories. Translation quality for short terms and the first release’s language coverage are still being evaluated.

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

**持续开发** · **当前开发版 0.6.5** · **最新更新 2026-12-03**

扩展为公开仓库提供两种下载方式。

- 点击浅蓝色的快速下载按钮。最新稳定版有唯一明确适配当前设备的成品时直接下载。适配情况有歧义时，可在弹窗里选文件。
- 在仓库首页或子目录里，点击文件名或文件夹名右侧的浅蓝色下载图标。下载使用当前分支、标签或提交。扩展以原名发起文件下载，将文件夹及其下级内容打包为同名 ZIP，浏览器留在原页。

### 安装开发版

1. 打开仓库的代码菜单，选择下载 ZIP 并解压。
2. 打开浏览器的扩展管理页，开启开发者模式。
3. 点击「加载解压缩的扩展」，选择 `src` 文件夹。

在 Chrome 或 Edge 中刷新 GitHub 页面即可使用。

本开发版已在 Windows 11 x64 的 Chrome 158 和 Edge 158 验证。正式商店版待发布。

### 跨语言搜索开发预览

1. 点击 GitHub 搜索框右侧的语言切换按钮，或在扩展设置页开启跨语言搜索。
2. 在 GitHub 搜索框中输入 `task queue in:description stars:>=5`，也可将 `task queue` 换成「任务队列」。选择仓库结果后，可在原生结果上方查看两种查询的合并结果及来源。再次点击语言切换按钮可关闭预览。

像 `event-driven architecture` 这样含连字符的自然语言短语会作为整体翻译。单独搜索 `node-fetch` 之类的连字符名称时，沿用 GitHub 原搜索。

未登录时，预览尽可能复用当前页面的原查询结果，只额外检索翻译后的查询。页面数据无法核对时，预览通过 GitHub 公开接口获取原查询结果。

预览默认关闭。扩展随包提供约 92 MB 的翻译文件，开启后即可使用。翻译在浏览器内完成，原查询和补充查询使用 GitHub。预览覆盖公开仓库的第一页最佳匹配结果。遇到查询无法翻译或 GitHub 限流时，仍可查看原生结果。

### 下载范围与权限

- 选择弹窗按原始完整文件名展示成品，优先展开最新稳定版或当前发布标签，另列至多一个折叠版本。适配当前设备的成品排在前面，也可选择其他系统、架构及无法识别类型的附件。成对的同版 Windows 安装器优先列出按用户安装的文件。其余文件和版本可通过弹窗里的 GitHub 完整列表查看。
- 快速下载过滤校验、签名、调试符号及组策略配置等辅助附件。缺少发布成品时，会提供可识别的根目录脚本，以及项目的官方下载页或源码 ZIP。
- 指定下载固定到所选版本的提交。REST 接口可用时逐个校验文件大小和 Git 哈希，通过目录网页下载时核对版本、目录清单和文件传输是否完整。每次最多 1,000 个文件、合计 32 MiB。遇到符号链接、子模块、Git LFS 指针或无法完整读取的目录时，页面会说明原因。浏览器可能调整实际保存名，例如将 `.editorconfig` 保存为 `editorconfig`。
- 扩展通过 GitHub 的公开接口、网页和原始文件服务读取数据。REST API 限流时自动切换到 GitHub 的发布页和目录页，无需登录或配置令牌。扩展用浏览器会话存储记住限流结束时间。GitHub 网页也无法读取时，仍会尽可能提供发布页和源码 ZIP 入口。系统和架构信息只在扩展内用于匹配。

### 最近更新

- **0.6.5 · 2026-12-03** 英中跨语言搜索随扩展安装，点击语言切换按钮即可打开预览，启用页也已简化。
- **0.6.4 · 2026-12-03** Chrome 可直接使用已就绪的英中翻译组件，并保留本机服务作为回退。
- **0.6.3 · 2026-12-03** 跨语言检索可整体翻译带连字符的技术短语，并保留原查询和筛选条件。

[查看提交历史](../../commits/main/)

### 阶段进度

- **第一阶段下载优化已完成。** 0.3.3 的快速下载和指定下载均已通过人工验收。下载功能均采用普通程序规则。
- **AI 多语言跨语言搜索开发中。** 英语和简体中文公开仓库检索已开放开发预览。短术语的翻译质量和首版语言范围仍在验证。

扩展沿用 GitHub 原生界面和操作习惯，只增加必要的入口和提示，尽量减少操作、资源占用和依赖。更多浏览器与操作系统的支持情况将随验证结果更新。

使用问题和建议可通过 [GitHub Issues](../../issues) 反馈。

### 许可证

项目自有代码采用 MIT 许可，附带的翻译引擎、模型及其组件适用各自许可。

[MIT 许可证](./LICENSE) · [第三方许可与来源说明](./src/search/translation/vendor/NOTICE.md)
