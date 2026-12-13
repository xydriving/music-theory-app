import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const base = mode === 'production' ? '/music-theory-app/' : '/';
  return {
    base,
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vexflow: ['vexflow'],
            react: ['react', 'react-dom'],
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon-192.svg', 'icon-512.svg', 'icon-192.png', 'icon-512.png'],
        manifest: {
          name: '乐理轻练 · 钢琴与视唱练耳',
          short_name: '乐理轻练',
          description: '每天 15 分钟，面向钢琴学习者的视唱练耳与乐理循序渐进助手',
          theme_color: '#10B981',
          background_color: '#F7FAF9',
          display: 'standalone',
          orientation: 'any',
          start_url: base,
          scope: base,
          icons: [
            {
              src: 'icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        },
      }),
    ],
  };
});
