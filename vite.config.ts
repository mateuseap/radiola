import { defineConfig } from 'vite'

// WebKitGTK, WKWebView of macOS 14 and WebView2: all of them read this.
export default defineConfig({ server: { port: 5300, strictPort: true }, build: { target: 'es2022', assetsInlineLimit: 0 }, clearScreen: false })
