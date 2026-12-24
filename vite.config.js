import { defineConfig } from "vite";

// Déploiement GitHub Pages sous https://<user>.github.io/christmas-27/
// `base` doit correspondre au nom du dépôt pour que les assets se chargent
// avec des chemins relatifs corrects. En dev (`vite`), base reste "/".
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/christmas-27/" : "/",
  server: {
    host: true,
    port: 8731,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 8731,
  },
  build: {
    target: "es2020",
    // sortie dans docs/ pour pouvoir servir le build via « Deploy from a
    // branch » (dossier /docs) sans dépendre de l'activation « GitHub Actions »
    outDir: "docs",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
}));
