import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  for (const [name, value] of Object.entries(env)) {
    if (/secret|service.role|password/i.test(name) || value.startsWith('sb_secret_')) {
      throw new Error('Variabile privilegiata non consentita nel frontend: ' + name)
    }
    const parts = value.split('.')
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
        if (payload.role === 'service_role') throw new Error('PRIVILEGED_KEY')
      } catch (error) {
        if (error instanceof Error && error.message === 'PRIVILEGED_KEY') {
          throw new Error('Chiave service_role non consentita nel frontend: ' + name)
        }
      }
    }
  }
  return {
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), './src') } },
    server: { port: 5173 },
  }
})
