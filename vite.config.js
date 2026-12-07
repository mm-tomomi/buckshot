import { defineConfig } from 'vite';

// Relative base so the static build works from any path (Cloudflare Pages, Netlify, a LAN share).
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
});
