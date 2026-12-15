import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const fixture = (name: string) => path.join(root, 'tests/ui', name)
export default defineConfig({
  plugins: [
    { name: 'survey-fixture-auth', enforce: 'pre', resolveId(source, importer) {
      if (source === './AuthContext' && importer?.includes('/src/auth/')) return fixture('fixtureAuth.tsx')
    } },
    react(),
  ],
  resolve: { alias: [
    { find: /^@\/auth\/AuthContext$/, replacement: fixture('fixtureAuth.tsx') },
    { find: /^@\/db\/supabaseClient$/, replacement: fixture('fixtureDb.ts') },
    { find: '@', replacement: path.join(root, 'src') },
  ] },
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
})
