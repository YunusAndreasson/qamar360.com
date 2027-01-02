import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'

// The two import roots, stated here rather than read from tsconfig (`resolve.tsconfigPaths`). That
// option looks up the tsconfig governing each file, and for one the web tsconfig doesn't include
// (`src/styles.css`) it climbs out of `web/` to the app's own tsconfig, whose `extends:
// "expo/tsconfig.base"` the bundler's resolver cannot follow through Expo's package exports — the
// build failed on it. The website has no business reading the app's config either way.
const SRC = fileURLToPath(new URL('./src/', import.meta.url))

/** public/sitemap.xml lists the pages that are always there; the changelog joins it once it has a
 *  version (src/changelog.json, written by the release script). */
const changelogSitemap: Plugin = {
  name: 'changelog-sitemap',
  applyToEnvironment: (environment) => environment.name === 'client',
  generateBundle() {
    if (JSON.parse(readFileSync(`${SRC}changelog.json`, 'utf8')).length === 0) return
    const sitemap = readFileSync(new URL('./public/sitemap.xml', import.meta.url), 'utf8')
    const entry = '  <url><loc>https://qamar360.com/changelog</loc></url>\n'
    // Written over the copy of public/sitemap.xml in the build.
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap.replace('</urlset>', `${entry}</urlset>`) })
  },
}

const config = defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: SRC },
      { find: /^#\//, replacement: SRC },
    ],
  },
  plugins: [
    cloudflare(),
    // Every page is the same for every visitor, so each is rendered once at build time and served as a static file from the edge.
    // The Worker still answers what is not a file: the retired web app's 301s and the 404.
    tanstackStart({ prerender: { enabled: true, crawlLinks: true, autoSubfolderIndex: false } }),
    viteReact(),
    changelogSitemap,
  ],
})

export default config
