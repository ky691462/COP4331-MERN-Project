import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Lighthouse: start downloading the main font (Bricolage Grotesque, Latin letters)
// together with the CSS instead of after it. Without this the page first draws in
// the fallback font and then jumps when Bricolage arrives, which Lighthouse counts
// as layout shift (CLS). The font file name has a hash, so we look it up in the
// finished build and add <link rel="preload"> for it to index.html.
function preloadMainFont(): Plugin {
  return {
    name: 'preload-main-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const font = Object.keys(ctx.bundle ?? {}).find((file) =>
          /bricolage-grotesque-latin-wght-normal-.*\.woff2$/.test(file))
        if (!font) return html
        return [{
          tag: 'link',
          attrs: { rel: 'preload', href: `/${font}`, as: 'font', type: 'font/woff2', crossorigin: '' },
          injectTo: 'head',
        }]
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), preloadMainFont()],
})
