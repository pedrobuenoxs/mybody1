import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* public/legacy (o app antigo) e copiado como esta para dist/legacy. */
export default defineConfig({
  plugins: [react()],
  /* o pedaco do avatar 3D (three.js) passa de 500 kB, mas so baixa no cartao do corpo */
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1100 },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
