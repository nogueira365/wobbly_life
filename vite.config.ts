import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    open: false
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat']
  }
});
