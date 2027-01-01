import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const base = env.VITE_BASE_PATH || '/dear-days/';
  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icons/dear-days.svg', 'icons/dear-days-192.png', 'icons/dear-days-512.png'],
        manifest: {
          id: base,
          name: 'dear days.',
          short_name: 'dear days.',
          description: 'A quiet paper journal for your days.',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#e6d2a3',
          background_color: '#e6d2a3',
          icons: [
            { src: 'icons/dear-days-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
            { src: 'icons/dear-days-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          navigateFallback: 'index.html',
          globPatterns: ['**/*.{html,js,css,svg,png,webmanifest,ico}'],
          runtimeCaching: [],
        },
      }),
    ],
    base,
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
