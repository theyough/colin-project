import { defineConfig } from "vite";

// Vite s'occupe de la page web (HTML + CSS + TypeScript côté navigateur).
// En développement, il envoie les appels /api vers le serveur Express.
export default defineConfig({
  root: "src/client",
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
  },
});
