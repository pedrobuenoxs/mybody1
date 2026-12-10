import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* public/legacy (o app antigo) e copiado como esta para dist/legacy. */
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
