import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Resolve the kit's directory imports to explicit JS files in both dev and production.
const uiAliases = Object.fromEntries(
  ['Badge', 'BaseButton', 'Select', 'Skeleton'].map(name => [
    `#ui/Common/${name}`,
    `@node-core/ui-components/Common/${name}/index.js`
  ])
)

export default defineConfig({
  publicDir: false,
  server: {
    allowedHosts: ['.plt.local'],
    fs: {
      // The Worker imports server modules and the roster outside the client root.
      allow: [fileURLToPath(new URL('../..', import.meta.url))]
    }
  },
  resolve: { alias: uiAliases },
  plugins: [
    tailwindcss(),
    cloudflare({
      configPath: fileURLToPath(new URL('../../wrangler.jsonc', import.meta.url)),
      persistState: { path: fileURLToPath(new URL('../../.wrangler/state', import.meta.url)) },
      viteEnvironment: { name: 'worker' }
    })
  ],
  optimizeDeps: { esbuildOptions: { alias: uiAliases } }
})
