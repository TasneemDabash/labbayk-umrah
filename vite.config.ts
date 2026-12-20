import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'production-content-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler: html => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'">`),
    },
  }],
  build: {
    target: ['safari17', 'chrome107', 'firefox104'],
    manifest: true,
    assetsInlineLimit: 0,
  },
})
