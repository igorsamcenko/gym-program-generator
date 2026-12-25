import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// base відповідає назві репозиторію — так GitHub Pages віддає ресурси
// з правильного шляху https://<user>.github.io/gym-program-generator/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["pwa-icon.svg", "pwa-192x192.png", "pwa-512x512.png", "apple-touch-icon.png"],
      manifest: {
        name: "Конструктор тренувань",
        short_name: "Тренування",
        description: "Персональна програма силових тренувань із журналом прогресу.",
        lang: "uk",
        start_url: ".",
        scope: ".",
        display: "standalone",
        background_color: "#E9EDEA",
        theme_color: "#14181A",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,jpg,jpeg}"],
        globIgnores: ["assets/exceljs*.js", "exercise-media/bw-curl-row.webp", "exercise-media/band-calf-v2.webp", "exercise-media/band-leg-ext.webp", "exercise-media/band-calf-thigh.webp", "exercise-media/machine-pullover-v2.webp", "exercise-media/bw-lat-hold.webp", "exercise-media/band-leg-ext-anchor.webp"],
        runtimeCaching: [
          // Ролики вправ із програми застосунок кладе сюди сам (src/offlineMotion.js), тож рух видно й без інтернету.
          {
            urlPattern: /\/exercise-motion\/[^/]+\.mp4$/,
            handler: "CacheFirst",
            options: {
              cacheName: "exercise-motion-v1",
              rangeRequests: true,
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/assets\/exceljs[^/]*\.js$/,
            handler: "CacheFirst",
            options: {
              cacheName: "optional-export-v1",
              expiration: { maxEntries: 2, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
        cleanupOutdatedCaches: true,
        // Нова версія вмикається одразу, а смужка «Оновити» (src/appUpdate.js) чекає саме на цю подію.
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: "index.html",
      },
    }),
  ],
  base: "/gym-program-generator/",
});
