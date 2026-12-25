import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// VITE_DEMO=1 builds the browser-only demo: no server, data kept in the visitor's browser.
const demo = process.env.VITE_DEMO === "1";
export default defineConfig({
  plugins: [react()],
  base: demo ? "./" : "/",
  define: { __DEMO__: JSON.stringify(demo) },
  build: { outDir: demo ? "dist-site/demo" : "dist", chunkSizeWarningLimit: 1500 },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:4310" } },
});
