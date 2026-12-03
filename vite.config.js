import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const base = process.env.GITHUB_PAGES ? "/portfolio/" : "/";

export default defineConfig({
  base,
  server: {
    host: "0.0.0.0",
    port: 4731,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4731,
    strictPort: true,
  },
  build: {
    modulePreload: false,
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        ring: resolve(root, "ring.html"),
      },
    },
  },
  plugins: [
    {
      name: "preload-portrait",
      transformIndexHtml: {
        order: "post",
        handler(html, ctx) {
          if (ctx.server) {
            return html.replace("__PORTRAIT_BIN__", "/src/assets/portrait.bin");
          }
          const asset = Object.values(ctx.bundle ?? {}).find(
            (item) => item.type === "asset" && item.fileName?.endsWith(".bin"),
          );
          if (!asset) return html;
          return html.replace("__PORTRAIT_BIN__", `${base}${asset.fileName}`);
        },
      },
    },
  ],
});
