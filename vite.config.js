import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src',
  // File .env ada di folder project (satu level di atas root Vite).
  envDir: '..',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true
  },
  server: {
    host: '127.0.0.1',
    port: 5173
  }
});
