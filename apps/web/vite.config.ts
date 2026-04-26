import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { resolve } from "path";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\/api\/products/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "products-cache",
              expiration: { maxAgeSeconds: 60 * 60 * 4 },
            },
          },
        ],
      },
      manifest: {
        name: "TamTamMarket POS",
        short_name: "TamTamPOS",
        description: "Sistem POS & Gestiune pentru supermarketuri",
        theme_color: "#0f172a",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "landscape",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
    }),
  ],
  resolve: {
    alias: { "@": resolve(__dirname, "./src") },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:3001", changeOrigin: true },
    },
  },
});
