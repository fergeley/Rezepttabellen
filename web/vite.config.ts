import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  base: './',
  // „webseite“: alles in einer JS-Datei, damit server/src/webseite.ts sie einbetten kann
  build: mode === 'webseite' ? { outDir: 'dist-webseite', assetsInlineLimit: 0, rollupOptions: { output: { inlineDynamicImports: true } } } : {},
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/medien': 'http://localhost:8080',
      '/fotos': 'http://localhost:8080',
    },
  },
}));
