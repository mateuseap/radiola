// The room in the engine of macOS: loads the page, waits, and counts the colours that were drawn.
// The screen of the cloud machine never shows WebGL, not even the smallest one, so this asks the engine for its own picture.
import AppKit
import WebKit
let app = NSApplication.shared; app.setActivationPolicy(.regular)
let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1000, height: 640), styleMask: [.titled], backing: .buffered, defer: false)
let view = WKWebView(frame: window.contentLayoutRect); window.contentView = view; window.makeKeyAndOrderFront(nil); app.activate(ignoringOtherApps: true)
view.load(URLRequest(url: URL(string: CommandLine.arguments[1])!))
DispatchQueue.main.asyncAfter(deadline: .now() + 14) {
  view.takeSnapshot(with: nil) { image, error in
    guard let data = image?.tiffRepresentation, let map = NSBitmapImageRep(data: data) else { print("no picture", error ?? ""); exit(1) }
    try? map.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
    var seen = Set<UInt32>(); var pixel = [Int](repeating: 0, count: 4)
    for y in stride(from: 0, to: map.pixelsHigh, by: 3) { for x in stride(from: 0, to: map.pixelsWide, by: 3) { map.getPixel(&pixel, atX: x, y: y); seen.insert(UInt32(pixel[0]) << 16 | UInt32(pixel[1]) << 8 | UInt32(pixel[2])) } }
    print("\(seen.count) colours"); exit(seen.count > 3000 ? 0 : 1)
  }
}
app.run()
