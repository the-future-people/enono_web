import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // The server only accepts the page from this port, so fail instead of moving to another.
  server: { port: 5173, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      // Staff choose when to update, so a reload never wipes a half-built order.
      registerType: "prompt",
      includeAssets: ["icon.svg", "icon-192.png"],
      workbox: { globPatterns: ["**/*.{js,css,html,svg,webp}", "**/*-latin*.woff2"] },
      manifest: {
        name: "Enono till",
        short_name: "Enono",
        description: "Orders, payments, shifts and the kitchen for Enono",
        display: "standalone",
        background_color: "#fbf4f0",
        theme_color: "#d63a0a",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
