# GitHub Essentials <sub>GitHub 必装工具</sub>

GitHub Essentials is a lightweight browser extension that helps you find release files for your device and download individual files or folders from GitHub repositories.<br>
<sub>GitHub 必装工具是一款轻量浏览器扩展，帮助你找到适配当前设备的发布文件，也可下载 GitHub 仓库中的指定文件或文件夹。</sub>

**Active Development** · **Current development version 0.6.5** · **Last updated 2026-12-03** <sub>持续开发 · 当前开发版 0.6.5 · 最新更新 2026-12-03</sub>

The extension offers two ways to download from public repositories. <sub>扩展为公开仓库提供两种下载方式。</sub>

- Click the light blue **Quick Download** button. If the latest stable release has one clear match for your device, the download starts immediately. If the match is ambiguous, choose a file in the pop-up.<br>
  <sub>点击浅蓝色 **Quick Download**。最新稳定版有唯一明确适配当前设备的成品时直接下载。适配情况有歧义时，可在弹窗里选文件。</sub>
- On a repository home page or in a subdirectory, click the light blue download icon beside a file or folder. Downloads use the current branch, tag, or commit. Files keep their names, folders download as a ZIP with the folder’s name and contents, and the browser stays on the current page.<br>
  <sub>在仓库首页或子目录里，点击文件名或文件夹名右侧的浅蓝色下载图标。下载使用当前分支、标签或提交。扩展以原名发起文件下载，将文件夹及其下级内容打包为同名 ZIP，浏览器留在原页。</sub>

### Install the development version <sub>安装开发版</sub>

1. Click **Code → Download ZIP**, then extract the archive. <sub>点击 **Code → Download ZIP**，下载并解压。</sub>
2. Open your browser’s extensions page and enable developer mode. <sub>打开浏览器的扩展管理页，开启开发者模式。</sub>
3. Click **Load unpacked** and select the `src` folder. <sub>点击「加载解压缩的扩展」，选择 `src` 文件夹。</sub>

Refresh GitHub to start using the extension in Chrome or Edge. <sub>在 Chrome 或 Edge 中刷新 GitHub 页面即可使用。</sub>

This build was verified on Chrome 158 and Edge 158 on Windows 11 x64. A browser store release is pending.<br>
<sub>本开发版已在 Windows 11 x64 的 Chrome 158 和 Edge 158 验证。正式商店版待发布。</sub>

### Cross-language search preview <sub>跨语言搜索开发预览</sub>

1. Click **文/A** to the right of GitHub’s search box, or select **Enable cross-language search** in the extension settings.<br>
   <sub>点击 GitHub 搜索框右侧的 **文/A**，或在扩展设置页点击 **Enable cross-language search**。</sub>
2. In GitHub’s search box, try `task queue in:description stars:>=5` or `数据库备份 in:description stars:>=5`. Select **Repositories** to see combined public repository results and their query sources above GitHub’s results. Click **文/A** again to turn off the preview.<br>
   <sub>在原搜索框中搜索 `task queue in:description stars:>=5` 或 `数据库备份 in:description stars:>=5`。选择 **Repositories** 后，可在原生结果上方查看两种查询合并出的公开仓库及来源。再次点击 **文/A** 可关闭预览。</sub>

The extension translates hyphenated phrases such as `event-driven architecture` as a unit. Searching for a standalone hyphenated name such as `node-fetch` uses GitHub’s standard search.<br>
<sub>像 `event-driven architecture` 这样含连字符的自然语言短语会作为整体翻译。单独搜索 `node-fetch` 之类的连字符名称时，沿用 GitHub 原搜索。</sub>

When you’re signed out, the preview reuses the original results from the current page when possible and searches separately for the translated query. If the page data cannot be verified, it retrieves the original results through GitHub’s public API.<br>
<sub>未登录时，预览尽可能复用当前页面的原查询结果，只额外检索翻译后的查询。页面数据无法核对时，预览通过 GitHub 公开接口获取原查询结果。</sub>

The preview is off by default. The extension bundles about 92 MB of translation files, so translation is ready once enabled. Translation runs in the browser, and both queries use GitHub. The preview covers the first page of best-match results for public repositories. GitHub’s standard results remain available if translation fails or GitHub rate limits requests.<br>
<sub>预览默认关闭。扩展随包提供约 92 MB 的翻译文件，开启后即可使用。翻译在浏览器内完成，原查询和补充查询使用 GitHub。预览覆盖公开仓库的第一页最佳匹配结果。遇到查询无法翻译或 GitHub 限流时，仍可查看原生结果。</sub>

### Download scope and permissions <sub>下载范围与权限</sub>

- The file picker shows the original full filenames. It opens the latest stable release or the current release tag and lists up to one additional version in a collapsed section. Files that match your device appear first. Files for other systems or architectures and unrecognized attachments are also selectable. For paired Windows installers of the same version, per-user installers appear first. The picker links to GitHub’s full list.<br>
  <sub>选择弹窗按原始完整文件名展示成品，优先展开最新稳定版或当前发布标签，另列至多一个折叠版本。适配当前设备的成品排在前面，也可选择其他系统、架构及无法识别类型的附件。成对的同版 Windows 安装器优先列出按用户安装的文件。其余文件和版本可通过弹窗里的 GitHub 完整列表查看。</sub>
- Quick Download filters out auxiliary assets such as checksums, signatures, debug symbols, and group policy configurations. If release files are unavailable, it offers recognized root-level scripts and links to the official download page or a source ZIP when available.<br>
  <sub>Quick Download 过滤校验、签名、调试符号及组策略配置等辅助附件。缺少发布成品时，会提供可识别的根目录脚本，以及项目的官方下载页或源码 ZIP。</sub>
- File and folder downloads are pinned to the selected revision’s commit. When the REST API is available, the extension verifies each file’s size and Git hash. When using directory pages, it checks the revision, directory listing, and transfer completeness. Each download supports up to 1,000 files and 32 MiB in total. The page explains issues such as symlinks, submodules, Git LFS pointers, or unreadable directories. Your browser may adjust saved names, for example from `.editorconfig` to `editorconfig`.<br>
  <sub>指定下载固定到所选版本的提交。REST 接口可用时逐个校验文件大小和 Git 哈希，通过目录网页下载时核对版本、目录清单和文件传输是否完整。每次最多 1,000 个文件、合计 32 MiB。遇到符号链接、子模块、Git LFS 指针或无法完整读取的目录时，页面会说明原因。浏览器可能调整实际保存名，例如将 `.editorconfig` 保存为 `editorconfig`。</sub>
- The extension reads from GitHub’s public API, web pages, and raw file service. If the REST API rate limits requests, it switches to release and directory pages without a sign-in or token. Browser session storage keeps track of when the REST limit resets. If GitHub pages are also unavailable, Quick Download still offers release and source ZIP links when possible. Device operating system and architecture are used locally for matching.<br>
  <sub>扩展通过 GitHub 的公开接口、网页和原始文件服务读取数据。REST API 限流时自动切换到 GitHub 的发布页和目录页，无需登录或配置令牌。扩展用浏览器会话存储记住限流结束时间。GitHub 网页也无法读取时，仍会尽可能提供发布页和源码 ZIP 入口。系统和架构信息只在扩展内用于匹配。</sub>

### Recent updates <sub>最近更新</sub>

- **0.6.5 · 2026-12-03** English–Chinese cross-language search now ships with the extension. Click **文/A** to start using it. The setup page is simpler. <sub>英中跨语言搜索随扩展安装，点击 **文/A** 即可使用，并简化了启用页。</sub>
- **0.6.4 · 2026-12-03** Chrome can use an already available English–Chinese translation component, with the local service as a fallback. <sub>Chrome 可直接使用已就绪的英中翻译组件，并保留本机服务作为回退。</sub>
- **0.6.3 · 2026-12-03** Cross-language search translates hyphenated technical phrases as a unit and preserves the original query and filters. <sub>跨语言检索可整体翻译带连字符的技术短语，并保留原查询和筛选条件。</sub>

[View commit history](../../commits/main/) <sub>[查看提交历史](../../commits/main/)</sub>

### Project status <sub>阶段进度</sub>

- **Download improvements are complete.** Quick Download and individual file and folder downloads passed manual acceptance in version 0.3.3. Both features use rule-based logic.<br>
  <sub>**第一阶段下载优化已完成。** 0.3.3 的快速下载和指定下载均已通过人工验收。下载功能均采用普通程序规则。</sub>
- **AI-powered multilingual search is in development.** The English and Simplified Chinese preview is available for public repositories. Translation quality for short terms and the first release’s language coverage are still being evaluated.<br>
  <sub>**AI 多语言跨语言搜索开发中。** 英语和简体中文公开仓库检索已开放开发预览。短术语的翻译质量和首版语言范围仍在验证。</sub>

The extension follows GitHub’s existing interface and workflows. It adds only the controls and messages needed for its features, with minimal extra steps, resource use, and dependencies. Browser and operating system support will be updated as verification progresses.<br>
<sub>扩展沿用 GitHub 原生界面和操作习惯，只增加必要的入口和提示，尽量减少操作、资源占用和依赖。更多浏览器与操作系统的支持情况将随验证结果更新。</sub>

The project aims to raise awareness and increase adoption among GitHub users who need these features. Its reach will depend on user demand, market conditions, and technical feasibility.<br>
<sub>项目希望让更多有相关需求的 GitHub 网页用户了解并安装扩展。覆盖范围将随实际需求、市场情况和技术可行性调整。</sub>

Report problems or suggest improvements in [GitHub Issues](../../issues). <sub>使用问题和建议可通过 [GitHub Issues](../../issues) 反馈。</sub>

### License <sub>许可证</sub>

Project code is licensed under MIT. Bundled translation engines, models, and components are covered by their respective licenses.<br>
<sub>项目自有代码采用 MIT 许可，附带的翻译引擎、模型及其组件适用各自许可。</sub>

[MIT License](./LICENSE) <sub>[MIT 许可证](./LICENSE)</sub> · [Third-party licenses and sources](./src/search/translation/vendor/NOTICE.md) <sub>[第三方许可与来源说明](./src/search/translation/vendor/NOTICE.md)</sub>
