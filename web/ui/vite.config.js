import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// Builds to ../dist-next so the live ../dist site keeps working until the cutover.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { input: { workspace: "index.html" } }, cssMinify: true, outDir: process.env.OUT_DIR ? `../${process.env.OUT_DIR}` : "../dist-next", emptyOutDir: true, target: "es2022" },
  server: { port: 5173 },
  test: { environment: "jsdom", globals: true },
});
