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
        let inner = try? await js("document.querySelector('#ghe-site-translation output')?.textContent")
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
        view.load(URLRequest(url: URL(string: "https://github.com/js-primer/js-primer")!))
        _ = try await waitFor("document.querySelector('#ghe-site-translation summary') !== null")
        let original = try await waitFor("document.querySelector('article.markdown-body p')?.textContent") as? String
        print("Original", original ?? "")
        _ = try await js("document.querySelector('#ghe-site-translation summary').click()")
        let languages = try await waitFor("document.querySelectorAll('#ghe-site-translation option').length") as? Int
        guard languages == 17 else { throw NSError(domain: "Unexpected language count", code: languages ?? 0) }
        print("Available target languages:", languages!)
        _ = try await js("document.querySelector('#ghe-site-translation select').value = 'en'; document.querySelector('#ghe-site-translation form .ghe-button').click()")
        let translation = try await waitFor("document.querySelector('article.markdown-body p')?.textContent?.match(/introduction to JavaScript/i) ? document.querySelector('article.markdown-body p').textContent : null", seconds: 135)
        print("Translated", translation ?? "")
        _ = try await js("document.querySelector('#ghe-site-translation button[type=button]').click()")
        let restored = try await js("document.querySelector('article.markdown-body p').textContent") as? String
        guard restored == original else { throw NSError(domain: "Restore content did not match", code: 1) }
        print("Restored", restored ?? "")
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

