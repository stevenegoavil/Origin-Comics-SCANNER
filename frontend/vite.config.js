import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// The JS backend is called through same-origin /api so the browser never needs CORS.
// Dev: proxied here (set API_TARGET if the backend is not on :3000).
export default defineConfig({
  // basicSsl: a self-signed https certificate, so the phone allows live camera scanning on the LAN
  plugins: [react(), tailwindcss(), basicSsl()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
    dedupe: ['react', 'react-dom'],
  },
  server: {
    // phone testing on the LAN: camera APIs need https or localhost
    host: true,
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
