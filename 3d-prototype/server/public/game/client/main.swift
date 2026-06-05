// Riftborne native macOS game client — own window via WKWebView (no browser).
// Serves the game over loopback http (ES modules need an http origin) and renders
// it inside a native NSWindow. WebGL/Three.js run in the system WebKit engine.
import Cocoa
import WebKit

let GAME_DIR = "/Users/tuc/projects/riftborne/3d-prototype"
let PORT = 8791
let GAME_URL = "http://127.0.0.1:\(PORT)/index.html"

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, NSWindowDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?

    func applicationDidFinishLaunching(_ note: Notification) {
        startServer()

        let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1480, height: 920),
                          styleMask: style, backing: .buffered, defer: false)
        window.title = "STRATEGY-ONLINE"
        window.minSize = NSSize(width: 1024, height: 680)
        window.backgroundColor = NSColor(calibratedRed: 0.039, green: 0.055, blue: 0.086, alpha: 1)
        window.collectionBehavior = [.fullScreenPrimary]
        window.center()
        window.delegate = self

        let cfg = WKWebViewConfiguration()
        cfg.preferences.setValue(true, forKey: "developerExtrasEnabled")
        if #available(macOS 11.0, *) {
            cfg.defaultWebpagePreferences.allowsContentJavaScript = true
        }
        web = WKWebView(frame: window.contentView!.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = false
        // avoid a white flash before the dark game paints (private key — guard against KVC crash)
        if web.responds(to: NSSelectorFromString("_setDrawsBackground:")) {
            web.setValue(false, forKey: "drawsBackground")
        }
        window.contentView!.addSubview(web)

        loadWhenReady(retries: 50)

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        // CRITICAL: make the web view the first responder so WASD/QE keydowns reach the game JS
        window.initialFirstResponder = web
        window.makeFirstResponder(web)
    }

    // keep the web view focused whenever the window becomes key (e.g. after Cmd-Tab)
    func windowDidBecomeKey(_ note: Notification) { window.makeFirstResponder(web) }

    func startServer() {
        let p = Process()
        p.launchPath = "/bin/sh"
        p.arguments = ["-c", "pkill -f 'http.server \(PORT)' 2>/dev/null; sleep 0.2; cd '\(GAME_DIR)' && exec /usr/bin/python3 -m http.server \(PORT) --bind 127.0.0.1"]
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        do { try p.run(); server = p } catch { NSLog("server start failed: \(error)") }
    }

    func loadWhenReady(retries: Int) {
        let probe = URL(string: GAME_URL)!
        func attempt(_ left: Int) {
            let task = URLSession.shared.dataTask(with: probe) { _, resp, _ in
                let ok = (resp as? HTTPURLResponse)?.statusCode == 200
                DispatchQueue.main.async {
                    if ok || left <= 0 {
                        var req = URLRequest(url: probe); req.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
                        self.web.load(req)
                    } else {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { attempt(left - 1) }
                    }
                }
            }
            task.resume()
        }
        attempt(retries)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ note: Notification) { server?.terminate() }
    @objc func reload(_ s: Any?) { web.reloadFromOrigin() }
    @objc func toggleFullScreen(_ s: Any?) { window.toggleFullScreen(nil) }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)

// minimal menu so Cmd-Q / Cmd-R / fullscreen work
let mainMenu = NSMenu()
let appItem = NSMenuItem(); mainMenu.addItem(appItem)
let appMenu = NSMenu()
appMenu.addItem(withTitle: "Reload", action: #selector(AppDelegate.reload(_:)), keyEquivalent: "r")
appMenu.addItem(withTitle: "Enter Full Screen", action: #selector(AppDelegate.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
appMenu.addItem(NSMenuItem.separator())
appMenu.addItem(withTitle: "Quit STRATEGY-ONLINE", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
appItem.submenu = appMenu
app.mainMenu = mainMenu

app.run()
