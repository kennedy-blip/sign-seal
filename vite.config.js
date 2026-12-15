import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['sign-seal.svg'],
      manifest: {
        name: 'SIGN-SEAL — Document & Evidence Studio',
        short_name: 'SIGN-SEAL',
        description: 'Local-first document preparation and tamper-evident evidence workspace.',
        theme_color: '#090b12',
        background_color: '#090b12',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/sign-seal.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true
      }
    })
  ],
  base: './',
  build: { target: 'es2022' }
});
