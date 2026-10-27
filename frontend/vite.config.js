import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Browser fetch('/api/...') is forwarded to the Express API (http://api:3001 inside Docker).
    proxy: { '/api': { target: process.env.API_PROXY_TARGET || 'http://localhost:3001', changeOrigin: true } }
  }
});
