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
      allow: ['.', '../shared/models.ts', '../../node_modules'].map(path => fileURLToPath(new URL(path, import.meta.url)))
    }
  },
  resolve: { alias: uiAliases },
  plugins: [tailwindcss()],
  optimizeDeps: { esbuildOptions: { alias: uiAliases } }
})
