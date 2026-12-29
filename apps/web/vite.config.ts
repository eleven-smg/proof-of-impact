import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Read .env* from apps/web even when vite is launched from the repo root.
  const env = loadEnv(mode, import.meta.dirname, 'VITE_');
  return {
    base: env.VITE_BASE || '/',
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // The demo signer backend runs on :8787 and holds the testnet-only keys.
      proxy: {
        '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
      },
    },
  };
});
