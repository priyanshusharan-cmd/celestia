import { defineConfig } from 'vite';

// Relative paths let the built site be served from any folder.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
});
