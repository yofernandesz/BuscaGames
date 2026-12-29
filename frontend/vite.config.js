import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), VitePWA({
    disable: process.env.VITE_GITHUB_PAGES === 'true',
    injectRegister: false,
    registerType: 'prompt',
    manifest: {
      id: '/',
      name: 'BuscaGames',
      short_name: 'BuscaGames',
      description: 'Descubra jogos, organize sua biblioteca e compartilhe suas descobertas.',
      lang: 'pt-BR',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#0b0a12',
      background_color: '#0b0a12',
      icons: [
        { src: 'pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['assets/**/*.{js,css,woff2}', 'offline.html'],
      navigateFallback: null,
      skipWaiting: false,
      clientsClaim: true,
      cleanupOutdatedCaches: true,
      runtimeCaching: [{
        // Serializado pelo Workbox. Nenhuma navegação ou resposta da API entra no cache.
        urlPattern: ({ request, url, sameOrigin }) => sameOrigin && request.mode === 'navigate'
          && !/^\/api(?:\/|$)/.test(url.pathname),
        handler: 'NetworkOnly',
        options: { fetchOptions: { cache: 'no-store' }, precacheFallback: { fallbackURL: '/offline.html' } },
      }],
    },
  })],

  server: {
    fs: { allow: [fileURLToPath(new URL('.', import.meta.url)), fileURLToPath(new URL('../shared', import.meta.url))] },
    proxy: { "/api": "http://127.0.0.1:3001" },
    host: "0.0.0.0",
    allowedHosts: [
      ".trycloudflare.com"
    ],
  },

  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test/setup.js",
    alias: { "virtual:pwa-register": fileURLToPath(new URL("./src/test/pwaRegister.js", import.meta.url)) },
  },
});
