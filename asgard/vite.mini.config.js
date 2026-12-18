import { defineConfig } from 'vite';

// Pickle mini-app build: emit one classic IIFE bundle (assets/app.js) so the
// mini-app WebView never has to load <script type="module" crossorigin>
// (which it blocks -> the page froze at the 0% loading screen).
function miniHtmlPlugin() {
  return {
    name: 'mini-iife-html',
    enforce: 'post',
    transformIndexHtml(html) {
      let out = html;
      out = out.replace(/<html lang="ko">/, '<html lang="ko" data-wide>');
      out = out.replace(/<link rel="modulepreload"[^>]*>\s*/g, '');
      out = out.replace(/\s+crossorigin(="[^"]*")?/g, '');
      out = out.replace(/<script[^>]*src="\.\/assets\/app\.js"[^>]*><\/script>/, '<script defer src="./assets/app.js"></script>');
      return out;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [miniHtmlPlugin()],
  build: {
    outDir: 'dist-mini',
    assetsDir: 'assets',
    target: 'es2020',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
