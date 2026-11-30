import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

const siteUrl = (
  process.env.VITE_SITE_URL || 'https://alfred-finance.desenvolvimento-41b.workers.dev'
).replace(/\/$/, '')

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-site-url',
      transformIndexHtml: (html) => html.replace(/%SITE_URL%/g, siteUrl),
    },
  ],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
})
