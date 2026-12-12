import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import pwa from './build/pwa.js'
import languagePages from './build/languagePages.js'
import pkg from './package.json' with { type: 'json' }

// base: './' makes the build work from any folder or static host (even file-less subpaths).
export default defineConfig({
  base: './',
  // languagePages: the page's copy in each language, for search engines (src/pageLanguages.js).
  plugins: [vue(), languagePages(), pwa()],
  // Shown in Settings, so people can tell which version they're running.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
})
