import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    base: env.VITE_BASE_PATH || '/dear-days/',
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('/node_modules/')) return;
            if (/\/(?:@firebase\/firestore|firebase\/firestore)/.test(id)) return 'firebase-firestore';
            if (/\/(?:@firebase\/auth|firebase\/auth)/.test(id)) return 'firebase-auth';
            if (/\/(?:@firebase\/storage|firebase\/storage)/.test(id)) return 'firebase-storage';
            if (/\/(?:react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
            if (id.includes('/@firebase/')) return 'firebase-core';
          },
        },
      },
    },
  };
});
