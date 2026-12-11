import AppKit
import WebKit

@MainActor
final class Harness: NSObject, WKWebExtensionControllerDelegate, WKWebExtensionWindow, WKWebExtensionTab, WKNavigationDelegate, WKDownloadDelegate {
    let controller = WKWebExtensionController()
    var filename: String?
    var destination: URL?
    var finished = false
    var downloadError: (any Error)?
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1250, height: 850),
                          styleMask: [.titled, .resizable], backing: .buffered, defer: false)
    lazy var view: WKWebView = {
        let config = WKWebViewConfiguration()
        config.webExtensionController = controller
        return WKWebView(frame: window.contentView!.bounds, configuration: config)
    }()

    func webExtensionController(_ controller: WKWebExtensionController, openWindowsFor context: WKWebExtensionContext) -> [any WKWebExtensionWindow] { [self] }
    func webExtensionController(_ controller: WKWebExtensionController, focusedWindowFor context: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { self }
    func tabs(for context: WKWebExtensionContext) -> [any WKWebExtensionTab] { [self] }
    func activeTab(for context: WKWebExtensionContext) -> (any WKWebExtensionTab)? { self }
    func window(for context: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { self }
    func webView(for context: WKWebExtensionContext) -> WKWebView? { view }
    func url(for context: WKWebExtensionContext) -> URL? { view.url }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        // Follow ordinary HTTPS navigation through GitHub's redirect. The attachment response
        // becomes a download below. Blob downloads have no network response.
        action.shouldPerformDownload && action.request.url?.scheme == "blob" ? .download : .allow
    }

    func webView(_ view: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let attachment = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        return attachment?.lowercased().hasPrefix("attachment") == true ? .download : .allow
    }

    func webView(_ view: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ view: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        filename = suggestedFilename
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        destination = url
        return url
    }

    func downloadDidFinish(_ download: WKDownload) {
        finished = true
    }

    func download(_ download: WKDownload, didFailWithError error: any Error, resumeData: Data?) {
        let network = error as NSError
        let url = (network.userInfo[NSURLErrorFailingURLErrorKey] as? URL)
        print("Download error:", network.domain, network.code, url?.host ?? "", url?.path ?? "")
        downloadError = error
    }

    func js(_ script: String) async throws -> Any? {
        try await view.evaluateJavaScript(script)
    }

    func waitFor(_ script: String, seconds: Int = 25) async throws -> Any? {
        for _ in 0..<(seconds * 2) {
            if let item = try? await js(script), !(item is NSNull), (item as? NSNumber)?.intValue != 0 {
                return item
            }
            try await Task.sleep(nanoseconds: 500_000_000)
        }
        let inner = try? await js("""
        JSON.stringify({error:document.documentElement.dataset.gheSearchError, background:document.documentElement.dataset.gheBackground,url:location.href,title:document.title,button:document.querySelector('#ghe-cross-language-toggle')?.outerHTML,
          status:document.querySelector('.ghe-search-status')?.textContent,native:document.querySelector('[data-testid="results-list"]')?.childElementCount,quick:document.querySelector('#ghe-quick-download')?.outerHTML,panel:document.querySelector('#ghe-download-panel')?.innerText,platform:navigator.platform,navigation:typeof window.navigation,
          app:[...document.querySelectorAll('react-app')].map(a=>[a.getAttribute('app-name'), a.getAttribute('initial-path')]),
          requests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/search?')).map(r=>[r.name,r.responseStatus,r.duration]),
          body: document.body.innerText.slice(0,700)})
        """)
        throw NSError(domain: "Browser validation", code: 1, userInfo: [
            NSLocalizedDescriptionKey: "Timed out: " + script + " / status: " + String(describing: inner)
        ])
    }

    func verify(_ condition: Bool, _ message: String) throws {
        guard condition else {
            throw NSError(domain: "Browser validation", code: 2, userInfo: [NSLocalizedDescriptionKey: message])
        }
    }

    func waitForDownload() async throws -> (String, URL) {
        for _ in 0..<90 {
            if let error = downloadError { throw error }
            if finished, let filename, let destination { return (filename, destination) }
            try await Task.sleep(nanoseconds: 500_000_000)
        }
        let status = try? await js("document.querySelector('#ghe-download-panel [role=status], .ghe-selection-notice [role=status]')?.textContent")
        throw NSError(domain: "Browser validation", code: 2, userInfo: [
            NSLocalizedDescriptionKey: "Expected a download. Page status: " + String(describing: status)
        ])
    }

    func resetDownload() {
        if let destination { try? FileManager.default.removeItem(at: destination) }
        filename = nil
        destination = nil
        finished = false
        downloadError = nil
    }

    func archiveList(_ command: String, _ args: [String]) throws -> String {
        let process = Process()
        let output = Pipe()
        process.executableURL = URL(fileURLWithPath: command)
        process.arguments = args
        process.standardOutput = output
        try process.run()
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        try verify(process.terminationStatus == 0, "Invalid archive")
        return String(decoding: data, as: UTF8.self)
    }

    func checkStandaloneHistory(from source: URL) async throws {
        let nativeHistory = try await js("typeof window.navigation === 'object'") as? Bool
        if nativeHistory != true {
            try verify(ProcessInfo.processInfo.operatingSystemVersion.majorVersion < 26, "Navigation API is missing in the current WebKit")
            print("Standalone history skipped: Navigation API is absent in this older system WebKit.")
            return
        }
        let historyCode = try String(contentsOf: source.appendingPathComponent("navigation/page.js"), encoding: .utf8)
        let standalone = """
        (() => {
          const nativeMatchMedia = window.matchMedia.bind(window);
          window.matchMedia = function(query) {
            const result = nativeMatchMedia(query);
            if (query === "(display-mode: standalone)") Object.defineProperty(result, "matches", { value: true });
            return result;
          };
          \(historyCode)
          delete window.matchMedia;
        })();
        """
        view.configuration.userContentController.addUserScript(WKUserScript(
            source: standalone, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        view.load(URLRequest(url: URL(string: "https://github.com/octocat/Hello-World")!))
        let back = "document.querySelector('#ghe-history-navigation button[aria-label=\"Go back\"]')"
        let forward = "document.querySelector('#ghe-history-navigation button[aria-label=\"Go forward\"]')"
        _ = try await waitFor("location.pathname === '/octocat/Hello-World' && window.navigation && !!\(back)")
        _ = try await js("history.pushState(null, '', '#ghe-navigation-check')")
        _ = try await waitFor("\(back)?.disabled === false && \(forward)?.disabled === true")
        _ = try await js("\(back).click()")
        _ = try await waitFor("!location.hash && \(forward)?.disabled === false")
        _ = try await js("\(forward).click()")
        _ = try await waitFor("location.hash === '#ghe-navigation-check' && \(forward)?.disabled === true")
        print("Native WebKit history traversed both directions with controlled standalone display")
    }


    func run() async throws {
        let source = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let ext = try await WKWebExtension(resourceBaseURL: source)
        let context = WKWebExtensionContext(for: ext)
        for permission in ext.requestedPermissions {
            context.setPermissionStatus(.grantedExplicitly, for: permission)
        }
        for pattern in ext.requestedPermissionMatchPatterns {
            context.setPermissionStatus(.grantedExplicitly, for: pattern)
        }
        for url in ["https://github.com/", "https://api.github.com/"] {
            context.setPermissionStatus(.grantedExplicitly, for: URL(string: url)!)
        }
        controller.delegate = self
        window.contentView = view
        view.navigationDelegate = self
        window.makeKeyAndOrderFront(nil)
        try controller.load(context)
        controller.didOpenWindow(self)
        controller.didOpenTab(self)
        print("Loaded candidate. Manifest errors:", ext.errors.map(\.localizedDescription))
        guard ext.errors.isEmpty else { throw NSError(domain: "Manifest validation", code: 1) }
        view.load(URLRequest(url: URL(string: "https://github.com/search?q=task+queue&type=repositories")!))
        _ = try await waitFor("document.querySelector('#ghe-cross-language-toggle') !== null")
        _ = try await js("document.querySelector('#ghe-cross-language-toggle').click()")
        let count = try await waitFor("document.querySelectorAll('[data-ghe-search-row]').length", seconds: 60)
        print("Actual GitHub search, merged row count:", count ?? 0)
        _ = try await js("document.querySelector('#ghe-cross-language-toggle').click()")
        _ = try await waitFor("document.querySelector('[data-ghe-search-row]') === null")
        view.reload()
        _ = try await waitFor("document.querySelector('#ghe-cross-language-toggle')?.getAttribute('aria-pressed') === 'false'")
        view.load(URLRequest(url: URL(string: "https://github.com/octocat/Hello-World")!))
        let readme = "Array.from(document.querySelectorAll('button[aria-label]')).find(b=>b.getAttribute('aria-label') === 'Download file: README' && b.getClientRects().length)"
        _ = try await waitFor("!!(\(readme))")
        let normal = try await js("document.querySelector('#ghe-history-navigation') === null") as? Bool
        try verify(normal == true, "Standalone controls appeared in normal WebKit mode")
        _ = try await js("(\(readme)).click()")
        let (readmeName, readmeURL) = try await waitForDownload()
        let text = try String(contentsOf: readmeURL, encoding: .utf8)
        try verify(readmeName == "README" && text.localizedCaseInsensitiveContains("Hello World"), "Unexpected README file")
        print("Downloaded and checked the real GitHub README")

        resetDownload()
        view.load(URLRequest(url: URL(string: "https://github.com/pallets/click/tree/8.1.7/examples")!))
        let folder = "Array.from(document.querySelectorAll('button[aria-label]')).find(b=>b.getAttribute('aria-label') === 'Download folder: complex' && b.getClientRects().length)"
        _ = try await waitFor("!!(\(folder))")
        _ = try await js("(\(folder)).click()")
        let (folderName, folderURL) = try await waitForDownload()
        try verify(folderName == "complex.zip", "Unexpected folder filename")
        let zipReport = try archiveList("/usr/bin/unzip", ["-t", folderURL.path])
        try verify(zipReport.contains("complex/") && zipReport.contains("No errors detected"), "Folder ZIP contents were missing or invalid")
        print("Downloaded and integrity-checked the real GitHub folder ZIP")

        var historyFailure: (any Error)?
        do {
            try await checkStandaloneHistory(from: source)
        } catch {
            historyFailure = error
            print("Standalone history validation failed:", error.localizedDescription)
        }

        resetDownload()
        view.load(URLRequest(url: URL(string: "https://github.com/peco/peco/releases/latest")!))
        _ = try await waitFor("location.pathname.startsWith('/peco/peco/releases/') && !!document.querySelector('#ghe-quick-download')")
        _ = try await js("document.querySelector('#ghe-quick-download').click()")
        #if arch(arm64)
        let localArchitecture = "arm64"
        #else
        let localArchitecture = "amd64"
        #endif
        let macArchive = "Array.from(document.querySelectorAll('#ghe-download-panel a[download]')).find(a=>/peco.*(darwin|macos).*\(localArchitecture).*(zip|tar\\.gz)$/i.test(a.download))"
        _ = try await waitFor("!!document.querySelector('#ghe-download-panel')", seconds: 35)
        _ = try await js("document.querySelector('#ghe-download-panel details')?.setAttribute('open','')")
        _ = try await waitFor("!!(\(macArchive))")
        let asset = try await js("(\(macArchive)).download") as? String
        _ = try await js("(\(macArchive)).click()")
        print("Selected Quick Download asset:", asset ?? "none")
        let (assetName, assetURL) = try await waitForDownload()
        try verify(assetName == asset, "Unexpected macOS release file")
        let releaseContents = try archiveList("/usr/bin/tar", ["-tf", assetURL.path])
        try verify(releaseContents.split(separator: "\n").contains { $0.hasSuffix("/peco") || $0 == "peco" },
                   "Expected peco executable inside the macOS release archive")
        print("Selected macOS release in Quick Download and verified the real archive:", assetName)
        resetDownload()

        if let historyFailure { throw historyFailure }
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
Task { @MainActor in
    let harness = Harness()
    do { try await harness.run(); exit(0) }
    catch { FileHandle.standardError.write(Data(("Browser validation failed: " + error.localizedDescription + "\n").utf8)); exit(1) }
}
app.run()
