import AppKit
import WebKit

@MainActor
final class Harness: NSObject, WKWebExtensionControllerDelegate, WKWebExtensionWindow, WKWebExtensionTab {
    let controller = WKWebExtensionController()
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
          status:document.querySelector('.ghe-search-status')?.textContent,native:document.querySelector('[data-testid="results-list"]')?.childElementCount,
          app:[...document.querySelectorAll('react-app')].map(a=>[a.getAttribute('app-name'), a.getAttribute('initial-path')]),
          requests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/search?')).map(r=>[r.name,r.responseStatus,r.duration]),
          body: document.body.innerText.slice(0,700)})
        """)
        throw NSError(domain: "Browser validation", code: 1, userInfo: [
            NSLocalizedDescriptionKey: "Timed out: " + script + " / status: " + String(describing: inner)
        ])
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
        _ = try await waitFor("Array.from(document.querySelectorAll('button[aria-label]')).some(b=>b.getAttribute('aria-label') === 'Download file: README')")
        print("Refreshed original results and found the download control in actual GitHub")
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
