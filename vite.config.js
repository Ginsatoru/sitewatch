import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // release/ holds built installers; watching it makes dev reload while building
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/release/**'] } },
  build: { outDir: 'dist', emptyOutDir: true },
});