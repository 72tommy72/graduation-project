import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Same origin for the app and the API, so the refresh-token cookie just works.
  const proxy = { '/api': { target: env.API_URL || 'http://localhost:3000', changeOrigin: true, xfwd: true } };

  return {
    plugins: [react()],
    // The port must match FRONTEND_URL in the backend's .env.
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
  };
});
