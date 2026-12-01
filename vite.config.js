import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

const CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0";

function cdnUrl(id) {
  if (id === "three") return `${CDN}/build/three.module.js`;
  const prefix = "three/addons/";
  if (id.startsWith(prefix)) return `${CDN}/examples/jsm/${id.slice(prefix.length)}`;
  return null;
}

const threeExternal = (id) => id === "three" || id.startsWith("three/");

// GitHub Pages serves this repo at /Xinyuan-Lan_portfolio2/. Local dev stays at /.
const base = process.env.GITHUB_PAGES ? "/Xinyuan-Lan_portfolio2/" : "/";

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
  optimizeDeps: {
    exclude: ["three"],
  },
  build: {
    modulePreload: false,
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        ring: resolve(root, "ring.html"),
      },
      external: threeExternal,
    },
  },
  plugins: [
    {
      name: "three-cdn-dev",
      apply: "serve",
      enforce: "pre",
      resolveId(id) {
        const url = cdnUrl(id);
        if (!url) return null;
        return { id: url, external: true };
      },
    },
    {
      name: "three-external-build",
      apply: "build",
      enforce: "pre",
      resolveId(id) {
        if (!threeExternal(id)) return null;
        return { id, external: true };
      },
    },
  ],
});
