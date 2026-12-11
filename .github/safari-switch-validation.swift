import AppKit
import ApplicationServices

func attribute(_ item: AXUIElement, _ name: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(item, name as CFString, &value) == .success ? value : nil
}

func inspect(_ item: AXUIElement, depth: Int, match: String?, action: String) -> Bool {
    let role = (attribute(item, "AXRole") as? String) ?? ""
    let title = (attribute(item, "AXTitle") as? String) ?? ""
    let description = (attribute(item, "AXDescription") as? String) ?? ""
    let identifier = (attribute(item, "AXIdentifier") as? String) ?? ""
    let value = attribute(item, "AXValue")
    let labels = [title, description, identifier].filter { !$0.isEmpty }
    if let match, action == "find", (labels + [value as? String ?? ""]).contains(where: { $0.contains(match) }) {
        print("FOUND", role, match)
        return true
    }
    if let match, labels.contains(where: { $0.localizedCaseInsensitiveContains(match) }), action == "press", role != "AXApplication" {
        let result = AXUIElementPerformAction(item, kAXPressAction as CFString)
        print("PRESS", role, labels, result.rawValue)
        if result == .success { return true }
    }
    if match == nil && (!labels.isEmpty || depth < 3) {
        let state = value as? NSNumber
        print(String(repeating: " ", count: depth), role, labels.joined(separator: " | "), state?.stringValue ?? (role == "AXStaticText" ? (value as? String ?? "").prefix(350).description : ""))
    }
    if depth < 15, let children = attribute(item, "AXChildren") as? [AXUIElement] {
        for child in children {
            if inspect(child, depth: depth + 1, match: match, action: action) { return true }
        }
    }
    return false
}

func locate(_ item: AXUIElement, _ depth: Int, _ predicate: (AXUIElement) -> Bool) -> AXUIElement? {
    if predicate(item) { return item }
    if depth > 0, let children = attribute(item, "AXChildren") as? [AXUIElement] {
        for child in children {
            if let result = locate(child, depth - 1, predicate) { return result }
        }
    }
    return nil
}

func label(_ item: AXUIElement) -> String {
    ["AXTitle", "AXDescription", "AXIdentifier", "AXValue"].compactMap { attribute(item, $0) as? String }.joined(separator: " ")
}

func key(_ code: CGKeyCode, flags: CGEventFlags) {
    for down in [true, false] {
        let event = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)
        event?.flags = flags
        event?.post(tap: .cghidEventTap)
    }
}

func paste(_ text: String) {
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(text, forType: .string)
    key(9, flags: .maskCommand)
}

let command = CommandLine.arguments.dropFirst()
let action = command.first ?? "dump"
if action == "authenticate", let password = readLine() {
    let units = Array(password.utf16)
    for down in [true, false] {
        let event = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down)
        units.withUnsafeBufferPointer { pointer in
            event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: pointer.baseAddress)
        }
        event?.post(tap: .cghidEventTap)
    }
    Thread.sleep(forTimeInterval: 0.5)
    key(36, flags: [])
    exit(0)
}
let bundle = ProcessInfo.processInfo.environment["GHE_AX_APP"] ?? "com.apple.Safari"
guard let safari = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first else {
    print("Application is not running:", bundle)
    exit(5)
}
let item = AXUIElementCreateApplication(safari.processIdentifier)
if action == "enable-user-switch" {
    guard var node = locate(item, 18, { label($0).localizedCaseInsensitiveContains("Fast User Switching") }) else {
        print("Fast User Switching section was not exposed")
        exit(8)
    }
    for _ in 0..<4 {
        if let control = locate(node, 5, { element in
            (attribute(element, "AXRole") as? String) == "AXPopUpButton" &&
            (label(element).localizedCaseInsensitiveContains("Show in Menu Bar") ||
             label(element).localizedCaseInsensitiveContains("Don't Show"))
        }) {
            let status = AXUIElementPerformAction(control, kAXPressAction as CFString)
            print("Opened preference dropdown", status.rawValue, label(control))
            Thread.sleep(forTimeInterval: 1)
            if inspect(item, depth: 0, match: "Icon", action: "press") { exit(0) }
            inspect(item, depth: 0, match: nil, action: "dump")
            exit(10)
        }
        var parent: CFTypeRef?
        guard AXUIElementCopyAttributeValue(node, "AXParent" as CFString, &parent) == .success, let parent else { break }
        node = parent as! AXUIElement
    }
    print("Fast User Switching dropdown was not available")
    exit(9)
} else if action == "settings" {
    safari.activate()
    key(43, flags: .maskCommand)
} else if action == "close" {
    key(13, flags: .maskCommand)
} else if action == "folder", let path = command.dropFirst().first {
    key(5, flags: [.maskCommand, .maskShift])
    Thread.sleep(forTimeInterval: 1)
    paste(path)
    Thread.sleep(forTimeInterval: 0.4)
    key(36, flags: [])
    Thread.sleep(forTimeInterval: 1)
    key(36, flags: [])
} else {
    let match = command.dropFirst().first
    if !inspect(item, depth: 0, match: match, action: action), match != nil { exit(1) }
}




