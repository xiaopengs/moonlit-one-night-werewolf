import devServer from "@hono/vite-dev-server"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "path"
const __dirname = import.meta.dirname
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import { inspectAttr } from 'kimi-plugin-inspect-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    {
      name: "kimi-preview-host",
      config(config) {
        const hosts = config.server?.allowedHosts;
        if (hosts === true || hosts?.includes("3000.proxy.internal")) return;
        return { server: { allowedHosts: ["3000.proxy.internal"] } };
      },
    },
    devServer({ entry: "api/boot.ts", exclude: [/^\/(?!api\/).*$/] }),
    inspectAttr(),
    react(),
    {
      name: "verify-client-chunks",
      apply: "build",
      async writeBundle(options, bundle) {
        if (!options.dir) throw new Error("Client build output directory is missing");
        for (const output of Object.values(bundle)) {
          if (output.type !== "chunk") continue;
          const destination = path.resolve(options.dir, output.fileName);
          await mkdir(path.dirname(destination), { recursive: true });
          let current = "";
          try {
            current = await readFile(destination, "utf8");
          } catch {
            // A missing chunk is restored from Rollup's emitted output below.
          }
          if (current !== output.code) await writeFile(destination, output.code, "utf8");
          const verified = await readFile(destination, "utf8");
          if (verified !== output.code) throw new Error(`Client chunk verification failed: ${output.fileName}`);
        }
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/favicon.png", "icons/apple-touch-icon.png"],
      manifest: {
        name: "月影一夜狼人",
        short_name: "月影狼人",
        description: "3–10 人联机的一夜狼人杀聚会游戏",
        theme_color: "#151b2d",
        background_color: "#101626",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        inlineWorkboxRuntime: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,png,ico,svg,webmanifest,mp3}"],
        navigateFallback: null,
        runtimeCaching: [
          { urlPattern: ({ request }) => request.mode === "navigate", handler: "NetworkOnly" },
          { urlPattern: ({ url }) => url.pathname.startsWith("/api/"), handler: "NetworkOnly" },
        ],
      },
    })],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@contracts": path.resolve(__dirname, "./contracts"),
      "@db": path.resolve(__dirname, "./db"),
      "db": path.resolve(__dirname, "./db"),
    },
  },
  envDir: path.resolve(__dirname),
  build: {
    outDir: path.resolve(__dirname, "dist/public"),
    // Preserve the output directory; clearing it on the mounted volume can race asset writes.
    emptyOutDir: false,
  },
});
