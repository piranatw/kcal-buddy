/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite serves the PWA on :5173 and proxies /api to the Express server on :8787.
// Prod: `npm run build` then `npm start` — Express serves dist/ and /api from one origin.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // reachable from the iPhone on the same Wi-Fi (note: PWA install needs HTTPS, see README)
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'shared/**/*.test.ts'] },
});
