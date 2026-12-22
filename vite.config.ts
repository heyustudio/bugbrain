import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function resolveBase(raw?: string): string {
  if (!raw) return './';
  if (raw === './') return './';
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

export default defineConfig({
  base: resolveBase(process.env.VITE_BASE),
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl';
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
