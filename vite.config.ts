import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
  },
  esbuild: {
    target: 'esnext',
  },
  // Vite pre-bundles dependencies with its own esbuild config during `dev`.
  // pdfjs-dist v4 uses top-level await, so the dep optimizer needs ESNext too.
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
});
